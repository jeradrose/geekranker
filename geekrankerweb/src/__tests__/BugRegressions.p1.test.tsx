import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import App from '../App';
import { getBggCollection } from '../BggApi';
import GameRanker from '../GameRanker';
import { getGames, getRankings } from '../GrApi';
import { Game } from '../models';
import { ApiState, QueryParams, SetApiState, getNumberQueryParam } from '../Utilities';
import {
  BGG_QUEUED_XML,
  buildCollectionXml,
  buildGeekListXml,
  buildThingXml,
  buildThreadXml,
  createFetchResponse,
} from './fixtures/bggXml';
import { setUrlSearch } from './testUtils';

const readBlobText = (blob: Blob): Promise<string> =>
  new Promise((resolve, reject) => {
    if (typeof blob.text === 'function') {
      blob.text().then(resolve, reject);
      return;
    }
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(reader.error);
    reader.readAsText(blob);
  });

const createGame = (overrides: Partial<Game> = {}): Game => ({
  gameId: 1,
  name: 'Test Game',
  imageUrl: 'https://cf.geekdo-images.com/1.jpg',
  playerCountStats: [],
  userStats: [],
  grIndex: 7.5,
  grIndexRank: 1,
  avgWeight: 2.5,
  avgWeightRank: 1,
  avgPlayerRating: 7.5,
  avgPlayerRatingRank: 1,
  avgUserRating: undefined,
  avgUserRatingRank: 0,
  geekRating: 7.0,
  geekRatingRank: 1,
  minPlayTime: 30,
  maxPlayTime: 60,
  isExpansion: false,
  threadSequence: 0,
  geekListSequence: 0,
  yearPublished: 2020,
  ...overrides,
});

afterEach(() => {
  vi.useRealTimers();
});

