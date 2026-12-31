import { describe, expect, it } from 'vitest';
import { Game } from '../models';
import { FilterOptions, getDynamicMetadataFacets, getFilteredGames, getMetadataFacetCounts, matchesGameSearch } from '../domain/filtering';
import { getSortedGames } from '../domain/sorting';
import { getCsvFromGames } from '../domain/csv';
import { formatRangeFilterLabel, getDefaultSortDirection, getEffectiveMinAge, parseOptionalNumber, parseStringList, sanitizeDecimalInput, sanitizeIntegerInput, serializeStringList } from '../Utilities';

const createGame = (overrides: Partial<Game> = {}): Game => {
  const gameId = overrides.gameId ?? 1;
  return {
    gameId,
    name: overrides.name ?? `Game ${gameId}`,
    imageUrl: '',
    playerCountStats: [],
    userStats: overrides.userStats ?? [
      {
        username: 'alice',
        gameId,
        rating: 8,
        rank: 1,
        isOwned: true,
        isWishlisted: false,
        cacheDate: new Date(),
        accessDate: new Date(),
      },
    ],
    grIndex: 7.5,
    grIndexRank: 1,
    avgWeight: 2.5,
    avgWeightRank: 1,
    avgPlayerRating: 7.5,
    avgPlayerRatingRank: 1,
    avgUserRating: 8,
    avgUserRatingRank: 1,
    geekRating: 7.0,
    geekRatingRank: 1,
    minPlayTime: 30,
    maxPlayTime: 60,
    isExpansion: false,
    threadSequence: 0,
    geekListSequence: 0,
    yearPublished: 2020,
    ...overrides,
  };
};

const baseFilterOptions = (overrides: Partial<FilterOptions> = {}): FilterOptions => ({
  tab: 'user',
  includeOwned: true,
  includeWishlisted: false,
  includeRated: false,
  includeBase: true,
  includeExpansion: false,
  gameIdFilter: 'all',
  gameIds: [],
  activeUsernames: ['alice'],
  ...overrides,
});

describe('FEAT-09: range filter helpers', () => {
  it('parses optional numbers with blank, non-finite, and min/max handling', () => {
    expect(parseOptionalNumber(null)).toBeUndefined();
    expect(parseOptionalNumber(undefined)).toBeUndefined();
    expect(parseOptionalNumber('')).toBeUndefined();
    expect(parseOptionalNumber('   ')).toBeUndefined();
    expect(parseOptionalNumber('abc')).toBeUndefined();
    expect(parseOptionalNumber('Infinity')).toBeUndefined();
    expect(parseOptionalNumber('2.5')).toBe(2.5);
    expect(parseOptionalNumber(' 2020 ')).toBe(2020);
    expect(parseOptionalNumber('-1', { min: 0 })).toBeUndefined();
    expect(parseOptionalNumber('0', { min: 0 })).toBe(0);
    expect(parseOptionalNumber('6', { min: 1, max: 5 })).toBeUndefined();
    expect(parseOptionalNumber('5', { min: 1, max: 5 })).toBe(5);
  });

  it('formats range filter labels for min/max, min-only, max-only, and empty', () => {
    expect(formatRangeFilterLabel('Weight', 2, 3.5)).toBe('Weight 2–3.5');
    expect(formatRangeFilterLabel('Time', 30, undefined, 'm')).toBe('Time 30m+');
    expect(formatRangeFilterLabel('Time', undefined, 60, 'm')).toBe('Time ≤60m');
    expect(formatRangeFilterLabel('Year', 2018, 2024)).toBe('Year 2018–2024');
    expect(formatRangeFilterLabel('Year', undefined, undefined)).toBeNull();
  });

  it('sanitizes decimal and integer range filter inputs', () => {
    expect(sanitizeDecimalInput('2.5')).toBe('2.5');
    expect(sanitizeDecimalInput('2.')).toBe('2.');
    expect(sanitizeDecimalInput('2.5abc')).toBe('2.5');
    expect(sanitizeDecimalInput('-2.5.3')).toBe('2.53');
    expect(sanitizeDecimalInput('abc$%^')).toBe('');

    expect(sanitizeIntegerInput('2020')).toBe('2020');
    expect(sanitizeIntegerInput('60.5min')).toBe('605');
    expect(sanitizeIntegerInput('-120 30')).toBe('12030');
    expect(sanitizeIntegerInput('xyz')).toBe('');
  });
});

