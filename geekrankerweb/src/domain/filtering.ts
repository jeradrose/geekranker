import { Game, UserStats } from "../models";
import { SelectedTab } from "../Utilities";

export type GameIdFilter = "all" | "only-selected" | "hide-selected";

export interface FilterOptions {
  tab: SelectedTab;
  includeOwned: boolean;
  includeWishlisted: boolean;
  includeRated: boolean;
  includeWantToPlay?: boolean;
  includeWantToBuy?: boolean;
  includeWantInTrade?: boolean;
  includeForTrade?: boolean;
  includePreordered?: boolean;
  includePrevOwned?: boolean;
  includeBase: boolean;
  includeExpansion: boolean;
  gameIdFilter: GameIdFilter;
  gameIds: number[];
}

export const matchesUserStatusFilters = (us: UserStats, options: FilterOptions): boolean =>
  Boolean(
    (options.includeOwned && us.isOwned) ||
    (options.includeWishlisted && us.isWishlisted) ||
    (options.includeRated && us.rating) ||
    (options.includeWantToPlay && us.isWantToPlay) ||
    (options.includeWantToBuy && us.isWantToBuy) ||
    (options.includeWantInTrade && us.isWantInTrade) ||
    (options.includeForTrade && us.isForTrade) ||
    (options.includePreordered && us.isPreordered) ||
    (options.includePrevOwned && us.isPrevOwned)
  );

export const getFilteredGames = (games: Game[], options: FilterOptions): Game[] => {
  const {
    tab,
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
            g.userStats.filter(us => matchesUserStatusFilters(us, options)).length &&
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
