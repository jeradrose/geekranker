import { getBggGames, getBggCollection, getBggThread, getBggGeekList } from "./BggApi";
import { BggGame, BggGameLink, BggGamePoll, BggGameRank } from "./BggApiGames";
import { BggCollection } from "./BggApiCollection";
import { Game, GameExpiration, GetRankingsResponse, PlayerCountStats, UserStats } from "./models";
import { ApiState, SetApiState, StatusMatchMode } from "./Utilities";

const firstString = (value: string | string[] | undefined): string =>
  Array.isArray(value) ? (value[0] ?? "") : (value ?? "");

const safeParseJson = <T>(raw: string | null): T | undefined => {
  if (!raw) return undefined;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return undefined;
  }
};

const throwIfAborted = (signal?: AbortSignal) => {
  if (signal?.aborted) {
    throw new DOMException("Aborted", "AbortError");
  }
};

export const GAME_CACHE_SCHEMA_VERSION = 3;
export const GAME_CACHE_TTL_MS = 14 * 24 * 60 * 60 * 1000;

export interface RefreshOptions {
  forceRefreshUsers?: boolean;
  forceRefreshGames?: boolean;
}

export interface ExtraStatusFilters {
  includeWantToPlay?: boolean;
  includeWantToBuy?: boolean;
  includeWantInTrade?: boolean;
  includeForTrade?: boolean;
  includePreordered?: boolean;
  includePrevOwned?: boolean;
  statusMatchMode?: StatusMatchMode;
}

export const getRankings = async (
  usernames: string[],
  gameIds: number[],
  threadId: number | undefined,
  geekListId: number | undefined,
  apiState: ApiState,
  setApiState: SetApiState,
  includeOwned: boolean,
  includeRated: boolean,
  includeWishlisted: boolean,
  signal?: AbortSignal,
  extraStatusFilters: ExtraStatusFilters = {},
  refreshOptions: RefreshOptions = {},
): Promise<GetRankingsResponse> => {
  throwIfAborted(signal);

  const response: GetRankingsResponse = {
    games: [],
    threadTitle: "",
    geekListTitle: "",
  };

  usernames = [...new Set(usernames)].sort();

  const stats = await getUsers(
    usernames,
    getGameExpirations(),
    apiState,
    setApiState,
    signal,
    Boolean(refreshOptions.forceRefreshUsers),
  );
  throwIfAborted(signal);

  const statusPredicates: Array<(s: UserStats) => boolean> = [];
  if (includeOwned) statusPredicates.push(s => s.isOwned);
  if (includeWishlisted) statusPredicates.push(s => s.isWishlisted);
  if (includeRated) statusPredicates.push(s => Boolean(s.rating));
  if (extraStatusFilters.includeWantToPlay) statusPredicates.push(s => Boolean(s.isWantToPlay));
  if (extraStatusFilters.includeWantToBuy) statusPredicates.push(s => Boolean(s.isWantToBuy));
  if (extraStatusFilters.includeWantInTrade) statusPredicates.push(s => Boolean(s.isWantInTrade));
  if (extraStatusFilters.includeForTrade) statusPredicates.push(s => Boolean(s.isForTrade));
  if (extraStatusFilters.includePreordered) statusPredicates.push(s => Boolean(s.isPreordered));
  if (extraStatusFilters.includePrevOwned) statusPredicates.push(s => Boolean(s.isPrevOwned));

  let userGameIds: number[];
  if (extraStatusFilters.statusMatchMode === "all" && statusPredicates.length >= 2) {
    const statsByGameId = new Map<number, UserStats[]>();
    for (const s of stats) {
      const existing = statsByGameId.get(s.gameId);
      if (existing) {
        existing.push(s);
      } else {
        statsByGameId.set(s.gameId, [s]);
      }
    }
    userGameIds = [...statsByGameId.entries()]
      .filter(([, gameStats]) => statusPredicates.every(pred => gameStats.some(pred)))
      .map(([gameId]) => gameId);
  } else {
    userGameIds = stats
      .filter(s => statusPredicates.some(pred => pred(s)))
      .map(s => s.gameId);
  }

  const threadGameIds: number[] = [];

  if (threadId) {
    throwIfAborted(signal);
    setApiState(prev => ({ ...prev, currentlyLoading: 'thread', currentItem: undefined, maxItem: undefined }));

    const thread = await getBggThread(threadId, apiState, setApiState, signal);
    throwIfAborted(signal);
    if (thread) {
      response.threadTitle = firstString(thread.subject);
      const regexp = /boardgamegeek\.com\/boardgame\/([0-9]*)/g;
      const articles = thread.articles?.[0]?.article ?? [];
      threadGameIds.push(
        ...new Set(
          [...articles.flatMap(a =>
            [...(a.body?.[0] ?? "").matchAll(regexp)].map(m => parseInt(m[1]))
          )]
        )
      );
    }
  }

  const geekListGameIds: number[] = [];

  if (geekListId) {
    throwIfAborted(signal);
    setApiState(prev => ({ ...prev, currentlyLoading: 'geeklist', currentItem: undefined, maxItem: undefined }));
    const geekList = await getBggGeekList(geekListId, apiState, setApiState, signal);
    throwIfAborted(signal);
    if (geekList) {
      response.geekListTitle = firstString(geekList.title);

      const items = geekList.item ?? [];
      geekListGameIds.push(
        ...new Set([
          ...items
            .filter(i => i.$?.objecttype === "thing" && i.$?.subtype === "boardgame")
            .map(i => parseInt(i.$.objectid))
        ])
      );
    }
  }

  const gameIdsToLoad = [...new Set([
    ...gameIds,
    ...userGameIds,
    ...threadGameIds,
    ...geekListGameIds,
  ])];

  const games = await getGames(
    gameIdsToLoad,
    apiState,
    setApiState,
    signal,
    Boolean(refreshOptions.forceRefreshGames),
  );
  throwIfAborted(signal);

  games.map(g => {
    g.userStats = stats.filter(s => s.gameId === g.gameId);
    g.threadSequence = threadGameIds.indexOf(g.gameId) + 1;
    g.geekListSequence = geekListGameIds.indexOf(g.gameId) + 1;
  });

  response.games = games;

  setApiState(prev => {
    const next: ApiState = {};
    if (prev.usernamesNotFound) next.usernamesNotFound = prev.usernamesNotFound;
    if (prev.isNotFound) next.isNotFound = prev.isNotFound;
    return next;
  });

  return response;
}