describe('P1 bug regressions (BUG-07..BUG-15)', () => {
  it('BUG-07: CSV export preserves sort order, empty user cells, single-cell avg rating, escaped quotes, and cleans up', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/collection?username=alice')) {
        return createFetchResponse(
          buildCollectionXml([
            { objectId: 1, own: true, rating: 9 },
            { objectId: 2, own: true, rating: 'N/A' },
          ]),
        );
      }
      if (url.includes('/collection?username=bob')) {
        return createFetchResponse(
          buildCollectionXml([
            { objectId: 1, own: true, rating: 8 },
            { objectId: 2, own: true, rating: 'N/A' },
          ]),
        );
      }
      if (url.includes('/thing?id=')) {
        return createFetchResponse(
          buildThingXml([
            { id: 1, name: 'A "Quoted" Game', average: 7.0 },
            { id: 2, name: 'Zebra Unrated', average: 9.0 },
          ]),
        );
      }
      throw new Error(`Unexpected URL: ${url}`);
    });

    let capturedBlob: Blob | undefined;
    const createObjectURL = vi.fn<(obj: Blob | MediaSource) => string>((obj) => {
      capturedBlob = obj as Blob;
      return 'blob:mock-csv';
    });
    const revokeObjectURL = vi.fn<(url: string) => void>();
    Object.defineProperty(URL, 'createObjectURL', {
      value: createObjectURL,
      writable: true,
      configurable: true,
    });
    Object.defineProperty(URL, 'revokeObjectURL', {
      value: revokeObjectURL,
      writable: true,
      configurable: true,
    });
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

    setUrlSearch('u=alice+bob&sir=0');
    render(<App />);

    await waitFor(() => {
      expect(screen.getByText('A "Quoted" Game')).toBeInTheDocument();
      expect(screen.getByText('Zebra Unrated')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText('Average Rating'));
    fireEvent.click(screen.getByRole('button', { name: /download csv/i }));

    expect(capturedBlob).toBeDefined();
    const csv = await readBlobText(capturedBlob!);
    const lines = csv.split('\n');
    expect(lines).toHaveLength(3);

    const [header, row1, row2] = lines;
    const headerCols = header.split(',');
    expect(row1.startsWith('"Zebra Unrated"')).toBe(true);
    expect(row2.startsWith('"A ""Quoted"" Game"')).toBe(true);
    expect(row1.split(',')).toHaveLength(headerCols.length);
    expect(row2.split(',')).toHaveLength(headerCols.length);
    expect(row2).toContain(',8.5,');
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:mock-csv');
    expect(document.querySelector('a[download="GeekRankerGames.csv"]')).toBeNull();
  });

  it('BUG-08 (exact multiple): does not render empty phantom Page 2 when games count is exact multiple of gamesPerPage', () => {
    const games = Array.from({ length: 25 }, (_, i) =>
      createGame({ gameId: i + 1, name: `Game ${i + 1}` }),
    );
    render(
      <GameRanker
        usernames={[]}
        gameIds={[]}
        setGameIds={vi.fn()}
        games={games}
        scoreIdealTime={false}
        setScoreIdealTime={vi.fn()}
        idealTime={60}
        scoreIdealWeight={false}
        setScoreIdealWeight={vi.fn()}
        idealWeight={3}
        scoreIdealYear={false}
        setScoreIdealYear={vi.fn()}
        scorePlayerCount={true}
        setScorePlayerCount={vi.fn()}
        playerCountArray={[2, 3]}
        scoreUserRating={false}
        setScoreUserRating={vi.fn()}
        scorePlayerRating={true}
        setScorePlayerRating={vi.fn()}
        scoreGeekRating={false}
        setScoreGeekRating={vi.fn()}
        sort="gr-index"
        setSort={vi.fn()}
        showGameId={false}
        showThreadSequence={false}
        showGeekListSequence={false}
        showGrIndex={true}
        showUserRating={false}
        showPlayerRating={true}
        showGeekRating={false}
        showPlayerCount={false}
        showWeight={true}
        showTime={true}
        showYear={false}
        showIndividualUserRatings={false}
        displayMode="horizontal"
        screenWidth={1280}
        gamesPerPage={25}
        setGamesPerPage={vi.fn()}
        page={1}
        setPage={vi.fn()}
      />,
    );

    expect(screen.getByText('1 - 25 (of 25)')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Go to page 2' })).not.toBeInTheDocument();
  });

  it('BUG-08 (clamp on shrink): clamps active page back into range when filters shrink the list', async () => {
    localStorage.setItem('gamesPerPage', '25');
    const baseGames = Array.from({ length: 25 }, (_, i) => ({
      id: i + 1,
      type: 'boardgame' as const,
      name: `Base ${i + 1}`,
    }));
    const expansions = Array.from({ length: 5 }, (_, i) => ({
      id: 100 + i,
      type: 'boardgameexpansion' as const,
      name: `Expansion ${i + 1}`,
    }));
    const allItems = [...baseGames, ...expansions];

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/collection?username=alice')) {
        return createFetchResponse(
          buildCollectionXml(allItems.map((g) => ({ objectId: g.id, own: true, rating: 7 }))),
        );
      }
      if (url.includes('/thing?id=')) {
        const match = url.match(/id=([^&]+)/);
        const ids = (match?.[1] ?? '').split(',').filter(Boolean).map(Number);
        return createFetchResponse(buildThingXml(allItems.filter((g) => ids.includes(g.id))));
      }
      throw new Error(`Unexpected URL: ${url}`);
    });

    setUrlSearch('tab=advanced&u=alice&exp=1');
    render(<App />);

    await waitFor(() => {
      expect(screen.getByText('1 - 25 (of 30)')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Go to page 2' }));
    expect(screen.getByText('26 - 30 (of 30)')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /open settings/i }));
    const drawer = screen.getByRole('presentation');
    fireEvent.click(within(drawer).getByLabelText('Expansions'));

    await waitFor(() => {
      expect(screen.getByText('1 - 25 (of 25)')).toBeInTheDocument();
    });
  });

  it('BUG-09: getGames does not fire an empty thing?id=&stats=1 batch on exact multiples of 20', async () => {
    const ids = Array.from({ length: 20 }, (_, i) => i + 1);
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      const match = url.match(/id=([^&]*)/);
      const requested = (match?.[1] ?? '').split(',').filter(Boolean).map(Number);
      return createFetchResponse(buildThingXml(requested.map((id) => ({ id, name: `Game ${id}` }))));
    });

    const games = await getGames(ids, {}, vi.fn());

    expect(games).toHaveLength(20);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(fetchSpy.mock.calls.some((call) => String(call[0]).includes('id=&stats=1'))).toBe(false);
  });

  it('BUG-10: preserves fractional Ideal Weight values (e.g. 2.5) from URL query params', () => {
    setUrlSearch('iw=2.5');
    expect(getNumberQueryParam(QueryParams.IdealWieght)).toBe(2.5);

    render(<App />);
    expect(window.location.search).toContain('iw=2.5');
  });

  it('BUG-11: preserves column visibility and scoring settings in URL query params on non-advanced tabs', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/collection?username=alice')) {
        return createFetchResponse(buildCollectionXml([{ objectId: 174430, own: true, rating: 8 }]));
      }
      if (url.includes('/thing?id=')) {
        return createFetchResponse(buildThingXml([{ id: 174430, name: 'Gloomhaven' }]));
      }
      throw new Error(`Unexpected URL: ${url}`);
    });

    setUrlSearch('u=alice');
    render(<App />);

    await waitFor(() => {
      expect(screen.getByRole('link', { name: /gloomhaven/i })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /open settings/i }));
    const drawer = screen.getByRole('presentation');
    const geekRatingSwitches = within(drawer).getAllByLabelText('Geek Rating');
    const userRatingSwitches = within(drawer).getAllByLabelText('User Rating');

    fireEvent.click(geekRatingSwitches[0]); // Columns -> Geek Rating ON
    fireEvent.click(userRatingSwitches[0]); // Columns -> User Rating OFF
    fireEvent.click(geekRatingSwitches[1]); // Scoring -> Geek Rating ON

    expect(window.location.search).toContain('sgr=1');
    expect(window.location.search).toContain('sur=0');
    expect(window.location.search).toContain('scgr=1');
  });

  it('BUG-12 (index 0 eviction): evicts oldest cached game even when it is at index 0', async () => {
    const oldDate = new Date(Date.now() - 72 * 60 * 60 * 1000).toISOString();
    localStorage.setItem('game-1', JSON.stringify(createGame({ gameId: 1, name: 'Old Game' })));
    localStorage.setItem(
      'game-expirations',
      JSON.stringify([{ gameId: 1, cacheDate: oldDate, accessDate: oldDate }]),
    );

    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      createFetchResponse(buildThingXml([{ id: 2, name: 'New Game' }])),
    );

    const originalSetItem = Storage.prototype.setItem;
    let threwOnce = false;
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, key, value) {
      if (key === 'game-2' && !threwOnce) {
        threwOnce = true;
        throw new DOMException('Quota exceeded', 'QuotaExceededError');
      }
      return originalSetItem.call(this, key, value);
    });

    const games = await getGames([2], {}, vi.fn());

    expect(games).toHaveLength(1);
    expect(localStorage.getItem('game-1')).toBeNull();
    const expirations = JSON.parse(localStorage.getItem('game-expirations') || '[]');
    expect(expirations.find((e: { gameId: number }) => e.gameId === 1)).toBeUndefined();
  });

  it('BUG-12 (persistent quota error): terminates gracefully without stack overflow when storage stays full', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      createFetchResponse(buildThingXml([{ id: 2, name: 'New Game' }])),
    );
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('Quota exceeded', 'QuotaExceededError');
    });

    const games = await getGames([2], {}, vi.fn());

    expect(games).toEqual([expect.objectContaining({ gameId: 2, name: 'New Game' })]);
  });

  it('BUG-13: handles sparse BGG XML without crashing', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/thread?id=3029809')) {
        return createFetchResponse(buildThreadXml('Empty Thread', []));
      }
      if (url.includes('/geeklist/292379')) {
        return createFetchResponse(buildGeekListXml(292379, 'Empty List', []));
      }
      if (url.includes('/thing?id=174430')) {
        return createFetchResponse(
          buildThingXml([
            {
              id: 174430,
              name: 'Sparse Game',
              omitPoll: true,
              omitStatistics: true,
              omitYearPublished: true,
            },
          ]),
        );
      }
      throw new Error(`Unexpected URL: ${url}`);
    });

    const result = await getRankings([], [174430], 3029809, 292379, {}, vi.fn(), false, false, false);

    expect(result.threadTitle).toBe('Empty Thread');
    expect(result.geekListTitle).toBe('Empty List');
    expect(result.games).toHaveLength(1);
    expect(result.games[0]).toMatchObject({
      gameId: 174430,
      name: 'Sparse Game',
      avgPlayerRating: 0,
      geekRating: 0,
      avgWeight: 0,
      yearPublished: 0,
      playerCountStats: [],
    });
    expect(typeof result.games[0].imageUrl).toBe('string');
  });

  it('BUG-14 (HTTP 401): reports an accurate error instead of "too many requests"', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      createFetchResponse('Unauthorized', 401, 'Unauthorized'),
    );

    setUrlSearch('tab=game&g=174430');
    render(<App />);

    await waitFor(() => {
      expect(fetchSpy).toHaveBeenCalled();
      expect(screen.getByRole('button', { name: /clear list/i })).toBeEnabled();
      expect(screen.getByText(/too many requests|unauthorized|failed|error/i)).toBeInTheDocument();
    });

    expect(screen.queryByText(/too many requests/i)).not.toBeInTheDocument();
    expect(screen.getByText(/unauthorized|failed|error/i)).toBeInTheDocument();
  });

  it('BUG-14 (202 retry cap): rejects and sets isTooManyRetries when queued retries are exhausted', async () => {
    vi.useFakeTimers();
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(createFetchResponse(BGG_QUEUED_XML, 202, 'Accepted'));

    let state: ApiState = {};
    const setApiState = vi.fn<SetApiState>((updater) => {
      state = typeof updater === 'function' ? updater(state) : updater;
    });

    const promise = getBggCollection('alice', {}, setApiState);
    const expectation = expect(promise).rejects.toThrow();
    await vi.advanceTimersByTimeAsync(200_000);
    await expectation;

    expect(state.isTooManyRetries).toBe(true);
    expect(fetchSpy.mock.calls.length).toBeLessThanOrEqual(10);
  });

  it('BUG-15: updating usernames does not overwrite BGG Game ID(s) input', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/collection?username=alice')) {
        return createFetchResponse(buildCollectionXml([{ objectId: 174430, own: true, rating: 9 }]));
      }
      if (url.includes('/thing?id=')) {
        return createFetchResponse(buildThingXml([{ id: 174430, name: 'Gloomhaven' }]));
      }
      throw new Error(`Unexpected URL: ${url}`);
    });

    setUrlSearch('tab=advanced&u=alice&g=174430');
    render(<App />);

    await waitFor(() => {
      expect(screen.getByRole('link', { name: /gloomhaven/i })).toBeInTheDocument();
    });

    expect(screen.getByLabelText('BGG Game(s)')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Gloomhaven' })).toBeInTheDocument();

    const usernamesInput = screen.getByLabelText('BGG Username(s)');
    fireEvent.change(usernamesInput, { target: { value: '' } });

    expect(screen.getByRole('button', { name: 'Gloomhaven' })).toBeInTheDocument();
  });
});