describe('FEAT-09: getFilteredGames range filtering', () => {
  const games = [
    createGame({ gameId: 1, name: 'Light Fast Old', avgWeight: 1.5, minPlayTime: 20, maxPlayTime: 30, yearPublished: 2010 }),
    createGame({ gameId: 2, name: 'Medium Mid Recent', avgWeight: 2.5, minPlayTime: 45, maxPlayTime: 60, yearPublished: 2020 }),
    createGame({ gameId: 3, name: 'Heavy Long New', avgWeight: 4.0, minPlayTime: 120, maxPlayTime: 180, yearPublished: 2024 }),
    createGame({ gameId: 4, name: 'Unknown Stats', avgWeight: 0, minPlayTime: 0, maxPlayTime: 0, yearPublished: 0 }),
    createGame({ gameId: 5, name: 'MinTime Only', avgWeight: 3.0, minPlayTime: 30, maxPlayTime: 0, yearPublished: 2018 }),
  ];

  it('keeps unknown zero values when no range filters are active', () => {
    const result = getFilteredGames(games, baseFilterOptions());
    expect(result.map(g => g.gameId)).toEqual([1, 2, 3, 4, 5]);
  });

  it('filters inclusively by weight min/max and excludes unweighted games when active', () => {
    expect(
      getFilteredGames(games, baseFilterOptions({ minWeight: 2.5, maxWeight: 4.0 })).map(g => g.gameId)
    ).toEqual([2, 3, 5]);

    expect(
      getFilteredGames(games, baseFilterOptions({ minWeight: 3.0 })).map(g => g.gameId)
    ).toEqual([3, 5]);

    expect(
      getFilteredGames(games, baseFilterOptions({ maxWeight: 2.5 })).map(g => g.gameId)
    ).toEqual([1, 2]);
  });

  it('filters inclusively by playtime using maxPlayTime or fallback minPlayTime, excluding 0', () => {
    expect(
      getFilteredGames(games, baseFilterOptions({ minTime: 30, maxTime: 60 })).map(g => g.gameId)
    ).toEqual([1, 2, 5]);

    expect(
      getFilteredGames(games, baseFilterOptions({ maxTime: 30 })).map(g => g.gameId)
    ).toEqual([1, 5]);

    expect(
      getFilteredGames(games, baseFilterOptions({ minTime: 180 })).map(g => g.gameId)
    ).toEqual([3]);
  });

  it('filters inclusively by year published and excludes year 0 when active', () => {
    expect(
      getFilteredGames(games, baseFilterOptions({ minYear: 2018, maxYear: 2024 })).map(g => g.gameId)
    ).toEqual([2, 3, 5]);

    expect(
      getFilteredGames(games, baseFilterOptions({ minYear: 2020 })).map(g => g.gameId)
    ).toEqual([2, 3]);

    expect(
      getFilteredGames(games, baseFilterOptions({ maxYear: 2018 })).map(g => g.gameId)
    ).toEqual([1, 5]);
  });

  it('returns no games when min exceeds max', () => {
    expect(
      getFilteredGames(games, baseFilterOptions({ minWeight: 4, maxWeight: 2 }))
    ).toEqual([]);
    expect(
      getFilteredGames(games, baseFilterOptions({ minTime: 120, maxTime: 60 }))
    ).toEqual([]);
    expect(
      getFilteredGames(games, baseFilterOptions({ minYear: 2024, maxYear: 2015 }))
    ).toEqual([]);
  });

  it('applies range filters in listMatchMode "all" and on geeklist tab', () => {
    const geekListGames = [
      createGame({ gameId: 10, name: 'GL Match', geekListSequence: 1, avgWeight: 2.5, maxPlayTime: 60, yearPublished: 2020 }),
      createGame({ gameId: 11, name: 'GL Too Heavy', geekListSequence: 2, avgWeight: 4.5, maxPlayTime: 180, yearPublished: 2023 }),
    ];

    expect(
      getFilteredGames(geekListGames, baseFilterOptions({
        tab: 'user',
        listMatchMode: 'all',
        maxWeight: 3.0,
      })).map(g => g.gameId)
    ).toEqual([10]);

    expect(
      getFilteredGames(geekListGames, baseFilterOptions({
        tab: 'geeklist',
        hasGeekList: true,
        minYear: 2022,
      })).map(g => g.gameId)
    ).toEqual([11]);
  });
});

