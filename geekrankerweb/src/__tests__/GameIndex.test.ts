import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  getStaticGameIndexGeneratedAt,
  getStaticIndexGameMeta,
  getTopRankedGameIds,
  getTopRankedSuggestions,
  isStaticGameIndexLoaded,
  loadStaticGameIndex,
  resetStaticGameIndexForTests,
  searchStaticGameIndex,
  setStaticGameIndexForTests,
  type StaticGameTuple,
} from '../domain/gameIndex';
import { createFetchResponse } from './fixtures/bggXml';

const SAMPLE_GAMES: StaticGameTuple[] = [
  [224517, 'Brass: Birmingham', 2018, 1, 8.56],
  [161936, 'Pandemic Legacy: Season 1', 2015, 2, 8.52],
  [174430, 'Gloomhaven', 2017, 3, 8.55],
  [167791, 'Terraforming Mars', 2016, 7, 8.35],
  [28720, 'Brass: Lancashire', 2007, 20, 8.15],
  [13, 'CATAN', 1995, 500, 7.1],
  [199999, 'Café Brass', 2021, 900, 7.4],
  [200001, 'The Brass Age', 2022, 1200, 6.9],
  [200002, 'Brass Monkey', 2020, 1500, 6.5],
  [200003, 'Brass Rails', 2019, 1800, 6.4],
];

describe('gameIndex', () => {
  beforeEach(() => {
    resetStaticGameIndexForTests();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('loads and caches bgg-game-index.json once on success', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      createFetchResponse(
        JSON.stringify({
          v: 1,
          generatedAt: '2026-12-31',
          source: 'test.csv',
          games: SAMPLE_GAMES,
        }),
      ),
    );

    expect(isStaticGameIndexLoaded()).toBe(false);
    expect(await loadStaticGameIndex()).toBe(true);
    expect(await loadStaticGameIndex()).toBe(true);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(String(fetchSpy.mock.calls[0][0])).toContain('bgg-game-index.json');
    expect(isStaticGameIndexLoaded()).toBe(true);
    expect(getStaticGameIndexGeneratedAt()).toBe('2026-12-31');
    expect(getTopRankedGameIds(3)).toEqual([224517, 161936, 174430]);
    expect(getTopRankedSuggestions(2).map((g) => g.gameId)).toEqual([224517, 161936]);
    expect(getTopRankedSuggestions(2, [224517]).map((g) => g.gameId)).toEqual([161936, 174430]);
    expect(getTopRankedSuggestions(2)[0]).toEqual({
      gameId: 224517,
      name: 'Brass: Birmingham',
      yearPublished: 2018,
      isExpansion: false,
      avgPlayerRating: 8.56,
      bggRank: 1,
      source: 'index',
    });
    expect(getStaticIndexGameMeta(224517)).toEqual({
      name: 'Brass: Birmingham',
      yearPublished: 2018,
      avgPlayerRating: 8.56,
      bggRank: 1,
    });
    expect(getStaticIndexGameMeta(999999)).toBeNull();
  });

  it('fails silently without logging console warnings or errors on 404, network error, or malformed JSON', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(createFetchResponse('Not Found', 404, 'Not Found'));

    expect(await loadStaticGameIndex()).toBe(false);
    // Does not spam retry unless forceRetry is true
    expect(await loadStaticGameIndex()).toBe(false);
    expect(fetchSpy).toHaveBeenCalledTimes(1);

    fetchSpy.mockRejectedValueOnce(new Error('Network offline'));
    expect(await loadStaticGameIndex(true)).toBe(false);

    fetchSpy.mockResolvedValueOnce(createFetchResponse('{not-valid-json'));
    expect(await loadStaticGameIndex(true)).toBe(false);

    fetchSpy.mockResolvedValueOnce(createFetchResponse(JSON.stringify({ v: 1, games: [] })));
    expect(await loadStaticGameIndex(true)).toBe(false);

    expect(isStaticGameIndexLoaded()).toBe(false);
    expect(warnSpy).not.toHaveBeenCalled();
    expect(errorSpy).not.toHaveBeenCalled();
  });

  it('searches with exact/prefix/substring/diacritic/punctuation/multi-token tiers and rank order', () => {
    setStaticGameIndexForTests(SAMPLE_GAMES);

    // Exact title tier
    expect(searchStaticGameIndex('catan').map((g) => g.gameId)).toEqual([13]);

    // Prefix & rank ordering before substring matches
    const brass = searchStaticGameIndex('brass');
    expect(brass.map((g) => g.name)).toEqual([
      'Brass: Birmingham',
      'Brass: Lancashire',
      'Brass Monkey',
      'Brass Rails',
      'Café Brass',
      'The Brass Age',
    ]);
    expect(brass[0]).toEqual({
      gameId: 224517,
      name: 'Brass: Birmingham',
      yearPublished: 2018,
      isExpansion: false,
      avgPlayerRating: 8.56,
      bggRank: 1,
      source: 'index',
    });

    // Punctuation-tolerant & multi-token
    expect(searchStaticGameIndex('brass b')[0].name).toBe('Brass: Birmingham');
    expect(searchStaticGameIndex('brass bi').map((g) => g.name)).toEqual(['Brass: Birmingham']);
    expect(searchStaticGameIndex('pandemic 1').map((g) => g.name)).toEqual([
      'Pandemic Legacy: Season 1',
    ]);

    // Diacritic-insensitive
    expect(searchStaticGameIndex('cafe brass').map((g) => g.gameId)).toEqual([199999]);

    // Exact numeric ID
    expect(searchStaticGameIndex('174430').map((g) => g.name)).toEqual(['Gloomhaven']);

    // Respects limit
    expect(searchStaticGameIndex('brass', 2)).toHaveLength(2);
  });
});
