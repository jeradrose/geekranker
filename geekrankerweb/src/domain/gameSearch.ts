import { searchBggGames } from "../BggApi";
import { Game } from "../models";
import { matchesGameSearch } from "./filtering";

export interface GameSearchSuggestion {
  gameId: number;
  name: string;
  yearPublished?: number;
  isExpansion?: boolean;
  avgPlayerRating?: number;
  bggRank?: number; // ready for Option 3 static rank-sorted index
  source: "cache" | "bgg" | "index" | "manual";
}

export interface GameSearchResult {
  items: GameSearchSuggestion[];
  rateLimited?: boolean;
  error?: string;
}

export interface GameSearchProvider {
  readonly id: string;
  readonly minQueryLength: number;
  readonly debounceMs: number;
  search(query: string, signal?: AbortSignal): Promise<GameSearchResult>;
}

const PURE_NUMERIC_ID_QUERY_REGEX = /^[\s,;#0-9]+$/;

const normalizeTitleForRanking = (value: string): string =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();

const safeParseGame = (raw: string | null): Game | null => {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<Game>;
    if (
      parsed &&
      typeof parsed.gameId === "number" &&
      parsed.gameId > 0 &&
      typeof parsed.name === "string" &&
      parsed.name.trim().length > 0
    ) {
      return parsed as Game;
    }
    return null;
  } catch {
    return null;
  }
};

export const parseNumericIdQuery = (query: string): number[] => {
  const trimmed = query.trim();
  if (!trimmed || !PURE_NUMERIC_ID_QUERY_REGEX.test(trimmed)) {
    return [];
  }

  const matches = trimmed.match(/[0-9]+/g);
  if (!matches) {
    return [];
  }

  const seen = new Set<number>();
  const ids: number[] = [];
  for (const raw of matches) {
    const id = parseInt(raw, 10);
    if (!isNaN(id) && id > 0 && !seen.has(id)) {
      seen.add(id);
      ids.push(id);
    }
  }
  return ids;
};

export const shouldSkipRemoteSearchForNumericQuery = (query: string): boolean => {
  const ids = parseNumericIdQuery(query);
  if (ids.length === 0) {
    return false;
  }
  if (ids.length >= 2) {
    return true;
  }
  const len = String(ids[0]).length;
  return len >= 5 || len < 3;
};

export const getCachedGameMeta = (
  gameId: number,
): { name: string; yearPublished?: number; avgPlayerRating?: number } | null => {
  try {
    const game = safeParseGame(localStorage.getItem(`game-${gameId}`));
    if (!game) return null;
    return {
      name: game.name,
      yearPublished: game.yearPublished > 0 ? game.yearPublished : undefined,
      avgPlayerRating: game.avgPlayerRating > 0 ? game.avgPlayerRating : undefined,
    };
  } catch {
    return null;
  }
};

const getMatchTier = (name: string, rawQuery: string, normalizedQuery: string): number => {
  if (!normalizedQuery) {
    return matchesGameSearch(name, rawQuery) ? 2 : 3;
  }
  const normalizedName = normalizeTitleForRanking(name);
  if (normalizedName === normalizedQuery) return 0;
  if (normalizedName.startsWith(normalizedQuery)) return 1;
  if (matchesGameSearch(name, rawQuery)) return 2;
  return 3;
};

