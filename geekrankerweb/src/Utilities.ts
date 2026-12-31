import { Game, PlayerCountStats } from "./models";

export type SelectedTab = "user" | "game" | "thread" | "geeklist" | "advanced";

export const sortOptions = ["game", "id", "gr-index", "user-rating", "status", "plays", "player-rating", "geek-rating", "bgg-rank", "age", "weight", "time", "thread", "geek-list", "year"] as const;
export type SortOptions = typeof sortOptions[number];
export type SortDirection = "asc" | "desc";

export const getDefaultSortDirection = (sort: string): SortDirection =>
  (sort === "game" || sort === "id" || sort === "thread" || sort === "geek-list" || sort === "bgg-rank" || sort === "age") ? "asc" : "desc";

export type DisplayMode = "vertical" | "horizontal";
export type ListMatchMode = "any" | "all";
export type StatusMatchMode = "any" | "all";
export type MetadataMatchMode = "any" | "all";

export type CurrentlyLoading = "users" | "games" | "thread" | "geeklist";

export interface ApiState {
  currentlyLoading?: CurrentlyLoading;
  currentItem?: number,
  maxItem?: number,
  isRequestPending?: boolean,
  retryAttempt?: number,
  maxRetries?: number,
  isTooManyRetries?: boolean,
  isNotFound?: boolean,
  usernamesNotFound?: string[],
  errorMessage?: string,
}

export type SetApiState = (value: ApiState | ((prev: ApiState) => ApiState)) => void;

export enum QueryParams {
  SelectedTab = "tab",
  Usernames = "u",
  ThreadId = "t",
  GeekListId = "gl",
  Sort = "sort",
  SortDirection = "sd",
  ShowGameId = "sid",
  ShowThreadSequence = "sts",
  ShowGeekListSequence = "sgl",
  ShowGrIndex = "sgi",
  ShowUserRating = "sur",
  ShowPlayerRating = "spr",
  ShowGeekRating = "sgr",
  ShowPlayerCount = "spc",
  ShowWeight = "sw",
  ShowTime = "st",
  ShowYear = "sy",
  ShowIndividualUserRatings = "sir",
  ShowStatus = "sst",
  ShowPlays = "spl",
  IncludeOwned = "own",
  IncludeWishlisted = "wish",
  IncludeRated = "rated",
  IncludeWantToPlay = "wtp",
  IncludeWantToBuy = "wtb",
  IncludeWantInTrade = "wit",
  IncludeForTrade = "ft",
  IncludePreordered = "pre",
  IncludePrevOwned = "prev",
  IncludeBase = "base",
  IncludeExpansion = "exp",
  ListMatchMode = "match",
  StatusMatchMode = "smatch",
  GameIdFilter = "fid",
  ScorePlayerCount = "scpc",
  PlayerCountRange = "pc",
  ScoredPlayerCounts = "scpcs",
  IdealWieght = "iw",
  IdealTime = "it",
  IdealYear = "iy",
  ScoreUserRating = "scur",
  ScorePlayerRating = "scpr",
  ScoreGeekRating = "scgr",
  GameIds = "g",
  HiddenGameIds = "hide",
  MinWeight = "wmin",
  MaxWeight = "wmax",
  MinTime = "tmin",
  MaxTime = "tmax",
  MinYear = "ymin",
  MaxYear = "ymax",
  ShowBggRank = "sbr",
  ShowAge = "sage",
  MaxAge = "amax",
  FilterCategories = "cat",
  FilterMechanics = "mech",
  FilterDesigners = "des",
  FilterPublishers = "pub",
  CategoryMatchMode = "catm",
  MechanicMatchMode = "mechm",
  DesignerMatchMode = "desm",
  PublisherMatchMode = "pubm",
}