const getGameExpirations = (): GameExpiration[] => {
  const parsed = safeParseJson<unknown>(localStorage.getItem('game-expirations'));
  return Array.isArray(parsed) ? (parsed as GameExpiration[]) : [];
};

const isCachedGameValid = (game: Game | undefined, expiration?: GameExpiration): boolean => {
  if (!game || typeof game.gameId !== 'number' || !Array.isArray(game.playerCountStats)) {
    return false;
  }
  if (game.schemaVersion !== GAME_CACHE_SCHEMA_VERSION) {
    return false;
  }
  const rawCacheDate = game.cacheDate ?? expiration?.cacheDate;
  if (!rawCacheDate) {
    return false;
  }
  const cachedAt = new Date(rawCacheDate).getTime();
  if (isNaN(cachedAt)) {
    return false;
  }
  return Date.now() - cachedAt <= GAME_CACHE_TTL_MS;
};

export const getGames = async (
  gameIds: number[],
  apiState: ApiState,
  setApiState: SetApiState,
  signal?: AbortSignal,
  forceRefresh = false,
): Promise<Game[]> => {
  throwIfAborted(signal);

  const gameExpirations = getGameExpirations();
  const expirationById = new Map<number, GameExpiration>(gameExpirations.map(ge => [ge.gameId, ge]));
  let expirationsChanged = false;

  const games: Game[] = [];
  if (!forceRefresh) {
    const now = new Date();
    for (const id of gameIds) {
      const parsed = safeParseJson<Game>(localStorage.getItem(`game-${id}`));
      const expiration = expirationById.get(id);
      if (isCachedGameValid(parsed, expiration)) {
        games.push(parsed!);
        if (expiration) {
          expiration.accessDate = now;
          expirationsChanged = true;
        }
      }
    }
  }

  const missingGameIds = gameIds.filter(id => !games.find(g => g.gameId === id));

  if (missingGameIds.length) {
    const gamesPerPage = 20;
    const totalPages = Math.ceil(missingGameIds.length / gamesPerPage);
    const pendingCompilations: Array<{
      game: Game;
      compilationIds: number[];
      implementationIds: number[];
    }> = [];

    for (let page = 0; page < totalPages; page++) {
      throwIfAborted(signal);

      setApiState(prev => ({
        ...prev,
        currentlyLoading: 'games',
        currentItem: page,
        maxItem: totalPages,
      }));

      const startGame = (page * gamesPerPage);
      const endGame = Math.min(((page + 1) * gamesPerPage), missingGameIds.length);
      const gameIdsToLoad = missingGameIds.slice(startGame, endGame);

      if (!gameIdsToLoad.length) continue;

      const bggGames = await getBggGames(gameIdsToLoad, apiState, setApiState, signal);
      throwIfAborted(signal);

      const safeBggGames = bggGames ?? [];
      const newGames = safeBggGames.map(bggGameToGrGame);

      for (let i = 0; i < newGames.length; i++) {
        const game = newGames[i];
        cacheGame(game, gameExpirations);
        if (!game.isExpansion && !game.bggRank) {
          const candidates = extractCompilationCandidates(safeBggGames[i]);
          if (candidates.compilationIds.length > 0 || candidates.implementationIds.length > 0) {
            pendingCompilations.push({ game, ...candidates });
          }
        }
      }

      games.push(...newGames);
    }

    if (pendingCompilations.length > 0) {
      const candidateInfo = new Map<number, { isExpansion: boolean; name: string; bggRank?: number }>();
      for (const loaded of games) {
        if (loaded.bggRank && loaded.bggRank > 0) {
          candidateInfo.set(loaded.gameId, {
            isExpansion: loaded.isExpansion,
            name: loaded.name,
            bggRank: loaded.bggRank,
          });
        }
      }

      const uncachedCandidateIds = new Set<number>();
      for (const entry of pendingCompilations) {
        for (const id of [...entry.compilationIds, ...entry.implementationIds]) {
          if (candidateInfo.has(id)) continue;
          const cached = safeParseJson<Game>(localStorage.getItem(`game-${id}`));
          if (isCachedGameValid(cached, expirationById.get(id))) {
            candidateInfo.set(id, {
              isExpansion: cached!.isExpansion,
              name: cached!.name,
              bggRank: cached!.bggRank,
            });
          } else {
            uncachedCandidateIds.add(id);
          }
        }
      }

      const idsToFetch = [...uncachedCandidateIds];
      const noopSetApiState: SetApiState = () => {};
      for (let i = 0; i < idsToFetch.length; i += gamesPerPage) {
        throwIfAborted(signal);
        const batch = idsToFetch.slice(i, i + gamesPerPage);
        try {
          const bggCandidates = await getBggGames(batch, apiState, noopSetApiState, signal);
          throwIfAborted(signal);
          for (const bgg of bggCandidates ?? []) {
            const id = parseInt(bgg.$.id.toString(), 10);
            if (isNaN(id) || id <= 0) continue;
            const name = bgg.name?.find(n => n.$?.type === "primary")?.$.value || "";
            const ranks = bgg.statistics?.[0]?.ratings?.[0]?.ranks?.[0]?.rank;
            candidateInfo.set(id, {
              isExpansion: bgg.$.type === "boardgameexpansion",
              name,
              bggRank: parseBggRank(ranks),
            });
          }
        } catch (ex) {
          if (
            signal?.aborted ||
            (ex instanceof DOMException && ex.name === "AbortError") ||
            (ex instanceof Error && ex.name === "AbortError")
          ) {
            throw ex;
          }
          // Non-fatal: leave unranked compilation games as-is if fallback lookup fails.
        }
      }

      const pickBestRankedBase = (ids: number[]) => {
        let best: { isExpansion: boolean; name: string; bggRank: number } | undefined;
        for (const id of ids) {
          const info = candidateInfo.get(id);
          if (!info || info.isExpansion || !info.bggRank || info.bggRank <= 0) continue;
          if (!best || info.bggRank < best.bggRank) {
            best = { isExpansion: false, name: info.name, bggRank: info.bggRank };
          }
        }
        return best;
      };

      for (const entry of pendingCompilations) {
        const resolved =
          pickBestRankedBase(entry.compilationIds) ??
          pickBestRankedBase(entry.implementationIds);
        if (resolved) {
          entry.game.bggRank = resolved.bggRank;
          entry.game.bggRankSourceName = resolved.name;
          cacheGame(entry.game, gameExpirations);
        }
      }
    }

    setLocalStorageSafely('game-expirations', gameExpirations, gameExpirations);
  } else if (expirationsChanged) {
    setLocalStorageSafely('game-expirations', gameExpirations, gameExpirations);
  }

  return games;
}

