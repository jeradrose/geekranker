import { describe, expect, it, vi } from 'vitest';
import { getGames, getRankings, getUsers } from '../GrApi';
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