describe('UX-04: matchesGameSearch tolerant matching', () => {
  it('matches across punctuation, accents, apostrophes, token gaps, and non-Latin titles', () => {
    expect(matchesGameSearch('Brass: Birmingham', 'brass b')).toBe(true);
    expect(matchesGameSearch('Orléans', 'orleans')).toBe(true);
    expect(matchesGameSearch("Tzolk'in: The Mayan Calendar", 'tzolkin')).toBe(true);
    expect(matchesGameSearch('Clank! Legacy: Acquisitions Incorporated', 'clank legacy')).toBe(true);
    expect(matchesGameSearch('Ticket to Ride: Europe', 'ticket europe')).toBe(true);
    expect(matchesGameSearch('스플렌더: 포켓몬', '스플렌더 포켓몬')).toBe(true);
    expect(matchesGameSearch('Brass: Birmingham', ':')).toBe(true);
    expect(matchesGameSearch('Brass: Birmingham', 'zzzzz')).toBe(false);
    expect(matchesGameSearch('Brass: Birmingham', '   ')).toBe(true);
  });
});

describe('Status Matching (ANY / ALL)', () => {
  const mkUserStat = (username: string, gameId: number, overrides: Partial<Game['userStats'][number]> = {}) => ({
    username,
    gameId,
    rating: undefined,
    rank: undefined,
    isOwned: false,
    isWishlisted: false,
    isWantToPlay: false,
    cacheDate: new Date(),
    accessDate: new Date(),
    ...overrides,
  });

  it('supports single-user AND for Owned + Want to Play and Owned + Rated', () => {
    const games = [
      createGame({ gameId: 1, userStats: [mkUserStat('alice', 1, { isOwned: true, isWantToPlay: false, rating: 8 })] }),
      createGame({ gameId: 2, userStats: [mkUserStat('alice', 2, { isOwned: true, isWantToPlay: true })] }),
      createGame({ gameId: 3, userStats: [mkUserStat('alice', 3, { isOwned: false, isWantToPlay: true, rating: 9 })] }),
    ];

    expect(
      getFilteredGames(games, baseFilterOptions({
        includeOwned: true,
        includeWantToPlay: true,
        statusMatchMode: 'all',
      })).map(g => g.gameId),
    ).toEqual([2]);

    expect(
      getFilteredGames(games, baseFilterOptions({
        includeOwned: true,
        includeRated: true,
        statusMatchMode: 'all',
      })).map(g => g.gameId),
    ).toEqual([1]);
  });

  it('uses group-level AND across multiple users in listMatchMode "any" and per-user AND in listMatchMode "all"', () => {
    const games = [
      // Alice owns AND Bob wants to play -> matches group AND, fails per-user AND
      createGame({
        gameId: 1,
        userStats: [
          mkUserStat('alice', 1, { isOwned: true }),
          mkUserStat('bob', 1, { isWantToPlay: true }),
        ],
      }),
      // Both own only -> excluded by AND
      createGame({
        gameId: 2,
        userStats: [
          mkUserStat('alice', 2, { isOwned: true }),
          mkUserStat('bob', 2, { isOwned: true }),
        ],
      }),
      // Bob wants to play only -> excluded by AND
      createGame({
        gameId: 3,
        userStats: [
          mkUserStat('bob', 3, { isWantToPlay: true }),
        ],
      }),
      // Both own AND want to play -> matches both group AND and per-user AND
      createGame({
        gameId: 4,
        userStats: [
          mkUserStat('alice', 4, { isOwned: true, isWantToPlay: true }),
          mkUserStat('bob', 4, { isOwned: true, isWantToPlay: true }),
        ],
      }),
    ];

    expect(
      getFilteredGames(games, baseFilterOptions({
        activeUsernames: ['alice', 'bob'],
        includeOwned: true,
        includeWantToPlay: true,
        statusMatchMode: 'all',
        listMatchMode: 'any',
      })).map(g => g.gameId),
    ).toEqual([1, 4]);

    expect(
      getFilteredGames(games, baseFilterOptions({
        activeUsernames: ['alice', 'bob'],
        includeOwned: true,
        includeWantToPlay: true,
        statusMatchMode: 'all',
        listMatchMode: 'all',
      })).map(g => g.gameId),
    ).toEqual([4]);
  });
});