const setLocalStorageSafely = (key: string, object: any, gameExpirations: GameExpiration[]) => {
  const serialized = JSON.stringify(object);

  while (true) {
    try {
      localStorage.setItem(key, serialized);
      return;
    } catch {
      if (!gameExpirations.length) {
        return;
      }

      const oldestGames = gameExpirations
        .sort((a, b) =>
          Math.min(new Date(a.accessDate).getTime(), new Date(a.cacheDate).getTime()) -
          Math.min(new Date(b.accessDate).getTime(), new Date(b.cacheDate).getTime()))
        .slice(0, 100)
        .map(g => g.gameId);

      let removedCount = 0;
      oldestGames.forEach(id => {
        localStorage.removeItem(`game-${id}`);

        const index = gameExpirations.findIndex(ge => ge.gameId === id);
        if (index >= 0) {
          gameExpirations.splice(index, 1);
          removedCount++;
        }
      });

      if (removedCount === 0) {
        return;
      }
    }
  }
}

const cacheGame = (game: Game, gameExpirations: GameExpiration[]) => {
  const now = new Date();
  game.schemaVersion = GAME_CACHE_SCHEMA_VERSION;
  game.cacheDate = now.toISOString();

  let gameExpiration = gameExpirations.find(ge => ge.gameId === game.gameId);
  if (!gameExpiration) {
    gameExpiration = {
      gameId: game.gameId,
      accessDate: now,
      cacheDate: now,
    };

    gameExpirations.push(gameExpiration);
  } else {
    gameExpiration.accessDate = now;
    gameExpiration.cacheDate = now;
  }
  setLocalStorageSafely(`game-${game.gameId}`, game, gameExpirations);
}

