import { describe, expect, it, vi } from 'vitest';
import { GAME_CACHE_SCHEMA_VERSION, GAME_CACHE_TTL_MS, getGames, getRankings, getUsers } from '../GrApi';
import { ApiState, SetApiState } from '../Utilities';
import {
  buildCollectionXml,
  buildGeekListXml,
  buildThingXml,
  buildThreadXml,
  createFetchResponse,
} from './fixtures/bggXml';

describe('GrApi', () => {
  describe('getUsers', () => {
    it('fetches, maps, and caches user collection stats', async () => {
      const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
        createFetchResponse(
          buildCollectionXml([
            { objectId: 174430, own: true, wishlist: false, rating: 9.5 },
            { objectId: 224517, own: false, wishlist: true, rating: 'N/A' },
          ]),
        ),
      );
      const setApiState = vi.fn<SetApiState>();

      const first = await getUsers(['alice'], [], {}, setApiState);
      expect(fetchSpy).toHaveBeenCalledTimes(1);
      expect(first).toHaveLength(2);
      expect(first[0]).toMatchObject({
        username: 'alice',
        gameId: 174430,
        isOwned: true,
        isWishlisted: false,
        rating: 9.5,
      });
      expect(first[1]).toMatchObject({
        username: 'alice',
        gameId: 224517,
        isOwned: false,
        isWishlisted: true,
        rating: undefined,
      });
      expect(localStorage.getItem('user-alice')).not.toBeNull();

      const second = await getUsers(['alice'], [], {}, setApiState);
      expect(fetchSpy).toHaveBeenCalledTimes(1);
      expect(second).toHaveLength(2);
    });

    it('reports usernamesNotFound when collection has no items', async () => {
      vi.spyOn(globalThis, 'fetch').mockResolvedValue(createFetchResponse(buildCollectionXml([])));
      let state: ApiState = {};
      const setApiState = vi.fn<SetApiState>((updater) => {
        state = typeof updater === 'function' ? updater(state) : updater;
      });

      const stats = await getUsers(['ghost'], [], {}, setApiState);

      expect(stats).toEqual([]);
      expect(state.usernamesNotFound).toEqual(['ghost']);
    });
  });

  describe('getGames', () => {
    it('maps BggGame XML fields, computes player count scores, filters invalid polls, and caches results', async () => {
      const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
        createFetchResponse(
          buildThingXml([
            {
              id: 174430,
              type: 'boardgame',
              name: 'Gloomhaven',
              yearPublished: 2017,
              minPlayTime: 60,
              maxPlayTime: 120,
              average: 8.6,
              bayesAverage: 8.3,
              averageWeight: 3.9,
              playerCountPolls: [
                { numPlayers: '1', best: 5, recommended: 5, notRecommended: 0 },
                { numPlayers: '2', best: 1, recommended: 1, notRecommended: 1 },
                { numPlayers: '3', best: 0, recommended: 0, notRecommended: 0 },
                { numPlayers: '4', best: 0, recommended: 1, notRecommended: 9 },
                { numPlayers: '4+', best: 10, recommended: 0, notRecommended: 0 },
              ],
            },
            {
              id: 250337,
              type: 'boardgameexpansion',
              name: 'Forgotten Circles',
              yearPublished: 2019,
            },
          ]),
        ),
      );
      const setApiState = vi.fn<SetApiState>();

      const games = await getGames([174430, 250337], {}, setApiState);
      expect(fetchSpy).toHaveBeenCalledTimes(1);
      expect(games).toHaveLength(2);

      const gloomhaven = games[0];
      expect(gloomhaven).toMatchObject({
        gameId: 174430,
        name: 'Gloomhaven',
        yearPublished: 2017,
        minPlayTime: 60,
        maxPlayTime: 120,
        avgPlayerRating: 8.6,
        geekRating: 8.3,
        avgWeight: 3.9,
        isExpansion: false,
      });
      // Only 1p and 2p survive (3p has 0 votes, 4p has >=90% not rec, 4+ contains '+')
      expect(gloomhaven.playerCountStats.map((s) => s.playerCount)).toEqual([1, 2]);
      expect(gloomhaven.playerCountStats[0].score).toBeCloseTo((0.5 + 0.5 * 0.75) * 10, 5);
      expect(gloomhaven.playerCountStats[1].score).toBeCloseTo((1 / 3 + (1 / 3) * 0.75) * 10, 5);
      expect(games[1].isExpansion).toBe(true);

      expect(localStorage.getItem('game-174430')).not.toBeNull();
      expect(localStorage.getItem('game-expirations')).not.toBeNull();

      // Cache hit avoids fetch
      const cached = await getGames([174430], {}, setApiState);
      expect(fetchSpy).toHaveBeenCalledTimes(1);
      expect(cached[0].gameId).toBe(174430);
    });

    it('batches uncached game IDs in pages of 20', async () => {
      const ids = Array.from({ length: 25 }, (_, i) => i + 1);
      const fetchSpy = vi
        .spyOn(globalThis, 'fetch')
        .mockResolvedValueOnce(createFetchResponse(buildThingXml(ids.slice(0, 20).map((id) => ({ id, name: `Game ${id}` })))))
        .mockResolvedValueOnce(createFetchResponse(buildThingXml(ids.slice(20).map((id) => ({ id, name: `Game ${id}` })))));
      const setApiState = vi.fn<SetApiState>();

      const games = await getGames(ids, {}, setApiState);

      expect(fetchSpy).toHaveBeenCalledTimes(2);
      expect(fetchSpy.mock.calls[0][0]).toContain(`id=${ids.slice(0, 20).join(',')}`);
      expect(fetchSpy.mock.calls[1][0]).toContain(`id=${ids.slice(20).join(',')}`);
      expect(games).toHaveLength(25);
    });

    it('re-fetches v1 cached games lacking schemaVersion and saves them as v2', async () => {
      const legacyGame = {
        gameId: 174430,
        name: 'Legacy Gloomhaven',
        imageUrl: '',
        playerCountStats: [],
        userStats: [],
        grIndex: 0,
        grIndexRank: 0,
        avgWeight: 3.8,
        avgWeightRank: 0,
        avgPlayerRating: 8.5,
        avgPlayerRatingRank: 0,
        avgUserRating: undefined,
        avgUserRatingRank: 0,
        geekRating: 8.2,
        geekRatingRank: 0,
        minPlayTime: 60,
        maxPlayTime: 120,
        isExpansion: false,
        threadSequence: 0,
        geekListSequence: 0,
        yearPublished: 2017,
      };
      localStorage.setItem('game-174430', JSON.stringify(legacyGame));

      const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
        createFetchResponse(buildThingXml([{ id: 174430, name: 'Gloomhaven Fresh', yearPublished: 2017 }])),
      );

      const games = await getGames([174430], {}, vi.fn());

      expect(fetchSpy).toHaveBeenCalledTimes(1);
      expect(games[0].name).toBe('Gloomhaven Fresh');
      expect(games[0].schemaVersion).toBe(GAME_CACHE_SCHEMA_VERSION);
      const stored = JSON.parse(localStorage.getItem('game-174430') || '{}');
      expect(stored.schemaVersion).toBe(GAME_CACHE_SCHEMA_VERSION);
      expect(typeof stored.cacheDate).toBe('string');
    });

    it('hits cache for v2 games within 14 days and re-fetches games older than 14 days, updating cacheDate on both stores', async () => {
      const freshDate = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString();
      const staleDate = new Date(Date.now() - GAME_CACHE_TTL_MS - 60_000).toISOString();
      const baseGame = {
        imageUrl: '',
        playerCountStats: [],
        userStats: [],
        grIndex: 0,
        grIndexRank: 0,
        avgWeight: 2.5,
        avgWeightRank: 0,
        avgPlayerRating: 7.5,
        avgPlayerRatingRank: 0,
        avgUserRating: undefined,
        avgUserRatingRank: 0,
        geekRating: 7.0,
        geekRatingRank: 0,
        minPlayTime: 30,
        maxPlayTime: 60,
        isExpansion: false,
        threadSequence: 0,
        geekListSequence: 0,
        yearPublished: 2020,
        schemaVersion: GAME_CACHE_SCHEMA_VERSION,
      };
      localStorage.setItem('game-1', JSON.stringify({ ...baseGame, gameId: 1, name: 'Fresh Cached', cacheDate: freshDate }));
      localStorage.setItem('game-2', JSON.stringify({ ...baseGame, gameId: 2, name: 'Stale Cached', cacheDate: staleDate }));
      localStorage.setItem(
        'game-expirations',
        JSON.stringify([
          { gameId: 1, cacheDate: freshDate, accessDate: freshDate },
          { gameId: 2, cacheDate: staleDate, accessDate: staleDate },
        ]),
      );

      const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
        createFetchResponse(buildThingXml([{ id: 2, name: 'Refreshed Game 2' }])),
      );

      const games = await getGames([1, 2], {}, vi.fn());

      expect(fetchSpy).toHaveBeenCalledTimes(1);
      expect(String(fetchSpy.mock.calls[0][0])).toContain('id=2');
      expect(games.find((g) => g.gameId === 1)?.name).toBe('Fresh Cached');
      expect(games.find((g) => g.gameId === 2)?.name).toBe('Refreshed Game 2');

      const storedGame2 = JSON.parse(localStorage.getItem('game-2') || '{}');
      expect(new Date(storedGame2.cacheDate).getTime()).toBeGreaterThan(new Date(staleDate).getTime());

      const expirations = JSON.parse(localStorage.getItem('game-expirations') || '[]');
      const exp2 = expirations.find((e: { gameId: number }) => e.gameId === 2);
      expect(new Date(exp2.cacheDate).getTime()).toBeGreaterThan(new Date(staleDate).getTime());
    });

    it('supports forceRefreshUsers (pulls newly added games without re-fetching valid cached games) and forceRefreshGames', async () => {
      const freshDate = new Date().toISOString();
      localStorage.setItem(
        'user-alice',
        JSON.stringify([
          {
            username: 'alice',
            gameId: 10,
            isOwned: true,
            isWishlisted: false,
            isWantToPlay: false,
            cacheDate: freshDate,
            accessDate: freshDate,
          },
        ]),
      );
      localStorage.setItem(
        'game-10',
        JSON.stringify({
          gameId: 10,
          name: 'Cached Game 10',
          imageUrl: '',
          playerCountStats: [],
          userStats: [],
          grIndex: 0,
          grIndexRank: 0,
          avgWeight: 2,
          avgWeightRank: 0,
          avgPlayerRating: 7.5,
          avgPlayerRatingRank: 0,
          avgUserRating: undefined,
          avgUserRatingRank: 0,
          geekRating: 7.0,
          geekRatingRank: 0,
          minPlayTime: 30,
          maxPlayTime: 60,
          isExpansion: false,
          threadSequence: 0,
          geekListSequence: 0,
          yearPublished: 2020,
          schemaVersion: GAME_CACHE_SCHEMA_VERSION,
          cacheDate: freshDate,
        }),
      );

      const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
        const url = String(input);
        if (url.includes('/collection?username=alice')) {
          return createFetchResponse(
            buildCollectionXml([
              { objectId: 10, own: true, rating: 8 },
              { objectId: 20, own: true, rating: 9 },
            ]),
          );
        }
        if (url.includes('/thing?id=20')) {
          return createFetchResponse(buildThingXml([{ id: 20, name: 'New Game 20' }]));
        }
        if (url.includes('/thing?id=10,20')) {
          return createFetchResponse(
            buildThingXml([
              { id: 10, name: 'Refreshed Game 10' },
              { id: 20, name: 'Refreshed Game 20' },
            ]),
          );
        }
        throw new Error(`Unexpected URL: ${url}`);
      });

      const refreshedUsers = await getRankings(
        ['alice'],
        [],
        undefined,
        undefined,
        {},
        vi.fn(),
        true,
        false,
        false,
        undefined,
        {},
        { forceRefreshUsers: true, forceRefreshGames: false },
      );

      expect(fetchSpy).toHaveBeenCalledTimes(2);
      expect(String(fetchSpy.mock.calls[0][0])).toContain('/collection?username=alice');
      expect(String(fetchSpy.mock.calls[1][0])).toContain('/thing?id=20');
      expect(refreshedUsers.games.map((g) => g.name)).toEqual(['Cached Game 10', 'New Game 20']);

      const refreshedGames = await getGames([10, 20], {}, vi.fn(), undefined, true);
      expect(fetchSpy).toHaveBeenCalledTimes(3);
      expect(String(fetchSpy.mock.calls[2][0])).toContain('/thing?id=10,20');
      expect(refreshedGames.map((g) => g.name)).toEqual(['Refreshed Game 10', 'Refreshed Game 20']);
    });

    it('parses BGG rank, community & published age, categories, mechanics, designers, and publishers', async () => {
      vi.spyOn(globalThis, 'fetch').mockResolvedValue(
        createFetchResponse(
          buildThingXml([
            {
              id: 224517,
              name: 'Brass: Birmingham',
              bggRank: 1,
              minAge: 14,
              suggestedPlayerAgeVotes: [
                { value: '12', numVotes: 5 },
                { value: '14', numVotes: 12 },
                { value: '16', numVotes: 12 },
              ],
              categories: ['Economic', 'Industry / Manufacturing', 'Economic'],
              mechanics: ['Hand Management', 'Network and Route Building'],
              designers: ['Gavan Brown', 'Matt Tolman', 'Martin Wallace'],
              publishers: ['Roxley', '  ', 'Roxley'],
            },
            {
              id: 99999,
              name: 'Unranked Promo',
              bggRank: 'Not Ranked',
              minAge: 10,
              suggestedPlayerAgeVotes: [
                { value: '8', numVotes: 0 },
                { value: '21 and up', numVotes: 0 },
              ],
            },
            {
              id: 88888,
              name: 'Adult Poll Game',
              suggestedPlayerAgeVotes: [
                { value: '18', numVotes: 2 },
                { value: '21 and up', numVotes: 5 },
              ],
            },
          ]),
        ),
      );

      const games = await getGames([224517, 99999, 88888], {}, vi.fn());
      const brass = games.find((g) => g.gameId === 224517)!;
      expect(brass.bggRank).toBe(1);
      expect(brass.minAge).toBe(14);
      // Tie between 14 and 16 picks higher age (16)
      expect(brass.communityMinAge).toBe(16);
      expect(brass.categories).toEqual(['Economic', 'Industry / Manufacturing']);
      expect(brass.mechanics).toEqual(['Hand Management', 'Network and Route Building']);
      expect(brass.designers).toEqual(['Gavan Brown', 'Matt Tolman', 'Martin Wallace']);
      expect(brass.publishers).toEqual(['Roxley']);

      const unranked = games.find((g) => g.gameId === 99999)!;
      expect(unranked.bggRank).toBeUndefined();
      expect(unranked.minAge).toBe(10);
      expect(unranked.communityMinAge).toBeUndefined();
      expect(unranked.categories).toEqual([]);
      expect(unranked.mechanics).toEqual([]);
      expect(unranked.designers).toEqual([]);
      expect(unranked.publishers).toEqual([]);

      const adult = games.find((g) => g.gameId === 88888)!;
      expect(adult.communityMinAge).toBe(21);
      expect(adult.minAge).toBeUndefined();
    });

    it('resolves base-game BGG rank for unranked Big Box & Deluxe compilations, ignores expansions, and caches under v3', async () => {
      const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
        const url = String(input);
        if (url.includes('id=271320,296100,247030')) {
          return createFetchResponse(
            buildThingXml([
              {
                id: 271320,
                name: 'The Castles of Burgundy (2019)',
                bggRank: 'Not Ranked',
                compilationLinks: [
                  { id: 84876, name: 'The Castles of Burgundy' },
                  { id: 132477, name: 'New Hex Tiles Expansion' },
                ],
                implementationLinks: [{ id: 11111, name: 'Older Prototype' }],
              },
              {
                id: 296100,
                name: 'Rococo: Deluxe Edition',
                bggRank: 'Not Ranked',
                compilationLinks: [{ id: 176990, name: 'Rococo: Jewelry Box' }],
                implementationLinks: [{ id: 144344, name: 'Rococo' }],
              },
              {
                id: 247030,
                type: 'boardgameexpansion',
                name: 'Terraforming Mars: Prelude',
                bggRank: 'Not Ranked',
                compilationLinks: [{ id: 167791, name: 'Terraforming Mars' }],
              },
            ]),
          );
        }
        if (url.includes('id=84876,132477,11111,176990,144344')) {
          return createFetchResponse(
            buildThingXml([
              { id: 84876, name: 'The Castles of Burgundy', bggRank: 17 },
              { id: 132477, type: 'boardgameexpansion', name: 'New Hex Tiles Expansion', bggRank: 1 },
              { id: 11111, name: 'Older Prototype', bggRank: 5 },
              { id: 176990, type: 'boardgameexpansion', name: 'Rococo: Jewelry Box', bggRank: 'Not Ranked' },
              { id: 144344, name: 'Rococo', bggRank: 185 },
            ]),
          );
        }
        throw new Error(`Unexpected URL: ${url}`);
      });

      const games = await getGames([271320, 296100, 247030], {}, vi.fn());
      expect(fetchSpy).toHaveBeenCalledTimes(2);
      // Expansion link 167791 must not be requested because 247030 is an expansion
      expect(String(fetchSpy.mock.calls[1][0])).not.toContain('167791');

      const burgundy = games.find(g => g.gameId === 271320)!;
      expect(burgundy.bggRank).toBe(17);
      expect(burgundy.bggRankSourceName).toBe('The Castles of Burgundy');

      const rococo = games.find(g => g.gameId === 296100)!;
      expect(rococo.bggRank).toBe(185);
      expect(rococo.bggRankSourceName).toBe('Rococo');

      const prelude = games.find(g => g.gameId === 247030)!;
      expect(prelude.bggRank).toBeUndefined();
      expect(prelude.bggRankSourceName).toBeUndefined();

      const stored = JSON.parse(localStorage.getItem('game-271320') || '{}');
      expect(stored.schemaVersion).toBe(3);
      expect(stored.bggRank).toBe(17);
      expect(stored.bggRankSourceName).toBe('The Castles of Burgundy');
      // Expansion candidate should not pollute localStorage
      expect(localStorage.getItem('game-132477')).toBeNull();
    });
  });

  describe('getRankings', () => {
    it('merges games from usernames, game IDs, threads, and geeklists with sequences and status filtering', async () => {
      const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
        const url = String(input);
        if (url.includes('/collection?username=alice')) {
          return createFetchResponse(
            buildCollectionXml([
              { objectId: 101, own: true, wishlist: false, rating: 8 },
              { objectId: 102, own: false, wishlist: true, rating: 'N/A' },
              { objectId: 103, own: false, wishlist: false, rating: 7 },
            ]),
          );
        }
        if (url.includes('/thread?id=3029809')) {
          return createFetchResponse(
            buildThreadXml('Rec Thread', [
              'Try https://boardgamegeek.com/boardgame/201 and https://boardgamegeek.com/boardgame/101',
              'Also https://boardgamegeek.com/boardgame/201 again!',
            ]),
          );
        }
        if (url.includes('/geeklist/292379')) {
          return createFetchResponse(
            buildGeekListXml(292379, 'Top List', [
              { objectId: 301, objectType: 'thing', subType: 'boardgame' },
              { objectId: 999, objectType: 'thing', subType: 'videogame' },
              { objectId: 101, objectType: 'thing', subType: 'boardgame' },
            ]),
          );
        }
        if (url.includes('/thing?id=')) {
          return createFetchResponse(
            buildThingXml([
              { id: 401, name: 'Direct Game' },
              { id: 101, name: 'Owned Game' },
              { id: 201, name: 'Thread Game' },
              { id: 301, name: 'GeekList Game' },
            ]),
          );
        }
        throw new Error(`Unexpected URL: ${url}`);
      });
      let state: ApiState = {};
      const setApiState = vi.fn<SetApiState>((updater) => {
        state = typeof updater === 'function' ? updater(state) : updater;
      });

      const result = await getRankings(
        ['alice'],
        [401],
        3029809,
        292379,
        {},
        setApiState,
        true,  // includeOwned
        false, // includeRated
        false, // includeWishlisted
      );

      const thingCall = fetchSpy.mock.calls.find((call) => String(call[0]).includes('/thing?id='));
      expect(thingCall?.[0]).toBe('https://boardgamegeek.com/xmlapi2/thing?id=401,101,201,301&stats=1');

      expect(result.threadTitle).toBe('Rec Thread');
      expect(result.geekListTitle).toBe('Top List');
      expect(result.games.map((g) => g.gameId)).toEqual([401, 101, 201, 301]);

      const owned = result.games.find((g) => g.gameId === 101)!;
      expect(owned.userStats).toHaveLength(1);
      expect(owned.threadSequence).toBe(2);
      expect(owned.geekListSequence).toBe(2);

      expect(result.games.find((g) => g.gameId === 201)?.threadSequence).toBe(1);
      expect(result.games.find((g) => g.gameId === 301)?.geekListSequence).toBe(1);
      expect(state).toEqual({});
    });

    it('narrows /thing fetches to games matching all enabled statuses across users when statusMatchMode is all', async () => {
      const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
        const url = String(input);
        if (url.includes('/collection?username=alice')) {
          return createFetchResponse(
            buildCollectionXml([
              { objectId: 10, own: true, wantToPlay: false },
              { objectId: 20, own: true, wantToPlay: false },
            ]),
          );
        }
        if (url.includes('/collection?username=bob')) {
          return createFetchResponse(
            buildCollectionXml([
              { objectId: 10, own: false, wantToPlay: true },
              { objectId: 30, own: false, wantToPlay: true },
            ]),
          );
        }
        if (url.includes('/thing?id=')) {
          return createFetchResponse(buildThingXml([{ id: 10, name: 'Group Ready' }]));
        }
        throw new Error(`Unexpected URL: ${url}`);
      });

      const result = await getRankings(
        ['alice', 'bob'],
        [],
        undefined,
        undefined,
        {},
        vi.fn(),
        true,
        false,
        false,
        undefined,
        {
          includeWantToPlay: true,
          statusMatchMode: 'all',
        },
      );

      const thingCall = fetchSpy.mock.calls.find((call) => String(call[0]).includes('/thing?id='));
      expect(thingCall?.[0]).toBe('https://boardgamegeek.com/xmlapi2/thing?id=10&stats=1');
      expect(result.games.map((g) => g.gameId)).toEqual([10]);
    });
  });
});