export const defaultQueryValues: { [key in QueryParams]: number | string | boolean | undefined } = {
  [QueryParams.SelectedTab]: "user",
  [QueryParams.Usernames]: undefined,
  [QueryParams.GameIds]: undefined,
  [QueryParams.ThreadId]: undefined,
  [QueryParams.GeekListId]: undefined,
  [QueryParams.Sort]: "gr-index",
  [QueryParams.SortDirection]: undefined,
  [QueryParams.ShowGameId]: false,
  [QueryParams.ShowThreadSequence]: false,
  [QueryParams.ShowGeekListSequence]: false,
  [QueryParams.ShowGrIndex]: true,
  [QueryParams.ShowUserRating]: true,
  [QueryParams.ShowPlayerRating]: true,
  [QueryParams.ShowGeekRating]: false,
  [QueryParams.ShowPlayerCount]: true,
  [QueryParams.ShowWeight]: true,
  [QueryParams.ShowTime]: true,
  [QueryParams.ShowYear]: false,
  [QueryParams.ShowIndividualUserRatings]: false,
  [QueryParams.ShowStatus]: false,
  [QueryParams.ShowPlays]: false,
  [QueryParams.IncludeOwned]: true,
  [QueryParams.IncludeWishlisted]: false,
  [QueryParams.IncludeRated]: false,
  [QueryParams.IncludeWantToPlay]: false,
  [QueryParams.IncludeWantToBuy]: false,
  [QueryParams.IncludeWantInTrade]: false,
  [QueryParams.IncludeForTrade]: false,
  [QueryParams.IncludePreordered]: false,
  [QueryParams.IncludePrevOwned]: false,
  [QueryParams.IncludeBase]: true,
  [QueryParams.IncludeExpansion]: false,
  [QueryParams.ListMatchMode]: "any",
  [QueryParams.StatusMatchMode]: "any",
  [QueryParams.GameIdFilter]: "all",
  [QueryParams.ScorePlayerCount]: true,
  [QueryParams.PlayerCountRange]: "2 4",
  [QueryParams.ScoredPlayerCounts]: undefined,
  [QueryParams.IdealWieght]: undefined,
  [QueryParams.IdealTime]: undefined,
  [QueryParams.IdealYear]: undefined,
  [QueryParams.ScoreUserRating]: true,
  [QueryParams.ScorePlayerRating]: true,
  [QueryParams.ScoreGeekRating]: false,
  [QueryParams.HiddenGameIds]: undefined,
  [QueryParams.MinWeight]: undefined,
  [QueryParams.MaxWeight]: undefined,
  [QueryParams.MinTime]: undefined,
  [QueryParams.MaxTime]: undefined,
  [QueryParams.MinYear]: undefined,
  [QueryParams.MaxYear]: undefined,
  [QueryParams.ShowBggRank]: false,
  [QueryParams.ShowAge]: false,
  [QueryParams.MaxAge]: undefined,
  [QueryParams.FilterCategories]: undefined,
  [QueryParams.FilterMechanics]: undefined,
  [QueryParams.FilterDesigners]: undefined,
  [QueryParams.FilterPublishers]: undefined,
  [QueryParams.CategoryMatchMode]: "any",
  [QueryParams.MechanicMatchMode]: "any",
  [QueryParams.DesignerMatchMode]: "any",
  [QueryParams.PublisherMatchMode]: "any",
}

export const getQueryParam = (queryParam: QueryParams) =>
  (new URLSearchParams(window.location.search)).get(queryParam);

export const getTypedStringQueryParam = <T>(queryParam: QueryParams): T => {
  const param = getQueryParam(queryParam) as T;
  return param === null ? defaultQueryValues[queryParam] as T : param;
}

export const getStringQueryParam = (queryParam: QueryParams): string => {
  const param = getQueryParam(queryParam);
  return param === null ? defaultQueryValues[queryParam] as string : param;
}

export const getNumberQueryParam = (queryParam: QueryParams): number => {
  const param = getQueryParam(queryParam);
  if (!param) return defaultQueryValues[queryParam] as number;
  const parsed = parseFloat(param);
  return isNaN(parsed) ? defaultQueryValues[queryParam] as number : parsed;
}