const getDateHasExpired = (cacheDate: Date): boolean => {
  const now = new Date();
  const cacheDateDate = new Date(cacheDate);
  const expirationDate = new Date(cacheDateDate.getTime() + 86400000);
  return now.getTime() - expirationDate.getTime() > 0;
}

export const getUsers = async (
  usernames: string[],
  gameExpirations: GameExpiration[],
  apiState: ApiState,
  setApiState: SetApiState,
  signal?: AbortSignal,
  forceRefresh = false,
): Promise<UserStats[]> => {
  throwIfAborted(signal);

  const userStats: UserStats[] = forceRefresh
    ? []
    : usernames
        .map(u => safeParseJson<unknown>(localStorage.getItem(`user-${u}`)))
        .filter((parsed): parsed is UserStats[] => Array.isArray(parsed))
        .flat()
        .filter((us: UserStats) =>
          Boolean(
            us &&
            typeof us.username === 'string' &&
            typeof us.gameId === 'number' &&
            typeof us.isWantToPlay === 'boolean' &&
            !getDateHasExpired(us.cacheDate)
          )
        );

  const missingUsernames = usernames.filter(u => !userStats.find(us => us.username === u));

  if (missingUsernames.length) {
    const newUserStats = (await Promise.all(
      missingUsernames.map(async (u) => {
        throwIfAborted(signal);
        setApiState(prev => ({ ...prev, currentlyLoading: 'users', currentItem: undefined, maxItem: undefined }));
        const response = await getBggCollection(u, apiState, setApiState, signal);
        throwIfAborted(signal);

        if (!response.item || !response.item.length) {

          setApiState(prev => ({ ...prev, usernamesNotFound: [...(prev.usernamesNotFound || []), u] }));
          return [];
        } else {
          return bggCollectionToUserStats(response, u);
        }
      })
    )).flat();

    throwIfAborted(signal);

    missingUsernames.map(u => setLocalStorageSafely(`user-${u}`, newUserStats.filter(us => us.username === u), gameExpirations))

    userStats.push(...newUserStats);
  }

  return userStats;
}

