import { Game } from "../models";
import { getGameUserRating } from "../Utilities";
import { getAvgUserRatings } from "./scoring";

export const getGamesSortedByPlayerCount = (games: Game[], playerCount: number): Game[] => {
  return [...games].sort((a, b) => {
    const filteredA = a.playerCountStats.filter(g => g.playerCount === playerCount);
    const filteredB = b.playerCountStats.filter(g => g.playerCount === playerCount);

    const aValue = filteredA.length !== 1 ? 0 : filteredA[0].score;
    const bValue = filteredB.length !== 1 ? 0 : filteredB[0].score;

    return bValue - aValue;
  });
};

export const getGamesSortedByUserRatings = (games: Game[], username: string): Game[] =>
  [...games].sort((a, b) => (getGameUserRating(username, b) || 0) - (getGameUserRating(username, a) || 0));

export const getSortedGames = (filteredGames: Game[], sort: string, activeUsernames: string[]): Game[] =>
  (sort === 'game') ? [...filteredGames].sort((a, b) => a.name.localeCompare(b.name)) :
    (sort === 'id') ? [...filteredGames].sort((a, b) => a.gameId - b.gameId) :
      (sort === 'thread') ? [...filteredGames].sort((a, b) => (a.threadSequence || Number.MAX_VALUE) - (b.threadSequence || Number.MAX_VALUE)) :
        (sort === 'geek-list') ? [...filteredGames].sort((a, b) => (a.geekListSequence || Number.MAX_VALUE) - (b.geekListSequence || Number.MAX_VALUE)) :
          (sort === 'geek-rating') ? [...filteredGames].sort((a, b) => b.geekRating - a.geekRating) :
            (sort === 'player-rating') ? [...filteredGames].sort((a, b) => b.avgPlayerRating - a.avgPlayerRating) :
              (sort === 'weight') ? [...filteredGames].sort((a, b) => b.avgWeight - a.avgWeight) :
                ((sort as string).startsWith('playercount-')) ? getGamesSortedByPlayerCount(filteredGames, parseInt(sort.split("-")[1])) :
                  (sort === 'time') ? [...filteredGames].sort((a, b) => b.maxPlayTime - a.maxPlayTime) :
                    (sort === 'year') ? [...filteredGames].sort((a, b) => b.yearPublished - a.yearPublished) :
                      (sort === 'gr-index') ? [...filteredGames].sort((a, b) => b.grIndex - a.grIndex) :
                        (sort === 'user-rating') ? [...filteredGames].sort((a, b) => (getAvgUserRatings(b, activeUsernames) || 0) - (getAvgUserRatings(a, activeUsernames) || 0)) :
                          (sort as string).startsWith('user-') ? getGamesSortedByUserRatings(filteredGames, sort.split("-")[1]) :
                            filteredGames;
