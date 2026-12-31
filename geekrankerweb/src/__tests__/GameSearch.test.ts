import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearBggSearchCache, searchBggGames } from '../BggApi';
import {
  bggGameSearchProvider,
  getCachedGameMeta,
  parseNumericIdQuery,
  rankAndMergeSearchResults,
  searchLocalGameCache,
  shouldSkipRemoteSearchForNumericQuery,
  type GameSearchSuggestion,
} from '../domain/gameSearch';
import { createFetchResponse } from './fixtures/bggXml';
import { Game } from '../models';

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

describe('parseNumericIdQuery & shouldSkipRemoteSearchForNumericQuery', () => {
  it('parses single, multi, and prefixed numeric ID queries without matching titles containing digits', () => {
    expect(parseNumericIdQuery('174430')).toEqual([174430]);
    expect(parseNumericIdQuery('#174430, 224517 174430; 68448')).toEqual([174430, 224517, 68448]);
    expect(parseNumericIdQuery('7 Wonders')).toEqual([]);
    expect(parseNumericIdQuery('6 nimmt')).toEqual([]);
    expect(parseNumericIdQuery('   ')).toEqual([]);
  });

  it('skips remote search for multi-ID lists, short numbers, and 5+ digit IDs while allowing 3-4 digit game titles', () => {
    expect(shouldSkipRemoteSearchForNumericQuery('174430')).toBe(true);
    expect(shouldSkipRemoteSearchForNumericQuery('12345')).toBe(true);
    expect(shouldSkipRemoteSearchForNumericQuery('174430, 224517')).toBe(true);
    expect(shouldSkipRemoteSearchForNumericQuery('42')).toBe(true);
    expect(shouldSkipRemoteSearchForNumericQuery('1830')).toBe(false);
    expect(shouldSkipRemoteSearchForNumericQuery('1960')).toBe(false);
    expect(shouldSkipRemoteSearchForNumericQuery('7 Wonders')).toBe(false);
  });
});

describe('searchLocalGameCache & getCachedGameMeta', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('matches cached games with punctuation tolerance and exact IDs while ignoring corrupt entries', () => {
    localStorage.setItem(
      'game-224517',
      JSON.stringify(createGame({ gameId: 224517, name: 'Brass: Birmingham', yearPublished: 2018, avgPlayerRating: 8.6 })),
    );
    localStorage.setItem(
      'game-174430',
      JSON.stringify(createGame({ gameId: 174430, name: 'Gloomhaven', yearPublished: 2017, avgPlayerRating: 8.5 })),
    );
    localStorage.setItem('game-expirations', JSON.stringify([{ gameId: 224517 }]));
    localStorage.setItem('game-bad', '{not-json');

    expect(searchLocalGameCache('brass b')).toEqual([
      {
        gameId: 224517,
        name: 'Brass: Birmingham',
        yearPublished: 2018,
        isExpansion: false,
        avgPlayerRating: 8.6,
        source: 'cache',
      },
    ]);

    expect(searchLocalGameCache('174430').map(g => g.name)).toEqual(['Gloomhaven']);
    expect(getCachedGameMeta(224517)).toEqual({
      name: 'Brass: Birmingham',
      yearPublished: 2018,
      avgPlayerRating: 8.6,
    });
    expect(getCachedGameMeta(999999)).toBeNull();
  });
});

describe('rankAndMergeSearchResults', () => {
  it('ranks exact > starts-with > token match > fallback and prefers Brass: Birmingham over The Brass Age for "brass b"', () => {
    const remote: GameSearchSuggestion[] = [
      { gameId: 351766, name: 'The Brass Age', yearPublished: 2021, isExpansion: false, source: 'bgg' },
      { gameId: 224517, name: 'Brass: Birmingham', yearPublished: 2018, isExpansion: false, source: 'bgg' },
      { gameId: 28720, name: 'Brass: Lancashire', yearPublished: 2007, isExpansion: false, source: 'bgg' },
      { gameId: 999, name: 'Brass: Birmingham - Iron Clays Promo', yearPublished: 2019, isExpansion: false, source: 'bgg' },
    ];

    const ranked = rankAndMergeSearchResults('brass b', [], remote);
    expect(ranked[0].name).toBe('Brass: Birmingham');
    expect(ranked[1].name).toBe('Brass: Birmingham - Iron Clays Promo');
  });

  it('merges cached rating metadata into remote results, respects bggRank, prefers base game over expansion, and filters excludeIds & limit', () => {
    const local: GameSearchSuggestion[] = [
      { gameId: 224517, name: 'Brass: Birmingham', yearPublished: 2018, avgPlayerRating: 8.6, isExpansion: false, source: 'cache' },
    ];
    const remote: GameSearchSuggestion[] = [
      { gameId: 224517, name: 'Brass: Birmingham', yearPublished: 2018, isExpansion: false, source: 'bgg' },
      { gameId: 28720, name: 'Brass: Lancashire', yearPublished: 2007, isExpansion: false, source: 'bgg', bggRank: 20 },
      { gameId: 111, name: 'Brass Expansion', yearPublished: 2024, isExpansion: true, source: 'bgg' },
      { gameId: 222, name: 'Brass Deluxe', yearPublished: 2015, isExpansion: false, source: 'bgg' },
      { gameId: 333, name: 'Excluded Brass', yearPublished: 2020, isExpansion: false, source: 'bgg' },
    ];

    const merged = rankAndMergeSearchResults('brass', local, remote, { excludeIds: [333], limit: 3 });
    expect(merged).toHaveLength(3);
    expect(merged.map(m => m.gameId)).toEqual([28720, 224517, 222]);
    const birmingham = merged.find(m => m.gameId === 224517);
    expect(birmingham?.avgPlayerRating).toBe(8.6);
    expect(birmingham?.source).toBe('cache');
  });
});