const extractLinks = (links: BggGameLink[] | undefined, type: string): string[] => {
  if (!links?.length) return [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const link of links) {
    if (link.$?.type !== type) continue;
    const value = link.$?.value?.trim();
    if (!value || seen.has(value)) continue;
    seen.add(value);
    result.push(value);
  }
  return result;
};

const extractCompilationCandidates = (
  bggGame: BggGame,
): { compilationIds: number[]; implementationIds: number[] } => {
  const compilationIds: number[] = [];
  const implementationIds: number[] = [];
  const seenComp = new Set<number>();
  const seenImpl = new Set<number>();

  for (const link of bggGame.link ?? []) {
    if (link.$?.inbound !== "true") continue;
    const id = parseInt(link.$?.id ?? "", 10);
    if (isNaN(id) || id <= 0) continue;
    if (link.$.type === "boardgamecompilation" && !seenComp.has(id)) {
      seenComp.add(id);
      compilationIds.push(id);
    } else if (link.$.type === "boardgameimplementation" && !seenImpl.has(id)) {
      seenImpl.add(id);
      implementationIds.push(id);
    }
  }

  return { compilationIds, implementationIds };
};

const parseBggRank = (ranks: BggGameRank[] | undefined): number | undefined => {
  if (!ranks?.length) return undefined;
  const boardgameRank =
    ranks.find(r => r.$?.type === "subtype" && r.$?.name === "boardgame") ??
    ranks.find(r => r.$?.name === "boardgame");
  const raw = boardgameRank?.$?.value;
  if (!raw || raw === "Not Ranked") return undefined;
  const parsed = parseInt(raw, 10);
  return !isNaN(parsed) && parsed > 0 ? parsed : undefined;
};

const parseCommunityMinAge = (polls: BggGamePoll[] | undefined): number | undefined => {
  const agePoll = polls?.find(p => p.$?.name === "suggested_playerage");
  const results = agePoll?.results?.[0]?.result ?? [];
  let bestVotes = 0;
  let bestAge: number | undefined;

  for (const r of results) {
    const votes = parseInt(r.$?.numvotes ?? "0", 10);
    if (isNaN(votes) || votes <= 0) continue;
    const age = parseInt(r.$?.value ?? "", 10);
    if (isNaN(age) || age <= 0) continue;
    if (votes > bestVotes || (votes === bestVotes && (bestAge === undefined || age > bestAge))) {
      bestVotes = votes;
      bestAge = age;
    }
  }

  return bestAge;
};

