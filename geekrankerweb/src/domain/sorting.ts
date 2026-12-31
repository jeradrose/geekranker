import { Game } from "../models";
import { SortDirection, getDefaultSortDirection, getEffectiveMinAge, getGameUserRating } from "../Utilities";
import { getAvgUserRatings } from "./scoring";
import { getGameStatusSortScore, getGameTotalPlays } from "./status";

export const getGamesSortedByPlayerCount = (
  games: Game[],
  playerCount: number,
  direction: SortDirection = "desc",
): Game[] => {
  const dir = direction === "asc" ? 1 : -1;
  return [...games].sort((a, b) => {
    const filteredA = a.playerCountStats.filter(g => g.playerCount === playerCount);
    const filteredB = b.playerCountStats.filter(g => g.playerCount === playerCount);

    const aValue = filteredA.length !== 1 ? 0 : filteredA[0].score;
    const bValue = filteredB.length !== 1 ? 0 : filteredB[0].score;

    return dir * (aValue - bValue);
  });
};

export const getGamesSortedByUserRatings = (
  games: Game[],
  username: string,
  direction: SortDirection = "desc",
): Game[] => {
  const dir = direction === "asc" ? 1 : -1;
  return [...games].sort((a, b) => dir * ((getGameUserRating(username, a) || 0) - (getGameUserRating(username, b) || 0)));
};

export const getSortedGames = (
  filteredGames: Game[],
  sort: string,
  activeUsernames: string[],
  direction: SortDirection = getDefaultSortDirection(sort),
): Game[] => {
  const dir = direction === "asc" ? 1 : -1;

  return (sort === 'game') ? [...filteredGames].sort((a, b) => dir * a.name.localeCompare(b.name)) :
    (sort === 'id') ? [...filteredGames].sort((a, b) => dir * (a.gameId - b.gameId)) :
      (sort === 'thread') ? [...filteredGames].sort((a, b) =>
        direction === 'asc'
          ? (a.threadSequence || Number.MAX_VALUE) - (b.threadSequence || Number.MAX_VALUE)
          : (b.threadSequence || 0) - (a.threadSequence || 0)
      ) :
        (sort === 'geek-list') ? [...filteredGames].sort((a, b) =>
          direction === 'asc'
            ? (a.geekListSequence || Number.MAX_VALUE) - (b.geekListSequence || Number.MAX_VALUE)
            : (b.geekListSequence || 0) - (a.geekListSequence || 0)
        ) :
          (sort === 'geek-rating') ? [...filteredGames].sort((a, b) => dir * (a.geekRating - b.geekRating)) :
            (sort === 'bgg-rank') ? [...filteredGames].sort((a, b) => {
              const aRank = a.bggRank && a.bggRank > 0 ? a.bggRank : 0;
              const bRank = b.bggRank && b.bggRank > 0 ? b.bggRank : 0;
              if (!aRank && !bRank) return 0;
              if (!aRank) return 1;
              if (!bRank) return -1;
              return dir * (aRank - bRank);
            }) :
              (sort === 'age') ? [...filteredGames].sort((a, b) => {
                const aAge = getEffectiveMinAge(a);
                const bAge = getEffectiveMinAge(b);
                if (!aAge && !bAge) return 0;
                if (!aAge) return 1;
                if (!bAge) return -1;
                return dir * (aAge - bAge);
              }) :
                (sort === 'player-rating') ? [...filteredGames].sort((a, b) => dir * (a.avgPlayerRating - b.avgPlayerRating)) :
              (sort === 'weight') ? [...filteredGames].sort((a, b) => dir * (a.avgWeight - b.avgWeight)) :
                ((sort as string).startsWith('playercount-')) ? getGamesSortedByPlayerCount(filteredGames, parseInt(sort.split("-")[1]), direction) :
                  (sort === 'time') ? [...filteredGames].sort((a, b) => dir * (a.maxPlayTime - b.maxPlayTime)) :
                    (sort === 'year') ? [...filteredGames].sort((a, b) => dir * (a.yearPublished - b.yearPublished)) :
                      (sort === 'gr-index') ? [...filteredGames].sort((a, b) => dir * (a.grIndex - b.grIndex)) :
                        (sort === 'user-rating') ? [...filteredGames].sort((a, b) => dir * ((getAvgUserRatings(a, activeUsernames) || 0) - (getAvgUserRatings(b, activeUsernames) || 0))) :
                          (sort === 'status') ? [...filteredGames].sort((a, b) => dir * (getGameStatusSortScore(a, activeUsernames) - getGameStatusSortScore(b, activeUsernames))) :
                            (sort === 'plays') ? [...filteredGames].sort((a, b) => dir * (getGameTotalPlays(a, activeUsernames) - getGameTotalPlays(b, activeUsernames))) :
                              (sort as string).startsWith('user-') ? getGamesSortedByUserRatings(filteredGames, sort.slice("user-".length), direction) :
                                filteredGames;
};