export const getNumberArrayQueryParam = (queryParam: QueryParams): number[] => {
  const param = getQueryParam(queryParam);
  const arrayString = !param ? defaultQueryValues[queryParam] as string : param;
  return [parseInt(arrayString.split(" ")[0]), parseInt(arrayString.split(" ")[1])];
}

export const parsePlayerCounts = (raw: string | null | undefined, fallback: number[] = [2, 3, 4]): number[] => {
  if (!raw || !raw.trim()) {
    return [...fallback];
  }

  const clampValid = (nums: number[]): number[] =>
    [...new Set(nums.filter(n => !isNaN(n) && n >= 1 && n <= 10))].sort((a, b) => a - b);

  if (raw.includes(",")) {
    const parsed = clampValid(raw.split(",").map(s => parseInt(s.trim())));
    return parsed.length ? parsed : [...fallback];
  }

  const parts = raw.trim().split(/\s+/).map(s => parseInt(s)).filter(n => !isNaN(n));
  if (parts.length === 2 && parts[0] <= parts[1]) {
    const min = Math.max(1, parts[0]);
    const max = Math.min(10, parts[1]);
    if (min <= max) {
      return Array.from({ length: max - min + 1 }, (_, i) => min + i);
    }
  }

  const parsed = clampValid(parts);
  return parsed.length ? parsed : [...fallback];
};

export const serializePlayerCounts = (counts: number[]): string => {
  const sorted = [...new Set(counts.filter(n => !isNaN(n) && n >= 1 && n <= 10))].sort((a, b) => a - b);
  if (!sorted.length) {
    return "";
  }
  const isContiguous = sorted.length >= 2 && sorted.every((val, i) => i === 0 || val === sorted[i - 1] + 1);
  if (isContiguous) {
    return `${sorted[0]} ${sorted[sorted.length - 1]}`;
  }
  return sorted.join(",");
};

export const parseIdList = (raw: string | null | undefined): number[] => {
  if (!raw || !raw.trim()) return [];
  const ids = raw
    .split(/[\s,]+/)
    .map(part => parseInt(part.trim(), 10))
    .filter(n => !isNaN(n) && n > 0);
  return [...new Set(ids)].sort((a, b) => a - b);
};

export const serializeIdList = (ids: number[]): string | undefined => {
  const normalized = [...new Set(ids.filter(n => !isNaN(n) && n > 0))].sort((a, b) => a - b);
  return normalized.length ? normalized.join(",") : undefined;
};

export const parseStringList = (raw: string | null | undefined): string[] => {
  if (!raw || !raw.trim()) return [];
  const items = raw
    .split("|")
    .map(part => part.trim())
    .filter(part => part.length > 0);
  return [...new Set(items)].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" }));
};

export const serializeStringList = (values: string[]): string | undefined => {
  const normalized = [...new Set(values.map(v => v.trim()).filter(v => v.length > 0))]
    .sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" }));
  return normalized.length ? normalized.join("|") : undefined;
};

export const getEffectiveMinAge = (game: Game): number => {
  if (game.communityMinAge && game.communityMinAge > 0) return game.communityMinAge;
  if (game.minAge && game.minAge > 0) return game.minAge;
  return 0;
};

export const parseOptionalNumber = (
  raw: string | null | undefined,
  options?: { min?: number; max?: number },
): number | undefined => {
  if (raw === null || raw === undefined) return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed)) return undefined;
  if (options?.min !== undefined && parsed < options.min) return undefined;
  if (options?.max !== undefined && parsed > options.max) return undefined;
  return parsed;
};

export const sanitizeDecimalInput = (raw: string): string => {
  const cleaned = raw.replace(/[^0-9.]/g, "");
  const firstDot = cleaned.indexOf(".");
  if (firstDot === -1) return cleaned;
  return cleaned.slice(0, firstDot + 1) + cleaned.slice(firstDot + 1).replace(/\./g, "");
};