export const rankAndMergeSearchResults = (
  query: string,
  localItems: GameSearchSuggestion[],
  remoteItems: GameSearchSuggestion[],
  options?: { excludeIds?: number[]; limit?: number },
): GameSearchSuggestion[] => {
  const excludeSet = options?.excludeIds?.length ? new Set(options.excludeIds) : null;
  const merged = new Map<number, GameSearchSuggestion>();

  const upsert = (item: GameSearchSuggestion) => {
    if (excludeSet?.has(item.gameId)) return;
    const existing = merged.get(item.gameId);
    if (!existing) {
      merged.set(item.gameId, { ...item });
      return;
    }

    const nextSource: GameSearchSuggestion["source"] =
      existing.source === "index" || item.source === "index"
        ? "index"
        : existing.source === "cache" || item.source === "cache"
          ? "cache"
          : existing.source;

    merged.set(item.gameId, {
      gameId: existing.gameId,
      name: existing.name || item.name,
      yearPublished: existing.yearPublished ?? item.yearPublished,
      isExpansion: existing.isExpansion ?? item.isExpansion,
      avgPlayerRating: existing.avgPlayerRating ?? item.avgPlayerRating,
      bggRank: existing.bggRank ?? item.bggRank,
      source: nextSource,
    });
  };

  for (const item of localItems) upsert(item);
  for (const item of remoteItems) upsert(item);

  const trimmed = query.trim();
  const normalizedQuery = normalizeTitleForRanking(trimmed);
  const parsedIds = parseNumericIdQuery(trimmed);
  const exactId = parsedIds.length === 1 ? parsedIds[0] : null;
  const maxReasonableYear = new Date().getFullYear() + 1;

  const ranked = [...merged.values()].sort((a, b) => {
    // 1. Exact numeric ID match
    if (exactId !== null) {
      const aExact = a.gameId === exactId ? 0 : 1;
      const bExact = b.gameId === exactId ? 0 : 1;
      if (aExact !== bExact) return aExact - bExact;
    }

    // 2. Title match tier
    const aTier = getMatchTier(a.name, trimmed, normalizedQuery);
    const bTier = getMatchTier(b.name, trimmed, normalizedQuery);
    if (aTier !== bTier) return aTier - bTier;

    // 3. BGG rank (Option 3 static rank-sorted index)
    const aRank = a.bggRank && a.bggRank > 0 ? a.bggRank : undefined;
    const bRank = b.bggRank && b.bggRank > 0 ? b.bggRank : undefined;
    if (aRank !== undefined && bRank !== undefined && aRank !== bRank) {
      return aRank - bRank;
    }
    if (aRank !== undefined && bRank === undefined) return -1;
    if (aRank === undefined && bRank !== undefined) return 1;

    // 4. Base game over expansion
    const aExp = a.isExpansion ? 1 : 0;
    const bExp = b.isExpansion ? 1 : 0;
    if (aExp !== bExp) return aExp - bExp;

    // 5. Cached/rated boost
    const aRating = a.avgPlayerRating && a.avgPlayerRating > 0 ? a.avgPlayerRating : 0;
    const bRating = b.avgPlayerRating && b.avgPlayerRating > 0 ? b.avgPlayerRating : 0;
    if (aRating !== bRating) return bRating - aRating;

    // 6. Shorter title length
    if (a.name.length !== b.name.length) return a.name.length - b.name.length;

    // 7. Newer valid publication year
    const aYear = a.yearPublished && a.yearPublished <= maxReasonableYear ? a.yearPublished : 0;
    const bYear = b.yearPublished && b.yearPublished <= maxReasonableYear ? b.yearPublished : 0;
    if (aYear !== bYear) return bYear - aYear;

    // 8. Alphabetical tiebreaker
    return a.name.localeCompare(b.name);
  });

  const limit = options?.limit ?? 50;
  return ranked.slice(0, limit);
};

export const searchLocalGameCache = (query: string, limit = 25): GameSearchSuggestion[] => {
  const trimmed = query.trim();
  if (!trimmed) return [];

  const numericIds = new Set(parseNumericIdQuery(trimmed));
  const matches: GameSearchSuggestion[] = [];

  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key || !key.startsWith("game-") || key === "game-expirations") {
        continue;
      }

      const game = safeParseGame(localStorage.getItem(key));
      if (!game) continue;

      const isIdMatch = String(game.gameId) === trimmed || numericIds.has(game.gameId);
      const isNameMatch = matchesGameSearch(game.name, trimmed);
      if (!isIdMatch && !isNameMatch) continue;

      matches.push({
        gameId: game.gameId,
        name: game.name,
        yearPublished: game.yearPublished > 0 ? game.yearPublished : undefined,
        isExpansion: Boolean(game.isExpansion),
        avgPlayerRating: game.avgPlayerRating > 0 ? game.avgPlayerRating : undefined,
        bggRank: game.bggRank && game.bggRank > 0 ? game.bggRank : undefined,
        source: "cache",
      });
    }
  } catch {
    return [];
  }

  return rankAndMergeSearchResults(trimmed, matches, [], { limit });
};

export const bggGameSearchProvider: GameSearchProvider = {
  id: "bgg-xmlapi2",
  minQueryLength: 3,
  debounceMs: 350,
  async search(query: string, signal?: AbortSignal): Promise<GameSearchResult> {
    const trimmed = query.trim();
    const response = await searchBggGames(trimmed, signal);

    if (!response.rateLimited && !response.error && response.items.length === 0) {
      const words = trimmed.split(/\s+/);
      if (words.length >= 2) {
        let fallbackToken = "";
        for (const word of words) {
          const cleaned = word.replace(/[^\p{L}\p{N}]/gu, "");
          if (cleaned.length >= 4 && cleaned.length > fallbackToken.length) {
            fallbackToken = cleaned;
          }
        }
        if (fallbackToken && fallbackToken.toLowerCase() !== trimmed.toLowerCase()) {
          const fallbackResponse = await searchBggGames(fallbackToken, signal);
          if (fallbackResponse.rateLimited || fallbackResponse.error) {
            return {
              items: [],
              rateLimited: fallbackResponse.rateLimited,
              error: fallbackResponse.error,
            };
          }
          return {
            items: fallbackResponse.items
              .filter(item => matchesGameSearch(item.name, trimmed))
              .map(item => ({
                gameId: item.gameId,
                name: item.name,
                yearPublished: item.yearPublished,
                isExpansion: item.isExpansion,
                source: "bgg" as const,
              })),
          };
        }
      }
    }

    return {
      items: response.items.map(item => ({
        gameId: item.gameId,
        name: item.name,
        yearPublished: item.yearPublished,
        isExpansion: item.isExpansion,
        source: "bgg" as const,
      })),
      rateLimited: response.rateLimited,
      error: response.error,
    };
  },
};
