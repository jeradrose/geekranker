import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import App from '../App';
import GameRanker from '../GameRanker';
import { getFilteredGames } from '../domain/filtering';
import { getGrIndex, ScoringOptions } from '../domain/scoring';
import { getSortedGames } from '../domain/sorting';
import {
  buildCollectionXml,
  buildGeekListXml,
  buildThingXml,
  buildThreadXml,
  createFetchResponse,
} from './fixtures/bggXml';
import { Game } from '../models';
import { mockClipboard, setUrlSearch } from './testUtils';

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

const baseScoring: ScoringOptions = {
  activeUsernames: [],
  scoreUserRating: false,
  scorePlayerRating: false,
  scoreGeekRating: false,
  scoreIdealYear: false,
  idealYear: 2024,
  scorePlayerCount: false,
  playerCountRange: [2, 4],
  scoreIdealWeight: false,
  idealWeight: 3,
  scoreIdealTime: false,
  idealTime: 60,
};

describe('P2 bug regressions (BUG-17..BUG-20, BUG-22..BUG-23)', () => {
  it('BUG-17: opens game links in _blank with rel="noopener noreferrer"', () => {
    const game = createGame({ gameId: 174430, name: 'Gloomhaven' });
    const { rerender } = render(
      <GameRanker
        usernames={[]}
        gameIds={[]}
        setGameIds={vi.fn()}
        games={[game]}
        scoreIdealTime={false}
        setScoreIdealTime={vi.fn()}
        idealTime={60}
        scoreIdealWeight={false}
        setScoreIdealWeight={vi.fn()}
        idealWeight={3}
        scoreIdealYear={false}
        setScoreIdealYear={vi.fn()}
        scorePlayerCount={false}
        setScorePlayerCount={vi.fn()}
        playerCountArray={[2, 3, 4]}
        scoreUserRating={false}
        setScoreUserRating={vi.fn()}
        scorePlayerRating={false}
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
        showWeight={false}
        showTime={false}
        showYear={false}
        showIndividualUserRatings={false}
        displayMode="horizontal"
        screenWidth={1280}
        gamesPerPage={100}
        setGamesPerPage={vi.fn()}
        page={1}
        setPage={vi.fn()}
      />,
    );

    const hLink = screen.getByRole('link', { name: /gloomhaven/i });
    expect(hLink).toHaveAttribute('target', '_blank');
    expect(hLink).toHaveAttribute('rel', 'noopener noreferrer');

    rerender(
      <GameRanker
        usernames={[]}
        gameIds={[]}
        setGameIds={vi.fn()}
        games={[game]}
        scoreIdealTime={false}
        setScoreIdealTime={vi.fn()}
        idealTime={60}
        scoreIdealWeight={false}
        setScoreIdealWeight={vi.fn()}
        idealWeight={3}
        scoreIdealYear={false}
        setScoreIdealYear={vi.fn()}
        scorePlayerCount={false}
        setScorePlayerCount={vi.fn()}
        playerCountArray={[2, 3, 4]}
        scoreUserRating={false}
        setScoreUserRating={vi.fn()}
        scorePlayerRating={false}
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
        showWeight={false}
        showTime={false}
        showYear={false}
        showIndividualUserRatings={false}
        displayMode="vertical"
        screenWidth={375}
        gamesPerPage={100}
        setGamesPerPage={vi.fn()}
        page={1}
        setPage={vi.fn()}
      />,
    );

    const vLink = screen.getByRole('link', { name: /gloomhaven/i });
    expect(vLink).toHaveAttribute('target', '_blank');
    expect(vLink).toHaveAttribute('rel', 'noopener noreferrer');
  });

  it('BUG-18: pastes www. and slash-less BGG URLs and ignores non-numeric paste in Game IDs', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = decodeURIComponent(String(input));
      if (url.includes('/xmlapi2/thing')) {
        return createFetchResponse(
          buildThingXml([
            { id: 174430, name: 'Gloomhaven' },
            { id: 224517, name: 'Brass: Birmingham' },
          ]),
        );
      }
      throw new Error(`Unexpected URL: ${url}`);
    });
    setUrlSearch('tab=thread');
    render(<App />);

    const threadInput = screen.getByPlaceholderText(/bgg thread/i);
    fireEvent.paste(threadInput, {
      clipboardData: { getData: () => 'https://www.boardgamegeek.com/thread/3029809' },
    });
    expect(threadInput).toHaveValue('3029809');

    fireEvent.click(screen.getByRole('tab', { name: /by geeklist/i }));
    const glInput = screen.getByPlaceholderText(/bgg geeklist/i);
    fireEvent.paste(glInput, {
      clipboardData: { getData: () => 'https://www.boardgamegeek.com/geeklist/292379?page=2' },
    });
    expect(glInput).toHaveValue('292379');

    fireEvent.click(screen.getByRole('tab', { name: /by game/i }));
    const gameInput = screen.getByPlaceholderText(/search bgg games or enter id/i);
    const nonNumericPaste = fireEvent.paste(gameInput, {
      clipboardData: { getData: () => 'hello world' },
    });
    expect(nonNumericPaste).toBe(true); // not prevented
    expect(gameInput).toHaveValue('');

    fireEvent.paste(gameInput, {
      clipboardData: { getData: () => '174430, 224517' },
    });
    await waitFor(() => {
      expect(window.location.search).toContain('g=174430+224517');
    });
  });

  it('BUG-19: avoids 30 - 0 playtime display and scores unweighted/zero-time games as 0', () => {
    const game = createGame({ gameId: 1, name: 'Uno Variant', minPlayTime: 30, maxPlayTime: 0, avgWeight: 0 });

    render(
      <GameRanker
        usernames={[]}
        gameIds={[]}
        setGameIds={vi.fn()}
        games={[game]}
        scoreIdealTime={false}
        setScoreIdealTime={vi.fn()}
        idealTime={60}
        scoreIdealWeight={false}
        setScoreIdealWeight={vi.fn()}
        idealWeight={3}
        scoreIdealYear={false}
        setScoreIdealYear={vi.fn()}
        scorePlayerCount={false}
        setScorePlayerCount={vi.fn()}
        playerCountArray={[2, 3, 4]}
        scoreUserRating={false}
        setScoreUserRating={vi.fn()}
        scorePlayerRating={false}
        setScorePlayerRating={vi.fn()}
        scoreGeekRating={false}
        setScoreGeekRating={vi.fn()}
        sort="gr-index"
        setSort={vi.fn()}
        showGameId={false}
        showThreadSequence={false}
        showGeekListSequence={false}
        showGrIndex={false}
        showUserRating={false}
        showPlayerRating={false}
        showGeekRating={false}
        showPlayerCount={false}
        showWeight={false}
        showTime={true}
        showYear={false}
        showIndividualUserRatings={false}
        displayMode="horizontal"
        screenWidth={1280}
        gamesPerPage={100}
        setGamesPerPage={vi.fn()}
        page={1}
        setPage={vi.fn()}
      />,
    );

    expect(screen.getByText('30')).toBeInTheDocument();
    expect(screen.queryByText('30 - 0')).not.toBeInTheDocument();

    expect(getGrIndex(game, { ...baseScoring, scoreIdealWeight: true, idealWeight: 1 })).toBe(0);
    expect(getGrIndex(game, { ...baseScoring, scoreIdealTime: true, idealTime: 30 })).toBe(10);
    expect(
      getGrIndex(
        createGame({ minPlayTime: 0, maxPlayTime: 0 }),
        { ...baseScoring, scoreIdealTime: true, idealTime: 30 },
      ),
    ).toBe(0);
  });

  it('BUG-20: sorts correctly by individual hyphenated usernames', () => {
    const games = [
      createGame({
        gameId: 1,
        name: 'Low',
        userStats: [{ username: 'board-gamer', gameId: 1, rating: 5, rank: undefined, isOwned: true, isWishlisted: false, cacheDate: new Date(), accessDate: new Date() }],
      }),
      createGame({
        gameId: 2,
        name: 'High',
        userStats: [{ username: 'board-gamer', gameId: 2, rating: 9, rank: undefined, isOwned: true, isWishlisted: false, cacheDate: new Date(), accessDate: new Date() }],
      }),
    ];

    expect(getSortedGames(games, 'user-board-gamer', ['board-gamer'], 'desc').map(g => g.name)).toEqual(['High', 'Low']);
    expect(getSortedGames(games, 'user-board-gamer', ['board-gamer'], 'asc').map(g => g.name)).toEqual(['Low', 'High']);
  });

  it('BUG-22: keeps Advanced tab table visible without intro flash when toggling a Game ID switch', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/collection?username=alice')) {
        return createFetchResponse(buildCollectionXml([{ objectId: 1, own: true, rating: 8 }]));
      }
      if (url.includes('/geeklist/292379')) {
        return createFetchResponse(buildGeekListXml(292379, 'List', [{ objectId: 2 }]));
      }
      if (url.includes('/thing?id=')) {
        return createFetchResponse(buildThingXml([{ id: 1, name: 'Alice Game' }, { id: 2, name: 'List Game' }]));
      }
      throw new Error(`Unexpected URL: ${url}`);
    });

    setUrlSearch('tab=advanced&u=alice&gl=292379&sid=1');
    render(<App />);

    await waitFor(() => {
      expect(screen.getByText('Alice Game')).toBeInTheDocument();
      expect(screen.getByText('List Game')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByLabelText('2'));

    expect(screen.queryByText(/welcome to geek ranker/i)).not.toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByRole('link', { name: /list game/i })).toBeInTheDocument();
    });
  });

  it('BUG-23: ignores gameIdFilter on GeekList tab in both union and intersection modes', () => {
    const games = [
      createGame({ gameId: 1, name: 'On List Only', geekListSequence: 1 }),
      createGame({ gameId: 2, name: 'On List and Selected', geekListSequence: 2 }),
    ];

    const unionResult = getFilteredGames(games, {
      tab: 'geeklist',
      includeOwned: false,
      includeWishlisted: false,
      includeRated: false,
      includeBase: true,
      includeExpansion: true,
      gameIdFilter: 'only-selected',
      gameIds: [2],
      hasGeekList: true,
      listMatchMode: 'any',
    });
    expect(unionResult.map(g => g.name)).toEqual(['On List Only', 'On List and Selected']);

    const intersectResult = getFilteredGames(games, {
      tab: 'geeklist',
      includeOwned: false,
      includeWishlisted: false,
      includeRated: false,
      includeBase: true,
      includeExpansion: true,
      gameIdFilter: 'hide-selected',
      gameIds: [2],
      hasGeekList: true,
      listMatchMode: 'all',
    });
    expect(intersectResult.map(g => g.name)).toEqual(['On List Only', 'On List and Selected']);
  });

  it('BUG-25: labels vertical Game ID row "ID" and includes dynamic Sort select options', async () => {
    const game = createGame({ gameId: 174430, name: 'Gloomhaven' });
    render(
      <GameRanker
        usernames={['alice']}
        gameIds={[]}
        setGameIds={vi.fn()}
        games={[game]}
        scoreIdealTime={false}
        setScoreIdealTime={vi.fn()}
        idealTime={60}
        scoreIdealWeight={false}
        setScoreIdealWeight={vi.fn()}
        idealWeight={3}
        scoreIdealYear={false}
        setScoreIdealYear={vi.fn()}
        scorePlayerCount={false}
        setScorePlayerCount={vi.fn()}
        playerCountArray={[2, 3, 4]}
        scoreUserRating={false}
        setScoreUserRating={vi.fn()}
        scorePlayerRating={false}
        setScorePlayerRating={vi.fn()}
        scoreGeekRating={false}
        setScoreGeekRating={vi.fn()}
        sort="gr-index"
        setSort={vi.fn()}
        showGameId={true}
        showThreadSequence={false}
        showGeekListSequence={false}
        showGrIndex={false}
        showUserRating={false}
        showPlayerRating={false}
        showGeekRating={false}
        showPlayerCount={false}
        showWeight={false}
        showTime={false}
        showYear={false}
        showIndividualUserRatings={false}
        displayMode="vertical"
        screenWidth={375}
        gamesPerPage={100}
        setGamesPerPage={vi.fn()}
        page={1}
        setPage={vi.fn()}
      />,
    );

    expect(screen.getByText('ID')).toBeInTheDocument();
    expect(screen.queryByText('Game')).not.toBeInTheDocument();

    setUrlSearch('tab=advanced&sort=playercount-3');
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /open settings/i }));
    const drawer = screen.getByRole('presentation');
    expect(within(drawer).getByText('3-Player')).toBeInTheDocument();
    expect(warnSpy.mock.calls.some(call => String(call[0]).includes('out-of-range'))).toBe(false);
    warnSpy.mockRestore();
  });

  it('BUG-26: renders single-line text inputs with id/name and prevents Enter newline', () => {
    setUrlSearch('tab=thread');
    render(<App />);
    const threadInput = screen.getByPlaceholderText(/bgg thread/i);
    expect(threadInput.tagName).toBe('INPUT');
    expect(threadInput).toHaveAttribute('type', 'text');
    expect(threadInput).toHaveAttribute('id', 'input-thread');
    expect(threadInput).toHaveAttribute('name', 'thread');
    expect(threadInput).toHaveAttribute('inputmode', 'numeric');

    const enterNotPrevented = fireEvent.keyDown(threadInput, { key: 'Enter' });
    expect(enterNotPrevented).toBe(false);
  });

  it('BUG-27: copies [thing] links in active sorted order', async () => {
    const { writeText } = mockClipboard();
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/collection?username=alice')) {
        return createFetchResponse(
          buildCollectionXml([
            { objectId: 1, own: true, rating: 5 },
            { objectId: 2, own: true, rating: 9 },
          ]),
        );
      }
      if (url.includes('/thing?id=')) {
        return createFetchResponse(
          buildThingXml([
            { id: 1, name: 'Lower Rated', average: 6.0 },
            { id: 2, name: 'Higher Rated', average: 9.0 },
          ]),
        );
      }
      throw new Error(`Unexpected URL: ${url}`);
    });

    setUrlSearch('u=alice&sort=player-rating&sd=desc');
    render(<App />);

    await waitFor(() => {
      expect(screen.getByText('Higher Rated')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /copy bgg thing links/i }));
    expect(writeText).toHaveBeenCalledWith('[thing=2]Higher Rated[/thing]\n[thing=1]Lower Rated[/thing]');
  });

  it('BUG-30: shows clear empty-result feedback for zero-game threads and geeklists', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/thread?id=3029809')) {
        return createFetchResponse(buildThreadXml('Empty Thread', ['No game links here']));
      }
      if (url.includes('/geeklist/292379')) {
        return createFetchResponse(buildGeekListXml(292379, 'Empty GeekList', []));
      }
      throw new Error(`Unexpected URL: ${url}`);
    });

    setUrlSearch('tab=thread&t=3029809');
    const { unmount } = render(<App />);

    await waitFor(() => {
      expect(screen.getByText('No linked board games were found in this thread.')).toBeInTheDocument();
    });
    expect(screen.queryByText(/welcome to geek ranker/i)).not.toBeInTheDocument();
    unmount();

    setUrlSearch('tab=geeklist&gl=292379');
    render(<App />);

    await waitFor(() => {
      expect(screen.getByText('No board games were found in this GeekList.')).toBeInTheDocument();
    });
    expect(screen.queryByText(/welcome to geek ranker/i)).not.toBeInTheDocument();
  });
});