const bggGameToGrGame = (bggGame: BggGame): Game => {
  const ratings = bggGame.statistics?.[0]?.ratings?.[0];
  const pollResults = bggGame.poll?.find(p => p.$?.name === "suggested_numplayers")?.results ?? [];
  const rawMinAge = parseInt(bggGame.minage?.[0]?.$?.value ?? "0", 10);
  const categories = extractLinks(bggGame.link, "boardgamecategory");
  const mechanics = extractLinks(bggGame.link, "boardgamemechanic");
  const designers = extractLinks(bggGame.link, "boardgamedesigner");
  const publishers = extractLinks(bggGame.link, "boardgamepublisher");

  const game: Game = {
    gameId: parseInt(bggGame.$.id.toString()),
    name: bggGame.name?.find(n => n.$?.type === "primary")?.$.value || "",
    imageUrl: firstString(bggGame.thumbnail),
    grIndex: 0,
    grIndexRank: 0,
    geekRating: parseFloat(ratings?.bayesaverage?.[0]?.$?.value ?? "0") || 0,
    geekRatingRank: 0,
    avgPlayerRating: parseFloat(ratings?.average?.[0]?.$?.value ?? "0") || 0,
    avgPlayerRatingRank: 0,
    avgUserRating: 0,
    avgUserRatingRank: 0,
    avgWeight: parseFloat(ratings?.averageweight?.[0]?.$?.value ?? "0") || 0,
    avgWeightRank: 0,
    minPlayTime: parseInt(bggGame.minplaytime?.[0]?.$?.value ?? "0") || 0,
    maxPlayTime: parseInt(bggGame.maxplaytime?.[0]?.$?.value ?? "0") || 0,
    isExpansion: bggGame.$.type === "boardgameexpansion",
    playerCountStats: pollResults
      .filter(r => r.$?.numplayers && !isNaN(parseInt(r.$.numplayers)) && parseInt(r.$.numplayers) > 0 && r.$.numplayers.indexOf("+") === -1)
      .map(r => {
        const results = r.result ?? [];
        const bestVotes = parseInt(results.find(r2 => r2.$?.value === "Best")?.$?.numvotes || "0");
        const recommendedVotes = parseInt(results.find(r2 => r2.$?.value === "Recommended")?.$?.numvotes || "0");
        const notRecommendedVotes = parseInt(results.find(r2 => r2.$?.value === "Not Recommended")?.$?.numvotes || "0");
        const totalVotes = bestVotes + recommendedVotes + notRecommendedVotes;

        const stats: PlayerCountStats = {
          playerCount: parseInt(r.$?.numplayers ?? "0"),
          bestVotes: bestVotes,
          recommendedVotes: recommendedVotes,
          notRecommendedVotes: notRecommendedVotes,
          bestPercent: totalVotes && bestVotes / totalVotes,
          recommendedPercent: totalVotes && recommendedVotes / totalVotes,
          notRecommendedPercent: totalVotes && notRecommendedVotes / totalVotes,
          rank: 0,
          score: 0,
          totalVotes: totalVotes,
        };

        stats.score = (stats.bestPercent + (stats.recommendedPercent * (3.0 / 4))) * 10.0;

        return stats;
      })
      .filter(r => r.notRecommendedPercent < 0.9 && r.totalVotes),
    userStats: [],
    threadSequence: 0,
    geekListSequence: 0,
    yearPublished: parseInt(bggGame.yearpublished?.[0]?.$?.value ?? "0") || 0,
    bggRank: parseBggRank(ratings?.ranks?.[0]?.rank),
    minAge: !isNaN(rawMinAge) && rawMinAge > 0 ? rawMinAge : undefined,
    communityMinAge: parseCommunityMinAge(bggGame.poll),
    categories,
    mechanics,
    designers,
    publishers,
    schemaVersion: GAME_CACHE_SCHEMA_VERSION,
    cacheDate: new Date().toISOString(),
  };

  return game;
}

const bggCollectionToUserStats = (bggCollection: BggCollection, username: string): UserStats[] => {
  return (bggCollection.item ?? [])
    .filter(g => g?.$?.objectid)
    .map(g => {
      const ratingValue = g.stats?.[0]?.rating?.[0]?.$?.value;
      const parsedRating = ratingValue && ratingValue !== "N/A" ? parseFloat(ratingValue) : undefined;
      const statusAttrs = g.status?.[0]?.$;
      return {
        username,
        gameId: parseInt(g.$.objectid),
        isOwned: statusAttrs?.own === "1",
        isWishlisted: statusAttrs?.wishlist === "1",
        isWantToPlay: statusAttrs?.wanttoplay === "1",
        isWantToBuy: statusAttrs?.wanttobuy === "1",
        isWantInTrade: statusAttrs?.want === "1",
        isForTrade: statusAttrs?.fortrade === "1",
        isPreordered: statusAttrs?.preordered === "1",
        isPrevOwned: statusAttrs?.prevowned === "1",
        numPlays: parseInt(firstString(g.numplays) || "0") || 0,
        rating: parsedRating !== undefined && !isNaN(parsedRating) ? parsedRating : undefined,
        rank: undefined,
        cacheDate: new Date(),
        accessDate: new Date(),
      };
    });
}