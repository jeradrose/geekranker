import { describe, expect, it } from 'vitest';
import { Game } from '../models';
import {
  QueryParams,
  defaultQueryValues,
  getBggGameUrl,
  getBoolQueryParam,
  getGameIdsFromString,
  getGamePlayerCountStats,
  getGameUserRating,
  getIdFromString,
  getIsMobileView,
  getNumberArrayQueryParam,
  parsePlayerCounts,
  serializePlayerCounts,
  getNumberQueryParam,
  getQueryParam,
  getShowCondensedFooter,
  getSortLabel,
  getStringQueryParam,
  getTypedStringQueryParam,
  getUsernamesFromString,
  sortOptions,
  updateRanks,
} from '../Utilities';
import { setUrlSearch } from './testUtils';

const createGame = (overrides: Partial<Game> = {}): Game => ({
  gameId: 1,
  name: 'Test Game',
  imageUrl: 'https://example.com/img.jpg',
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
  ...overrides,
});

describe('Utilities', () => {
  describe('getUsernamesFromString', () => {
    it('parses single, multiple, and punctuated usernames', () => {
      expect(getUsernamesFromString('alice')).toEqual(['alice']);
      expect(getUsernamesFromString('alice bob, carol;dave')).toEqual(['alice', 'bob', 'carol', 'dave']);
      expect(getUsernamesFromString('user_1 board-gamer')).toEqual(['user_1', 'board-gamer']);
    });

    it('preserves spaces inside quoted usernames', () => {
      expect(getUsernamesFromString('"Team Pixie" alice "Le Yann"')).toEqual([
        'Team Pixie',
        'alice',
        'Le Yann',
      ]);
    });

    it('returns empty array for empty, null, or undefined input', () => {
      expect(getUsernamesFromString('')).toEqual([]);
      expect(getUsernamesFromString(null)).toEqual([]);
      expect(getUsernamesFromString(undefined)).toEqual([]);
    });
  });

  describe('getGameIdsFromString and getIdFromString', () => {
    it('extracts multiple game IDs from spaces, commas, URLs, or noise', () => {
      expect(getGameIdsFromString('174430 224517,167791')).toEqual([174430, 224517, 167791]);
      expect(getGameIdsFromString('ids: 13 / 42; 99')).toEqual([13, 42, 99]);
      expect(getGameIdsFromString('')).toEqual([]);
      expect(getGameIdsFromString(null)).toEqual([]);
      expect(getGameIdsFromString(undefined)).toEqual([]);
    });

    it('extracts the first numeric ID from strings or URLs', () => {
      expect(getIdFromString('3029809')).toBe(3029809);
      expect(getIdFromString('https://boardgamegeek.com/thread/3029809/geek-ranker')).toBe(3029809);
      expect(getIdFromString('no digits here')).toBeUndefined();
      expect(getIdFromString('')).toBeUndefined();
      expect(getIdFromString(null)).toBeUndefined();
    });
  });

  describe('query parameter helpers', () => {
    it('reads raw, string, and typed string query params with defaults', () => {
      expect(getQueryParam(QueryParams.Usernames)).toBeNull();
      expect(getStringQueryParam(QueryParams.SelectedTab)).toBe(defaultQueryValues[QueryParams.SelectedTab]);
      expect(getTypedStringQueryParam<string>(QueryParams.GameIdFilter)).toBe('all');

      setUrlSearch('u=alice&tab=geeklist&fid=only-selected');
      expect(getQueryParam(QueryParams.Usernames)).toBe('alice');
      expect(getStringQueryParam(QueryParams.SelectedTab)).toBe('geeklist');
      expect(getTypedStringQueryParam<string>(QueryParams.GameIdFilter)).toBe('only-selected');
    });

    it('parses integer number query params and returns default when missing', () => {
      expect(getNumberQueryParam(QueryParams.IdealTime)).toBeUndefined();
      setUrlSearch('it=90&iw=3&iy=2022');
      expect(getNumberQueryParam(QueryParams.IdealTime)).toBe(90);
      expect(getNumberQueryParam(QueryParams.IdealWieght)).toBe(3);
      expect(getNumberQueryParam(QueryParams.IdealYear)).toBe(2022);
    });

    it('parses player count range array with default [2, 4]', () => {
      expect(getNumberArrayQueryParam(QueryParams.PlayerCountRange)).toEqual([2, 4]);
      setUrlSearch('pc=1+5');
      expect(getNumberArrayQueryParam(QueryParams.PlayerCountRange)).toEqual([1, 5]);
    });

    it('parses and serializes contiguous and non-contiguous player counts', () => {
      expect(parsePlayerCounts(null)).toEqual([2, 3, 4]);
      expect(parsePlayerCounts('2 4')).toEqual([2, 3, 4]);
      expect(parsePlayerCounts('2,4,5')).toEqual([2, 4, 5]);
      expect(parsePlayerCounts('3')).toEqual([3]);
      expect(serializePlayerCounts([2, 3, 4])).toBe('2 4');
      expect(serializePlayerCounts([4, 2, 5])).toBe('2,4,5');
      expect(serializePlayerCounts([3])).toBe('3');
    });

    it('parses boolean query params across truthy, falsy, and default cases', () => {
      expect(getBoolQueryParam(QueryParams.IncludeOwned)).toBe(true);
      expect(getBoolQueryParam(QueryParams.ShowYear)).toBe(false);

      setUrlSearch('own=0&wish=1&rated=true&base=false&exp=f&sw=no');
      expect(getBoolQueryParam(QueryParams.IncludeOwned)).toBe(false);
      expect(getBoolQueryParam(QueryParams.IncludeWishlisted)).toBe(true);
      expect(getBoolQueryParam(QueryParams.IncludeRated)).toBe(true);
      expect(getBoolQueryParam(QueryParams.IncludeBase)).toBe(false);
      expect(getBoolQueryParam(QueryParams.IncludeExpansion)).toBe(false);
      expect(getBoolQueryParam(QueryParams.ShowWeight)).toBe(false);
    });
  });

  describe('getSortLabel', () => {
    it('returns labels for all supported sort options', () => {
      const labels = sortOptions.map((option) => getSortLabel(option));
      expect(labels).toEqual([
        'Game',
        'ID',
        'GR Index',
        'User Rating',
        'Status',
        'Plays',
        'Average Rating',
        'Geek Rating',
        'BGG Rank',
        'Age',
        'Weight',
        'Time',
        '# in Thread',
        '# on GeekList',
        'Year',
      ]);
    });
  });

  describe('updateRanks', () => {
    it('assigns descending 1-based ranks and falsy rank for 0/undefined scores', () => {
      const items = [
        { id: 1, score: 5.0 as number | undefined, rank: undefined as number | undefined },
        { id: 2, score: 9.0, rank: undefined },
        { id: 3, score: 0, rank: undefined },
        { id: 4, score: undefined, rank: undefined },
      ];

      updateRanks(
        items,
        (i) => i.score,
        (i) => i.id,
        (i, r) => {
          i.rank = r;
        },
      );

      expect(items.find((i) => i.id === 2)?.rank).toBe(1);
      expect(items.find((i) => i.id === 1)?.rank).toBe(2);
      expect(items.find((i) => i.id === 3)?.rank).toBeFalsy();
      expect(items.find((i) => i.id === 4)?.rank).toBeFalsy();
    });

    it('BUG-28: assigns tied standard competition ranks without mutating input array order', () => {
      const items = [
        { id: 10, score: 8.0 as number | undefined, rank: undefined as number | undefined },
        { id: 20, score: 10.0, rank: undefined },
        { id: 30, score: 10.0, rank: undefined },
        { id: 40, score: 0, rank: undefined },
      ];

      updateRanks(
        items,
        (i) => i.score,
        (i) => i.id,
        (i, r) => {
          i.rank = r;
        },
      );

      expect(items.map((i) => i.id)).toEqual([10, 20, 30, 40]);
      expect(items.find((i) => i.id === 20)?.rank).toBe(1);
      expect(items.find((i) => i.id === 30)?.rank).toBe(1);
      expect(items.find((i) => i.id === 10)?.rank).toBe(3);
      expect(items.find((i) => i.id === 40)?.rank).toBeUndefined();
    });
  });

  describe('game helpers and viewport breakpoints', () => {
    it('returns user rating only for a single matching user entry with a rating', () => {
      const game = createGame({
        userStats: [
          {
            username: 'alice',
            gameId: 1,
            rating: 8.5,
            rank: 1,
            isOwned: true,
            isWishlisted: false,
            cacheDate: new Date(),
            accessDate: new Date(),
          },
          {
            username: 'bob',
            gameId: 1,
            rating: undefined,
            rank: undefined,
            isOwned: true,
            isWishlisted: false,
            cacheDate: new Date(),
            accessDate: new Date(),
          },
        ],
      });

      expect(getGameUserRating('alice', game)).toBe(8.5);
      expect(getGameUserRating('bob', game)).toBeUndefined();
      expect(getGameUserRating('carol', game)).toBeUndefined();
    });

    it('finds player count stats when present', () => {
      const stats = {
        playerCount: 2,
        bestVotes: 8,
        recommendedVotes: 2,
        notRecommendedVotes: 0,
        totalVotes: 10,
        bestPercent: 0.8,
        recommendedPercent: 0.2,
        notRecommendedPercent: 0,
        score: 9.5,
        rank: 1,
      };
      const game = createGame({ playerCountStats: [stats] });

      expect(getGamePlayerCountStats(2, game)).toEqual(stats);
      expect(getGamePlayerCountStats(5, game)).toBeUndefined();
    });

    it('builds BGG game URL and checks responsive breakpoints', () => {
      expect(getBggGameUrl(174430)).toBe('https://www.boardgamegeek.com/boardgame/174430');
      expect(getIsMobileView(599)).toBe(true);
      expect(getIsMobileView(600)).toBe(false);
      expect(getShowCondensedFooter(799)).toBe(true);
      expect(getShowCondensedFooter(800)).toBe(false);
    });
  });
});
