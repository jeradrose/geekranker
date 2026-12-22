import { Game, PlayerCountStats, UserStats } from "../models";
import { getGameUserRating, updateRanks } from "../Utilities";
import { FilterOptions, getFilteredGames } from "./filtering";

export interface ScoringOptions {
  activeUsernames: string[];
  scoreUserRating: boolean;
  scorePlayerRating: boolean;
  scoreGeekRating: boolean;
  scoreIdealYear: boolean;
  idealYear: number;
  scorePlayerCount: boolean;
  playerCountRange: number[];
  scoredPlayerCounts?: number[];
  scoreIdealWeight: boolean;
  idealWeight: number;
  scoreIdealTime: boolean;
  idealTime: number;
}

export const getAvgUserRatings = (game: Game, activeUsernames: string[]): number | undefined => {
  const ratings = activeUsernames
    .filter(u => game.userStats.find(us => us.username === u && us.rating))
    .map(u => getGameUserRating(u, game) || 0);
  return ratings.length ? ratings.reduce((a, b) => a + b, 0) / ratings.length : undefined;
};

export const getGrIndex = (game: Game, options: ScoringOptions): number => {
  const {
    activeUsernames,
    scoreUserRating,
    scorePlayerRating,
    scoreGeekRating,
    scoreIdealYear,
    idealYear,
    scorePlayerCount,
    playerCountRange,
    scoredPlayerCounts,
    scoreIdealWeight,
    idealWeight,
    scoreIdealTime,
    idealTime,
  } = options;

  const factors: number[] = [];

  if (scoreUserRating && activeUsernames.length) {
    const userRatings = activeUsernames
      .filter(u => game.userStats.find(us => us.username === u && us.rating))
      .map(username => getGameUserRating(username, game) || 0);

    if (userRatings.length) {
      const avgUserRating = userRatings.reduce((a, b) => a + b) / userRatings.length;

      factors.push(avgUserRating / 10);
    } else {
      factors.push(0);
    }
  }

  if (scorePlayerRating) {
    factors.push(game.avgPlayerRating / 10);
  }

  if (scoreGeekRating) {
    factors.push(game.geekRating / 10);
  }

  if (scoreIdealYear) {
    factors.push(1 / (1 + ((Math.abs(idealYear - game.yearPublished)) * 0.05)));
  }

  if (scorePlayerCount) {
    const activeCounts = scoredPlayerCounts
      ?? Array.from({ length: playerCountRange[1] - playerCountRange[0] + 1 }, (_, i) => i + playerCountRange[0]);

    if (activeCounts.length > 0) {
      const matchedStats = game.playerCountStats.filter(s => activeCounts.includes(s.playerCount));

      if (!matchedStats.length) {
        factors.push(0);
      } else {
        factors.push((matchedStats.map(s => s.score).reduce((a, b) => a + b, 0) / activeCounts.length) / 10);
      }
    }
  }

  if (scoreIdealWeight) {
    if (game.avgWeight <= 0) {
      factors.push(0);
    } else {
      factors.push(Math.max(0, (5 - Math.abs(game.avgWeight - idealWeight)) / 5));
    }
  }

  if (scoreIdealTime) {
    const playTime = game.maxPlayTime > 0 ? game.maxPlayTime : game.minPlayTime;
    if (idealTime <= 0 || playTime <= 0) {
      factors.push(0);
    } else if (idealTime < playTime) {
      factors.push(idealTime / playTime);
    } else {
      factors.push(playTime / idealTime);
    }
  }

  return factors.length ? 10 * (factors.reduce((a, b) => a + b, 0) / factors.length) : 0;
};

export const getRatedGameStats = (
  games: Game[],
  activeUsernames: string[],
): { ratedCount: number; totalCount: number; ratedRatio: number } => {
  const totalCount = games.length;
  const ratedCount = games.filter(g => getAvgUserRatings(g, activeUsernames) !== undefined).length;
  const ratedRatio = totalCount > 0 ? ratedCount / totalCount : 0;
  return { ratedCount, totalCount, ratedRatio };
};

export const updateAllCalculatedScores = (games: Game[], options: ScoringOptions): void => {
  games.map(g => {
    g.grIndex = getGrIndex(g, options);
    g.avgUserRating = getAvgUserRatings(g, options.activeUsernames);
  });
};

export const updateAllRanks = (games: Game[], filterOptions: FilterOptions, activeUsernames: string[]): void => {
  const filteredGames = getFilteredGames(games, filterOptions);

  activeUsernames.map(u => {
    const userStatsList = filteredGames
      .map(g => g.userStats.find(s => s.username === u))
      .filter(s => s)
      .map(s => s as UserStats);

    updateRanks(userStatsList, (s) => s.rating, (s) => s.gameId, (s, r) => s.rank = r);
  });

  updateRanks(filteredGames, (g) => g.avgPlayerRating, (g) => g.gameId, (g, r) => g.avgPlayerRatingRank = r as number);
  updateRanks(filteredGames, (g) => g.avgWeight, (g) => g.gameId, (g, r) => g.avgWeightRank = r as number);
  updateRanks(filteredGames, (g) => g.geekRating, (g) => g.gameId, (g, r) => g.geekRatingRank = r as number);
  updateRanks(filteredGames, (g) => g.avgUserRating, (g) => g.gameId, (g, r) => g.avgUserRatingRank = r as number);

  updateRanks(filteredGames, (g) => g.grIndex, (g) => g.gameId, (g, r) => g.grIndexRank = r as number);

  const playerCounts = [...new Set(filteredGames.flatMap(g => g.playerCountStats.map(s => s.playerCount)))]
    .sort((a, b) => a - b);

  playerCounts.map(c => {
    const playerCountGames = filteredGames
      .filter(g => g.playerCountStats.find(s => s.playerCount === c));

    updateRanks(
      playerCountGames,
      (g) => g.playerCountStats.find(s => s.playerCount === c)?.score || 0,
      (g) => g.gameId,
      (g, r) => (g.playerCountStats.find(s => s.playerCount === c) as PlayerCountStats).rank = r as number
    );
  });
};