describe('FEAT-08: metadata helpers, filtering, sorting, and CSV export', () => {
  const metaGames = [
    createGame({
      gameId: 1,
      name: 'Brass: Birmingham',
      bggRank: 1,
      minAge: 14,
      communityMinAge: 12,
      categories: ['Economic', 'Industry / Manufacturing'],
      mechanics: ['Hand Management', 'Network and Route Building'],
      designers: ['Martin Wallace', 'Gavan Brown'],
      publishers: ['Roxley'],
    }),
    createGame({
      gameId: 2,
      name: 'Cascadia',
      bggRank: 50,
      minAge: 10,
      categories: ['Animals', 'Abstract Strategy'],
      mechanics: ['Tile Placement', 'Pattern Building'],
      designers: ['Randy Flynn'],
      publishers: ['Flatout Games'],
    }),
    createGame({
      gameId: 3,
      name: 'Hand Engine',
      bggRank: 200,
      communityMinAge: 14,
      categories: ['Economic'],
      mechanics: ['Hand Management', 'Tile Placement'],
      designers: ['Martin Wallace'],
      publishers: ['Roxley'],
    }),
    createGame({
      gameId: 4,
      name: 'Unranked Mystery',
    }),
  ];

  it('round-trips pipe-delimited string lists preserving commas and spaces', () => {
    const serialized = serializeStringList(['Hand Management', 'Action, Dexterity', 'Hand Management', '  ']);
    expect(serialized).toBe('Action, Dexterity|Hand Management');
    expect(parseStringList(serialized)).toEqual(['Action, Dexterity', 'Hand Management']);
    expect(parseStringList('')).toEqual([]);
  });

  it('prefers communityMinAge over published minAge and filters inclusively by maxAge', () => {
    expect(getEffectiveMinAge(metaGames[0])).toBe(12);
    expect(getEffectiveMinAge(metaGames[1])).toBe(10);
    expect(getEffectiveMinAge(metaGames[2])).toBe(14);
    expect(getEffectiveMinAge(metaGames[3])).toBe(0);

    expect(
      getFilteredGames(metaGames, baseFilterOptions({ maxAge: 12 })).map(g => g.gameId),
    ).toEqual([1, 2]);
  });

  it('filters metadata with ANY (default) and ALL match modes', () => {
    expect(
      getFilteredGames(metaGames, baseFilterOptions({
        selectedMechanics: ['Hand Management', 'Tile Placement'],
      })).map(g => g.gameId),
    ).toEqual([1, 2, 3]);

    expect(
      getFilteredGames(metaGames, baseFilterOptions({
        selectedMechanics: ['Hand Management', 'Tile Placement'],
        mechanicMatchMode: 'all',
      })).map(g => g.gameId),
    ).toEqual([3]);

    expect(
      getFilteredGames(metaGames, baseFilterOptions({
        selectedCategories: ['Economic'],
        selectedDesigners: ['Martin Wallace'],
        selectedPublishers: ['Roxley'],
      })).map(g => g.gameId),
    ).toEqual([1, 3]);
  });

  it('computes facet counts sorted by count desc then alphabetical', () => {
    expect(getMetadataFacetCounts(metaGames, 'mechanics')).toEqual([
      { value: 'Hand Management', count: 2 },
      { value: 'Tile Placement', count: 2 },
      { value: 'Network and Route Building', count: 1 },
      { value: 'Pattern Building', count: 1 },
    ]);
  });

  it('computes dynamic facet counts disjunctively in ANY mode and conjunctively in ALL mode', () => {
    // Reflects other active filters (maxAge=12 leaves Brass + Cascadia)
    expect(getDynamicMetadataFacets(metaGames, baseFilterOptions({ maxAge: 12 }), 'mechanics')).toEqual([
      { value: 'Hand Management', count: 1 },
      { value: 'Network and Route Building', count: 1 },
      { value: 'Pattern Building', count: 1 },
      { value: 'Tile Placement', count: 1 },
    ]);

    // In ANY (OR) mode, keeps disjunctive counts within the same facet (ignoring selectedMechanics)
    expect(
      getDynamicMetadataFacets(
        metaGames,
        baseFilterOptions({
          selectedMechanics: ['Hand Management'],
          mechanicMatchMode: 'any',
        }),
        'mechanics',
      ),
    ).toEqual([
      { value: 'Hand Management', count: 2 },
      { value: 'Tile Placement', count: 2 },
      { value: 'Network and Route Building', count: 1 },
      { value: 'Pattern Building', count: 1 },
    ]);

    // In ALL (AND) mode, narrows counts within the same facet to co-occurring games
    expect(
      getDynamicMetadataFacets(
        metaGames,
        baseFilterOptions({
          selectedMechanics: ['Hand Management'],
          mechanicMatchMode: 'all',
        }),
        'mechanics',
      ),
    ).toEqual([
      { value: 'Hand Management', count: 2 },
      { value: 'Network and Route Building', count: 1 },
      { value: 'Tile Placement', count: 1 },
    ]);

    // Cross-facet filtering reflects selectedCategories
    expect(
      getDynamicMetadataFacets(
        metaGames,
        baseFilterOptions({ selectedCategories: ['Economic'] }),
        'designers',
      ),
    ).toEqual([
      { value: 'Martin Wallace', count: 2 },
      { value: 'Gavan Brown', count: 1 },
    ]);
  });

  it('sorts bgg-rank and age ascending by default with missing values always last', () => {
    expect(getDefaultSortDirection('bgg-rank')).toBe('asc');
    expect(getDefaultSortDirection('age')).toBe('asc');

    expect(getSortedGames(metaGames, 'bgg-rank', ['alice'], 'asc').map(g => g.gameId)).toEqual([1, 2, 3, 4]);
    expect(getSortedGames(metaGames, 'bgg-rank', ['alice'], 'desc').map(g => g.gameId)).toEqual([3, 2, 1, 4]);

    expect(getSortedGames(metaGames, 'age', ['alice'], 'asc').map(g => g.gameId)).toEqual([2, 1, 3, 4]);
    expect(getSortedGames(metaGames, 'age', ['alice'], 'desc').map(g => g.gameId)).toEqual([3, 1, 2, 4]);
  });

  it('exports BGG Rank, Age, and semicolon-delimited metadata in CSV when enabled', () => {
    const csv = getCsvFromGames({
      games: [metaGames[0], metaGames[3]],
      activeUsernames: ['alice'],
      showGameId: false,
      showThreadSequence: false,
      showGeekListSequence: false,
      showGrIndex: false,
      showUserRating: false,
      showIndividualUserRatings: false,
      showPlayerRating: false,
      showGeekRating: false,
      showBggRank: true,
      showAge: true,
      showPlayerCount: false,
      playerCounts: [],
      showWeight: false,
      showTime: false,
      showYear: false,
      includeMetadata: true,
    });

    const lines = csv.split('\n');
    expect(lines[0]).toBe('Game,BGG Link,BGG Rank,Age,Categories,Mechanics,Designers,Publishers');
    expect(lines[1]).toBe(
      '"Brass: Birmingham",https://www.boardgamegeek.com/boardgame/1,1,12,"Economic; Industry / Manufacturing","Hand Management; Network and Route Building","Martin Wallace; Gavan Brown","Roxley"',
    );
    expect(lines[2]).toBe(
      '"Unranked Mystery",https://www.boardgamegeek.com/boardgame/4,,,"","","",""',
    );
  });
});
