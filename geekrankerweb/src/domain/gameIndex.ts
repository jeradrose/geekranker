import { compactForSearch, normalizeForSearch } from "./filtering";
import { GameSearchSuggestion, parseNumericIdQuery } from "./gameSearch";

/** `[id, name, yearIntOr0, rankInt, roundedAvg2dpOr0]` */
export type StaticGameTuple = [number, string, number, number, number];

export interface StaticGameIndexPayload {
  v: number;
  generatedAt: string;
  source: string;
  games: StaticGameTuple[];
}

export interface StaticIndexGameMeta {
  name: string;
  yearPublished?: number;
  avgPlayerRating?: number;
  bggRank?: number;
}

interface IndexedGameEntry {
  gameId: number;
  name: string;
  yearPublished?: number;
  bggRank: number;
  avgPlayerRating?: number;
  norm: string;
  compact: string;
}

let cachedEntries: IndexedGameEntry[] | null = null;
let cachedById: Map<number, IndexedGameEntry> | null = null;
let cachedGeneratedAt: string | null = null;
let loadPromise: Promise<boolean> | null = null;
let hasFailedLoad = false;

const toIndexedEntry = (tuple: StaticGameTuple): IndexedGameEntry | null => {
  if (!Array.isArray(tuple) || tuple.length < 5) return null;
  const [gameId, name, year, rank, avg] = tuple;
  if (
    typeof gameId !== "number" ||
    !Number.isFinite(gameId) ||
    gameId <= 0 ||
    typeof name !== "string" ||
    !name ||
    typeof rank !== "number" ||
    !Number.isFinite(rank) ||
    rank <= 0
  ) {
    return null;
  }

  return {
    gameId,
    name,
    yearPublished: typeof year === "number" && year > 0 ? year : undefined,
    bggRank: rank,
    avgPlayerRating: typeof avg === "number" && avg > 0 ? avg : undefined,
    norm: normalizeForSearch(name),
    compact: compactForSearch(name),
  };
};

const populateCache = (games: StaticGameTuple[], generatedAt: string | null): boolean => {
  const entries: IndexedGameEntry[] = [];
  const byId = new Map<number, IndexedGameEntry>();

  for (const tuple of games) {
    const entry = toIndexedEntry(tuple);
    if (!entry || byId.has(entry.gameId)) continue;
    entries.push(entry);
    byId.set(entry.gameId, entry);
  }

  if (entries.length === 0) {
    return false;
  }

  cachedEntries = entries;
  cachedById = byId;
  cachedGeneratedAt = generatedAt;
  hasFailedLoad = false;
  return true;
};

const getIndexUrl = (): string => {
  const base = import.meta.env.BASE_URL || "/";
  const normalizedBase = base.endsWith("/") ? base : `${base}/`;
  return `${normalizedBase}bgg-game-index.json`;
};

/**
 * Lazy-load and pre-normalize `public/bgg-game-index.json`.
 * Never throws and never logs to console so offline/mocked environments
 * gracefully fall back to live BGG search with zero warnings.
 */
export const loadStaticGameIndex = (forceRetry = false): Promise<boolean> => {
  if (cachedEntries !== null) {
    return Promise.resolve(true);
  }
  if (loadPromise !== null) {
    return loadPromise;
  }
  if (hasFailedLoad && !forceRetry) {
    return Promise.resolve(false);
  }

  loadPromise = (async () => {
    try {
      const response = await fetch(getIndexUrl());
      if (!response || !response.ok) {
        hasFailedLoad = true;
        return false;
      }
      const data = (
        typeof response.json === "function"
          ? await response.json()
          : JSON.parse(await response.text())
      ) as Partial<StaticGameIndexPayload>;
      if (!data || !Array.isArray(data.games)) {
        hasFailedLoad = true;
        return false;
      }
      const ok = populateCache(
        data.games,
        typeof data.generatedAt === "string" ? data.generatedAt : null,
      );
      if (!ok) {
        hasFailedLoad = true;
      }
      return ok;
    } catch {
      hasFailedLoad = true;
      return false;
    } finally {
      loadPromise = null;
    }
  })();

  return loadPromise;
};

