import { Game } from "../models";
import { SelectedTab } from "../Utilities";

export type GameIdFilter = "all" | "only-selected" | "hide-selected";

export interface FilterOptions {
  tab: SelectedTab;
  includeOwned: boolean;
  includeWishlisted: boolean;
  includeRated: boolean;
  includeBase: boolean;
  includeExpansion: boolean;
  gameIdFilter: GameIdFilter;
  gameIds: number[];
}

export const getFilteredGames = (games: Game[], options: FilterOptions): Game[] => {
  const {
    tab,
    includeOwned,
    includeWishlisted,
    includeRated,
    includeBase,
    includeExpansion,
    gameIdFilter,
    gameIds,
  } = options;

  return games.filter(g =>
    (
      (
        (
          (tab === 'advanced' || tab === 'user') &&
          (
            g.userStats.filter(us => (includeOwned && us.isOwned) || (includeWishlisted && us.isWishlisted) || (includeRated && us.rating)).length &&
            ((includeBase && !g.isExpansion) || (includeExpansion && g.isExpansion))
          )
        ) ||
        ((tab === 'advanced' || tab === 'thread') && g.threadSequence) ||
        ((tab === 'advanced' || tab === 'geeklist') && g.geekListSequence) ||
        (tab === 'advanced' && gameIds.indexOf(g.gameId) > -1 && gameIdFilter !== "hide-selected")
      ) &&
      (
        (gameIdFilter === "all") ||
        (tab === 'user') ||
        (tab === 'thread') ||
        (gameIdFilter === "hide-selected" && gameIds.indexOf(g.gameId) === -1) ||
        (gameIdFilter === "only-selected" && gameIds.indexOf(g.gameId) > -1)
      )
    ) || (tab === 'game' && gameIds.indexOf(g.gameId) > -1)
  );
};