describe('searchBggGames', () => {
  beforeEach(() => {
    clearBggSearchCache();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it('parses /xmlapi2/search XML including primary/alternate names and missing yearpublished, and caches repeat queries', async () => {
    const xml = `<?xml version="1.0" encoding="utf-8"?>
      <items total="3">
        <item type="boardgame" id="224517">
          <name type="alternate" value="Brass"/>
          <name type="primary" value="Brass: Birmingham"/>
          <yearpublished value="2018"/>
        </item>
        <item type="boardgame" id="224517">
          <name type="primary" value="Duplicate Brass"/>
        </item>
        <item type="boardgameexpansion" id="300001">
          <name type="primary" value="Brass Promo"/>
        </item>
      </items>`;

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(createFetchResponse(xml));

    const first = await searchBggGames('Brass');
    expect(first.items).toEqual([
      { gameId: 224517, name: 'Brass: Birmingham', yearPublished: 2018, isExpansion: false },
      { gameId: 300001, name: 'Brass Promo', yearPublished: undefined, isExpansion: true },
    ]);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(String(fetchSpy.mock.calls[0][0])).toBe('https://boardgamegeek.com/xmlapi2/search?query=Brass&type=boardgame');

    const second = await searchBggGames('  brass  ');
    expect(second.items).toHaveLength(2);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it('routes /xmlapi2/search through configured proxy URL', async () => {
    vi.stubEnv('REACT_APP_BGG_PROXY_URL', 'https://proxy.example.com/');
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(createFetchResponse('<items total="0"></items>'));

    await searchBggGames('Brass: Birmingham');
    expect(String(fetchSpy.mock.calls[0][0])).toBe(
      `https://proxy.example.com/?url=${encodeURIComponent('https://boardgamegeek.com/xmlapi2/search?query=Brass%3A%20Birmingham&type=boardgame')}`,
    );
  });

  it('returns rateLimited: true on HTTP 429 and rethrows AbortError', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(createFetchResponse('Too many requests', 429, 'Too Many Requests'));
    const limited = await searchBggGames('gloomhaven');
    expect(limited).toEqual({ items: [], rateLimited: true });

    const controller = new AbortController();
    controller.abort();
    await expect(searchBggGames('catan', controller.signal)).rejects.toThrow();
  });

  it('returns error on HTTP 500 or 202 without crashing', async () => {
    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(createFetchResponse('Server error', 500, 'Internal Server Error'))
      .mockResolvedValueOnce(createFetchResponse('Please try again later for access.', 202, 'Accepted'));

    expect((await searchBggGames('terraforming')).error).toContain('500');
    expect((await searchBggGames('wingspan')).error).toContain('busy');
  });

  it('falls back to longest token when multi-word BGG search returns 0 items (e.g., missing apostrophe)', async () => {
    const emptyXml = '<?xml version="1.0" encoding="utf-8"?><items total="0"></items>';
    const wonderfulXml = `<?xml version="1.0" encoding="utf-8"?>
      <items total="2">
        <item type="boardgame" id="28143">
          <name type="primary" value="It&apos;s a Wonderful World"/>
          <yearpublished value="2019"/>
        </item>
        <item type="boardgame" id="99999">
          <name type="primary" value="A Wonderful Life"/>
          <yearpublished value="2010"/>
        </item>
      </items>`;

    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(createFetchResponse(emptyXml))
      .mockResolvedValueOnce(createFetchResponse(wonderfulXml));

    const result = await bggGameSearchProvider.search('its a wonderful');
    expect(fetchSpy).toHaveBeenCalledTimes(2);
    expect(String(fetchSpy.mock.calls[0][0])).toContain('query=its%20a%20wonderful');
    expect(String(fetchSpy.mock.calls[1][0])).toContain('query=wonderful');
    expect(result.items).toEqual([
      { gameId: 28143, name: "It's a Wonderful World", yearPublished: 2019, isExpansion: false, source: 'bgg' },
    ]);
  });
});