export const isStaticGameIndexLoaded = (): boolean => cachedEntries !== null;

export const getStaticGameIndexGeneratedAt = (): string | null => cachedGeneratedAt;

export const getStaticIndexGameMeta = (gameId: number): StaticIndexGameMeta | null => {
  const entry = cachedById?.get(gameId);
  if (!entry) return null;
  return {
    name: entry.name,
    yearPublished: entry.yearPublished,
    avgPlayerRating: entry.avgPlayerRating,
    bggRank: entry.bggRank,
  };
};

export const getTopRankedGameIds = (count: number): number[] => {
  if (!cachedEntries || count <= 0) return [];
  return cachedEntries.slice(0, count).map((entry) => entry.gameId);
};

export const getTopRankedSuggestions = (
  limit = 25,
  excludeIds?: number[],
): GameSearchSuggestion[] => {
  if (!cachedEntries || limit <= 0) return [];
  const excludeSet = excludeIds?.length ? new Set(excludeIds) : null;
  const results: GameSearchSuggestion[] = [];
  for (let i = 0; i < cachedEntries.length && results.length < limit; i++) {
    const entry = cachedEntries[i];
    if (excludeSet?.has(entry.gameId)) continue;
    results.push(toSuggestion(entry));
  }
  return results;
};

const toSuggestion = (entry: IndexedGameEntry): GameSearchSuggestion => ({
  gameId: entry.gameId,
  name: entry.name,
  yearPublished: entry.yearPublished,
  isExpansion: false,
  avgPlayerRating: entry.avgPlayerRating,
  bggRank: entry.bggRank,
  source: "index",
});

/**
 * Search the pre-normalized static index in rank order across 3 tiers:
 *   tier 0: exact title or exact numeric ID
 *   tier 1: normalized title prefix
 *   tier 2: substring, compact, or multi-token match
 */
export const searchStaticGameIndex = (query: string, limit = 50): GameSearchSuggestion[] => {
  if (!cachedEntries || limit <= 0) return [];
  const trimmed = query.trim();
  if (!trimmed) return [];

  const normQuery = normalizeForSearch(trimmed);
  const compactQuery = compactForSearch(trimmed);
  const tokens = normQuery ? normQuery.split(" ") : [];
  const numericIds = new Set(parseNumericIdQuery(trimmed));
  const rawLower = trimmed.toLowerCase();

  const tier0: IndexedGameEntry[] = [];
  const tier1: IndexedGameEntry[] = [];
  const tier2: IndexedGameEntry[] = [];

  for (let i = 0; i < cachedEntries.length; i++) {
    const entry = cachedEntries[i];

    if (numericIds.size > 0 && numericIds.has(entry.gameId)) {
      tier0.push(entry);
      if (tier0.length >= limit && numericIds.size === 1) {
        break;
      }
      continue;
    }

    if (!normQuery) {
      if (entry.name.toLowerCase().includes(rawLower)) {
        tier2.push(entry);
      }
      continue;
    }

    if (entry.norm === normQuery) {
      tier0.push(entry);
      continue;
    }

    if (entry.norm.startsWith(normQuery)) {
      tier1.push(entry);
      continue;
    }

    if (
      entry.norm.includes(normQuery) ||
      (compactQuery && entry.compact.includes(compactQuery)) ||
      (tokens.length > 1 && tokens.every((t) => entry.norm.includes(t) || entry.compact.includes(t)))
    ) {
      tier2.push(entry);
    }
  }

  const results: GameSearchSuggestion[] = [];
  for (const bucket of [tier0, tier1, tier2]) {
    for (const entry of bucket) {
      results.push(toSuggestion(entry));
      if (results.length >= limit) {
        return results;
      }
    }
  }
  return results;
};

export const resetStaticGameIndexForTests = (): void => {
  cachedEntries = null;
  cachedById = null;
  cachedGeneratedAt = null;
  loadPromise = null;
  hasFailedLoad = false;
};

export const setStaticGameIndexForTests = (
  games: StaticGameTuple[],
  generatedAt = "2026-12-31",
): void => {
  populateCache(games, generatedAt);
  loadPromise = null;
  hasFailedLoad = false;
};
