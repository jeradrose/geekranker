import { Game, UserStats } from "../models";
import { ListMatchMode, MetadataMatchMode, SelectedTab, StatusMatchMode, getEffectiveMinAge } from "../Utilities";

export type GameIdFilter = "all" | "only-selected" | "hide-selected";
export type MetadataFacetField = "categories" | "mechanics" | "designers" | "publishers";

export interface MetadataFacetOption {
  value: string;
  count: number;
}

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
  statusMatchMode?: StatusMatchMode;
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
  maxAge?: number;
  selectedCategories?: string[];
  categoryMatchMode?: MetadataMatchMode;
  selectedMechanics?: string[];
  mechanicMatchMode?: MetadataMatchMode;
  selectedDesigners?: string[];
  designerMatchMode?: MetadataMatchMode;
  selectedPublishers?: string[];
  publisherMatchMode?: MetadataMatchMode;
}

const matchesMetadataList = (
  gameValues: string[] | undefined,
  selected: string[] | undefined,
  mode: MetadataMatchMode = "any",
): boolean => {
  if (!selected?.length) return true;
  if (!gameValues?.length) return false;
  const valueSet = new Set(gameValues);
  return mode === "any"
    ? selected.some(val => valueSet.has(val))
    : selected.every(val => valueSet.has(val));
};

export const getMetadataFacetCounts = (
  games: Game[],
  field: MetadataFacetField,
): MetadataFacetOption[] => {
  const counts = new Map<string, number>();
  for (const game of games) {
    const values = game[field];
    if (!values?.length) continue;
    const seen = new Set<string>();
    for (const value of values) {
      const trimmed = value.trim();
      if (!trimmed || seen.has(trimmed)) continue;
      seen.add(trimmed);
      counts.set(trimmed, (counts.get(trimmed) ?? 0) + 1);
    }
  }
  return [...counts.entries()]
    .map(([value, count]) => ({ value, count }))
    .sort((a, b) =>
      b.count - a.count || a.value.localeCompare(b.value, undefined, { sensitivity: "base" })
    );
};

export const getDynamicMetadataFacets = (
  games: Game[],
  options: FilterOptions,
  field: MetadataFacetField,
): MetadataFacetOption[] => {
  const baseOptions: FilterOptions = { ...options, searchQuery: "" };

  const fieldSelected =
    field === "categories" ? baseOptions.selectedCategories
      : field === "mechanics" ? baseOptions.selectedMechanics
        : field === "designers" ? baseOptions.selectedDesigners
          : baseOptions.selectedPublishers;

  const fieldMode =
    field === "categories" ? (baseOptions.categoryMatchMode ?? "any")
      : field === "mechanics" ? (baseOptions.mechanicMatchMode ?? "any")
        : field === "designers" ? (baseOptions.designerMatchMode ?? "any")
          : (baseOptions.publisherMatchMode ?? "any");

  const useConjunctive = fieldMode === "all" && Boolean(fieldSelected?.length);

  const scopedOptions: FilterOptions = useConjunctive
    ? baseOptions
    : {
        ...baseOptions,
        ...(field === "categories" ? { selectedCategories: [] } : {}),
        ...(field === "mechanics" ? { selectedMechanics: [] } : {}),
        ...(field === "designers" ? { selectedDesigners: [] } : {}),
        ...(field === "publishers" ? { selectedPublishers: [] } : {}),
      };

  return getMetadataFacetCounts(getFilteredGames(games, scopedOptions), field);
};

export const getActiveStatusPredicates = (options: FilterOptions): Array<(us: UserStats) => boolean> => {
  const predicates: Array<(us: UserStats) => boolean> = [];
  if (options.includeOwned) predicates.push(us => Boolean(us.isOwned));
  if (options.includeWishlisted) predicates.push(us => Boolean(us.isWishlisted));
  if (options.includeRated) predicates.push(us => Boolean(us.rating));
  if (options.includeWantToPlay) predicates.push(us => Boolean(us.isWantToPlay));
  if (options.includeWantToBuy) predicates.push(us => Boolean(us.isWantToBuy));
  if (options.includeWantInTrade) predicates.push(us => Boolean(us.isWantInTrade));
  if (options.includeForTrade) predicates.push(us => Boolean(us.isForTrade));
  if (options.includePreordered) predicates.push(us => Boolean(us.isPreordered));
  if (options.includePrevOwned) predicates.push(us => Boolean(us.isPrevOwned));
  return predicates;
};

export const matchesUserStatusFilters = (us: UserStats, options: FilterOptions): boolean =>
  getActiveStatusPredicates(options).some(pred => pred(us));

export const matchesGameStatusFilters = (game: Game, options: FilterOptions): boolean => {
  const predicates = getActiveStatusPredicates(options);
  if (predicates.length === 0) return false;

  const activeUsernames = options.activeUsernames ?? [];
  const relevantStats = activeUsernames.length > 0
    ? game.userStats.filter(us => activeUsernames.includes(us.username))
    : game.userStats;

  if (relevantStats.length === 0) return false;

  if (options.statusMatchMode === "all") {
    return predicates.every(pred => relevantStats.some(us => pred(us)));
  }

  return relevantStats.some(us => predicates.some(pred => pred(us)));
};

const stripDiacritics = (value: string): string =>
  value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

export const normalizeForSearch = (value: string): string =>
  stripDiacritics(value).replace(/[^\p{L}\p{N}\s]/gu, " ").replace(/\s+/g, " ").trim();

export const compactForSearch = (value: string): string =>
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

      if (options.maxAge !== undefined) {
        const age = getEffectiveMinAge(g);
        if (age <= 0 || age > options.maxAge) return false;
      }

      if (!matchesMetadataList(g.categories, options.selectedCategories, options.categoryMatchMode)) {
        return false;
      }
      if (!matchesMetadataList(g.mechanics, options.selectedMechanics, options.mechanicMatchMode)) {
        return false;
      }
      if (!matchesMetadataList(g.designers, options.selectedDesigners, options.designerMatchMode)) {
        return false;
      }
      if (!matchesMetadataList(g.publishers, options.selectedPublishers, options.publisherMatchMode)) {
        return false;
      }

      return true;
    });
  };

  if (listMatchMode === "all") {
    return applyPostFilters(games.filter(g => {
      const checks: boolean[] = [];

      if ((tab === 'user' || tab === 'advanced') && activeUsernames.length > 0) {
        const typeMatches = (includeBase && !g.isExpansion) || (includeExpansion && g.isExpansion);
        const predicates = getActiveStatusPredicates(options);
        const allUsersMatch = predicates.length > 0 && activeUsernames.every(username =>
          g.userStats.some(us =>
            us.username === username &&
            (options.statusMatchMode === "all"
              ? predicates.every(pred => pred(us))
              : predicates.some(pred => pred(us)))
          )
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
            matchesGameStatusFilters(g, options) &&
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