export const sanitizeIntegerInput = (raw: string): string =>
  raw.replace(/[^0-9]/g, "");

export const formatRangeFilterLabel = (
  prefix: string,
  min?: number,
  max?: number,
  suffix = "",
): string | null => {
  if (min !== undefined && max !== undefined) {
    return `${prefix} ${min}–${max}${suffix}`;
  }
  if (min !== undefined) {
    return `${prefix} ${min}${suffix}+`;
  }
  if (max !== undefined) {
    return `${prefix} ≤${max}${suffix}`;
  }
  return null;
};

export const getBoolQueryParam = (queryParam: QueryParams): boolean => {
  const param = getQueryParam(queryParam);
  return param === null ?
    defaultQueryValues[queryParam] as boolean :
    !(param.toLowerCase() === "false" || param.toLowerCase() === "f" || param === "0" || param === "no");
}

export const getSortLabel = (sortOption: SortOptions) => {
  switch (sortOption) {
    case "game": return "Game";
    case "id": return "ID";
    case "thread": return "# in Thread";
    case "geek-list": return "# on GeekList";
    case "gr-index": return "GR Index";
    case "user-rating": return "User Rating";
    case "status": return "Status";
    case "plays": return "Plays";
    case "player-rating": return "Average Rating";
    case "geek-rating": return "Geek Rating";
    case "bgg-rank": return "BGG Rank";
    case "age": return "Age";
    case "weight": return "Weight";
    case "time": return "Time";
    case "year": return "Year";
  }
}

export const getUsernamesFromString = (usernamesString: string | undefined | null): string[] => {
  const spacesWithQuotesRegex = /[^a-zA-Z0-9_\-"](?=(?:[^"]*"[^"]*")*[^"]*$)/;
  const usernames = usernamesString?.split(spacesWithQuotesRegex).map(u => u.replaceAll('"', ''));
  return usernames?.filter(u => u.length) ?? [];
}

export const getGameIdsFromString = (gameIdsString: string | undefined | null): number[] =>
  gameIdsString?.split(/[^0-9]/).filter(id => id.length).map(id => parseInt(id)) ?? [];

export const getIdFromString = (idString: string | undefined | null): number | undefined => {
  const parsedId = parseInt(idString?.split(/[^0-9]/).find(id => id.length) || "");
  return isNaN(parsedId) ? undefined : parsedId;
}

export const updateRanks = <T>(
  list: T[],
  scoreGetter: (item: T) => number | undefined,
  idGetter: (item: T) => number,
  rankSetter: (item: T, rank: number | undefined) => void
) => {
  const sorted = [...list].sort((a, b) => (scoreGetter(b) || 0) - (scoreGetter(a) || 0));
  const rankById = new Map<number, number>();
  let lastScore: number | undefined;
  let lastRank = 0;

  for (let i = 0; i < sorted.length; i++) {
    const item = sorted[i];
    const score = scoreGetter(item);
    if (!score) {
      continue;
    }
    const rank = lastScore === score ? lastRank : i + 1;
    rankById.set(idGetter(item), rank);
    lastScore = score;
    lastRank = rank;
  }

  for (const item of list) {
    rankSetter(item, rankById.get(idGetter(item)));
  }
}

export const getGameUserRating = (username: string, game: Game): number | undefined => {
  const filteredPlayerRating = game.userStats.filter(r => r.username === username);

  const hasUserRating = filteredPlayerRating.length === 1;

  return hasUserRating && filteredPlayerRating[0].rating || undefined;
}

export const getGamePlayerCountStats = (count: number, game: Game): PlayerCountStats | undefined =>
  game.playerCountStats.find(s => s.playerCount === count);

export const getBggGameUrl = (gameId: number) =>
  `https://www.boardgamegeek.com/boardgame/${gameId}`;

export const getIsMobileView = (screenWidth: number) => screenWidth < 600;

export const getShowCondensedFooter = (screenWidth: number) => screenWidth < 800;