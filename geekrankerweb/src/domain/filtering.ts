import { Game, UserStats } from "../models";
import { ListMatchMode, SelectedTab } from "../Utilities";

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
  listMatchMode?: ListMatchMode;
  activeUsernames?: string[];
  hasThread?: boolean;
  hasGeekList?: boolean;
  hasGameIds?: boolean;
  searchQuery?: string;
  hiddenGameIds?: number[];
  minWeight?: number;
  maxWeight?: number;
  minTime?: number;
  maxTime?: number;
  minYear?: number;
  maxYear?: number;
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

const stripDiacritics = (value: string): string =>
  value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

const normalizeForSearch = (value: string): string =>
  stripDiacritics(value).replace(/[^\p{L}\p{N}\s]/gu, " ").replace(/\s+/g, " ").trim();

const compactForSearch = (value: string): string =>
  stripDiacritics(value).replace(/[^\p{L}\p{N}]/gu, "");

export const matchesGameSearch = (gameName: string, query: string): boolean => {
  const rawQuery = query.trim();
  if (!rawQuery) return true;

  const normalizedQuery = normalizeForSearch(rawQuery);
  if (!normalizedQuery) {
    return gameName.toLowerCase().includes(rawQuery.toLowerCase());
  }

  const normalizedName = normalizeForSearch(gameName);
  if (normalizedName.includes(normalizedQuery)) return true;

  const compactQuery = compactForSearch(rawQuery);
  const compactName = compactForSearch(gameName);
  if (compactQuery && compactName.includes(compactQuery)) return true;

  const tokens = normalizedQuery.split(" ");
  if (tokens.length > 1) {
    return tokens.every(token => normalizedName.includes(token) || compactName.includes(token));
  }

  return false;
};

export const getFilteredGames = (games: Game[], options: FilterOptions): Game[] => {
  const {
    tab,
    includeBase,
    includeExpansion,
    gameIdFilter,
    gameIds,
    listMatchMode = "any",
    activeUsernames = [],
    hasThread = false,
    hasGeekList = false,
    hasGameIds = false,
  } = options;

  const applyPostFilters = (matched: Game[]): Game[] => {
    const hiddenSet = options.hiddenGameIds?.length ? new Set(options.hiddenGameIds) : null;
    const rawSearchQuery = options.searchQuery?.trim();
    const { minWeight, maxWeight, minTime, maxTime, minYear, maxYear } = options;
    const hasWeightRange = minWeight !== undefined || maxWeight !== undefined;
    const hasTimeRange = minTime !== undefined || maxTime !== undefined;
    const hasYearRange = minYear !== undefined || maxYear !== undefined;

    return matched.filter(g => {
      if (hiddenSet && hiddenSet.has(g.gameId)) return false;
      if (rawSearchQuery && !matchesGameSearch(g.name, rawSearchQuery)) return false;

      if (hasWeightRange) {
        if (g.avgWeight <= 0) return false;
        if (minWeight !== undefined && g.avgWeight < minWeight) return false;
        if (maxWeight !== undefined && g.avgWeight > maxWeight) return false;
      }

      if (hasTimeRange) {
        const playTime = g.maxPlayTime > 0 ? g.maxPlayTime : g.minPlayTime;
        if (playTime <= 0) return false;
        if (minTime !== undefined && playTime < minTime) return false;
        if (maxTime !== undefined && playTime > maxTime) return false;
      }

      if (hasYearRange) {
        if (!g.yearPublished) return false;
        if (minYear !== undefined && g.yearPublished < minYear) return false;
        if (maxYear !== undefined && g.yearPublished > maxYear) return false;
      }

      return true;
    });
  };

  if (listMatchMode === "all") {
    return applyPostFilters(games.filter(g => {
      const checks: boolean[] = [];

      if ((tab === 'user' || tab === 'advanced') && activeUsernames.length > 0) {
        const typeMatches = (includeBase && !g.isExpansion) || (includeExpansion && g.isExpansion);
        const allUsersMatch = activeUsernames.every(username =>
          g.userStats.some(us => us.username === username && matchesUserStatusFilters(us, options))
        );
        checks.push(Boolean(typeMatches && allUsersMatch));
      }

      if ((tab === 'thread' || tab === 'advanced') && hasThread) {
        checks.push(Boolean(g.threadSequence));
      }

      if ((tab === 'geeklist' || tab === 'advanced') && hasGeekList) {
        checks.push(Boolean(g.geekListSequence));
      }

      if (tab === 'advanced' && hasGameIds && gameIdFilter !== "hide-selected") {
        checks.push(gameIds.includes(g.gameId));
      }

      if (tab === 'game') {
        checks.push(gameIds.includes(g.gameId));
      }

      const matchesSources = checks.length > 0 && checks.every(Boolean);
      const matchesGameIdFilter =
        gameIdFilter === "all" ||
        tab === 'user' ||
        tab === 'thread' ||
        tab === 'geeklist' ||
        tab === 'game' ||
        (gameIdFilter === "hide-selected" && gameIds.indexOf(g.gameId) === -1) ||
        (gameIdFilter === "only-selected" && gameIds.indexOf(g.gameId) > -1);

      return matchesSources && matchesGameIdFilter;
    }));
  }

  return applyPostFilters(games.filter(g =>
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
        (tab === 'geeklist') ||
        (gameIdFilter === "hide-selected" && gameIds.indexOf(g.gameId) === -1) ||
        (gameIdFilter === "only-selected" && gameIds.indexOf(g.gameId) > -1)
      )
    ) || (tab === 'game' && gameIds.indexOf(g.gameId) > -1)
  ));
};
