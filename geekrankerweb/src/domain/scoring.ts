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

export interface GrIndexFactor {
  key: string;
  label: string;
  rawValue: string;
  score: number;
}

export const getGrIndexBreakdown = (game: Game, options: ScoringOptions): GrIndexFactor[] => {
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

  const factors: GrIndexFactor[] = [];

  if (scoreUserRating && activeUsernames.length) {
    const userRatings = activeUsernames
      .filter(u => game.userStats.find(us => us.username === u && us.rating))
      .map(username => getGameUserRating(username, game) || 0);

    if (userRatings.length) {
      const avgUserRating = userRatings.reduce((a, b) => a + b, 0) / userRatings.length;
      factors.push({
        key: 'user-rating',
        label: 'User Rating',
        rawValue: `${avgUserRating.toFixed(1)} / 10`,
        score: avgUserRating,
      });
    } else {
      factors.push({
        key: 'user-rating',
        label: 'User Rating',
        rawValue: 'Unrated',
        score: 0,
      });
    }
  }

  if (scorePlayerRating) {
    factors.push({
      key: 'player-rating',
      label: 'Avg. Player Rating',
      rawValue: `${game.avgPlayerRating.toFixed(2)} / 10`,
      score: game.avgPlayerRating,
    });
  }

  if (scoreGeekRating) {
    factors.push({
      key: 'geek-rating',
      label: 'Geek Rating',
      rawValue: `${game.geekRating.toFixed(2)} / 10`,
      score: game.geekRating,
    });
  }

  if (scoreIdealYear) {
    const factorScore = 10 / (1 + Math.abs(idealYear - game.yearPublished) * 0.05);
    factors.push({
      key: 'ideal-year',
      label: 'Ideal Year',
      rawValue: game.yearPublished > 0 ? `${game.yearPublished} (ideal ${idealYear})` : `Unknown (ideal ${idealYear})`,
      score: factorScore,
    });
  }

  if (scorePlayerCount) {
    const activeCounts = scoredPlayerCounts
      ?? Array.from({ length: playerCountRange[1] - playerCountRange[0] + 1 }, (_, i) => i + playerCountRange[0]);

    if (activeCounts.length > 0) {
      const matchedStats = game.playerCountStats.filter(s => activeCounts.includes(s.playerCount));
      const countLabel = activeCounts.length === 1
        ? `${activeCounts[0]}p`
        : `${activeCounts.join(', ')}p`;

      const factorScore = matchedStats.length
        ? matchedStats.map(s => s.score).reduce((a, b) => a + b, 0) / activeCounts.length
        : 0;

      factors.push({
        key: 'player-count',
        label: 'Player Count',
        rawValue: matchedStats.length ? countLabel : `No poll (${countLabel})`,
        score: factorScore,
      });
    }
  }

  if (scoreIdealWeight) {
    const factorScore = game.avgWeight <= 0
      ? 0
      : Math.max(0, (5 - Math.abs(game.avgWeight - idealWeight)) / 5) * 10;
    factors.push({
      key: 'ideal-weight',
      label: 'Ideal Weight',
      rawValue: game.avgWeight > 0 ? `${game.avgWeight.toFixed(2)} (ideal ${idealWeight})` : `Unweighted (ideal ${idealWeight})`,
      score: factorScore,
    });
  }

  if (scoreIdealTime) {
    const playTime = game.maxPlayTime > 0 ? game.maxPlayTime : game.minPlayTime;
    let factorScore = 0;
    if (idealTime > 0 && playTime > 0) {
      factorScore = idealTime < playTime
        ? (idealTime / playTime) * 10
        : (playTime / idealTime) * 10;
    }
    factors.push({
      key: 'ideal-time',
      label: 'Ideal Time',
      rawValue: playTime > 0 ? `${playTime}m (ideal ${idealTime}m)` : `Unknown (ideal ${idealTime}m)`,
      score: factorScore,
    });
  }

  return factors;
};

export const getGrIndex = (game: Game, options: ScoringOptions): number => {
  const factors = getGrIndexBreakdown(game, options);
  return factors.length
    ? factors.reduce((sum, factor) => sum + factor.score, 0) / factors.length
    : 0;
};

export const formatGrIndexBreakdownTooltip = (game: Game, options: ScoringOptions): string => {
  const factors = getGrIndexBreakdown(game, options);
  if (!factors.length) {
    return 'No GR Index scoring factors enabled';
  }
  const avg = factors.reduce((sum, factor) => sum + factor.score, 0) / factors.length;
  const parts = factors.map(f => `${f.label}: ${f.score.toFixed(2)}`);
  return `${parts.join(' · ')} → ${avg.toFixed(2)}`;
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
