import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import GameRanker from '../GameRanker';
import { Game } from '../models';

const createGame = (overrides: Partial<Game> = {}): Game => ({
  gameId: 174430,
  name: 'Gloomhaven',
  imageUrl: 'https://cf.geekdo-images.com/174430.jpg',
  playerCountStats: [
    {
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
    },
    {
      playerCount: 3,
      bestVotes: 5,
      recommendedVotes: 5,
      notRecommendedVotes: 0,
      totalVotes: 10,
      bestPercent: 0.5,
      recommendedPercent: 0.5,
      notRecommendedPercent: 0,
      score: 8.75,
      rank: 2,
    },
  ],
  userStats: [
    {
      username: 'alice',
      gameId: 174430,
      rating: 9,
      rank: 1,
      isOwned: true,
      isWishlisted: false,
      cacheDate: new Date(),
      accessDate: new Date(),
    },
    {
      username: 'bob',
      gameId: 174430,
      rating: 7,
      rank: 2,
      isOwned: true,
      isWishlisted: false,
      cacheDate: new Date(),
      accessDate: new Date(),
    },
  ],
  grIndex: 8.12,
  grIndexRank: 1,
  avgWeight: 3.87,
  avgWeightRank: 1,
  avgPlayerRating: 8.6,
  avgPlayerRatingRank: 1,
  avgUserRating: 8.0,
  avgUserRatingRank: 1,
  geekRating: 8.3,
  geekRatingRank: 1,
  minPlayTime: 60,
  maxPlayTime: 120,
  isExpansion: false,
  threadSequence: 3,
  geekListSequence: 4,
  yearPublished: 2017,
  ...overrides,
});

const createBaseProps = (overrides: Partial<React.ComponentProps<typeof GameRanker>> = {}) => ({
  usernames: ['alice'],
  gameIds: [],
  setGameIds: vi.fn(),
  games: [createGame()],
  scoreIdealTime: false,
  setScoreIdealTime: vi.fn(),
  idealTime: 60,
  scoreIdealWeight: false,
  setScoreIdealWeight: vi.fn(),
  idealWeight: 3,
  scoreIdealYear: false,
  setScoreIdealYear: vi.fn(),
  scorePlayerCount: true,
  setScorePlayerCount: vi.fn(),
  playerCountArray: [2, 3],
  scoreUserRating: true,
  setScoreUserRating: vi.fn(),
  scorePlayerRating: true,
  setScorePlayerRating: vi.fn(),
  scoreGeekRating: false,
  setScoreGeekRating: vi.fn(),
  sort: 'gr-index',
  setSort: vi.fn(),
  showGameId: false,
  showThreadSequence: false,
  showGeekListSequence: false,
  showGrIndex: true,
  showUserRating: true,
  showPlayerRating: true,
  showGeekRating: false,
  showPlayerCount: true,
  showWeight: true,
  showTime: true,
  showYear: false,
  showIndividualUserRatings: false,
  displayMode: 'horizontal' as const,
  screenWidth: 1280,
  gamesPerPage: 25,
  setGamesPerPage: vi.fn(),
  page: 1,
  setPage: vi.fn(),
  ...overrides,
});

describe('GameRanker', () => {
  it('renders horizontal headers, score bars, ranks, and playtime ranges', () => {
    const props = createBaseProps({
      showGameId: true,
      showThreadSequence: true,
      showGeekListSequence: true,
      showGeekRating: true,
      showYear: true,
      games: [
        createGame({ gameId: 174430, name: 'Gloomhaven', minPlayTime: 60, maxPlayTime: 120, yearPublished: 2017 }),
        createGame({ gameId: 224517, name: 'Long Epic', minPlayTime: 300, maxPlayTime: 300, grIndex: 6.5, grIndexRank: 2, yearPublished: 2021 }),
      ],
    });

    render(<GameRanker {...props} />);

    for (const label of [
      'Game',
      'ID',
      '# in Thread',
      '# on GeekList',
      'GR Index',
      'ALICE',
      'Average Rating',
      'Geek Rating',
      '2-Player',
      '3-Player',
      'Weight',
      'Time',
      'Year',
    ]) {
      expect(screen.getByText(label)).toBeInTheDocument();
    }

    expect(screen.getByText('Gloomhaven')).toBeInTheDocument();
    expect(screen.getByText('8.12')).toBeInTheDocument();
    expect(screen.getByText('60 - 120')).toBeInTheDocument();
    expect(screen.getByText('300')).toBeInTheDocument();
    expect(screen.getByText('2017')).toBeInTheDocument();
    expect(screen.getAllByText('#1').length).toBeGreaterThan(0);
  });

  it('calls setSort when column headers are clicked and toggles score meeples', () => {
    const props = createBaseProps({ showGeekRating: true, showYear: true });
    render(<GameRanker {...props} />);

    fireEvent.click(screen.getByText('Average Rating'));
    expect(props.setSort).toHaveBeenCalledWith('player-rating');

    fireEvent.click(screen.getByText('2-Player'));
    expect(props.setSort).toHaveBeenCalledWith('playercount-2');

    fireEvent.click(screen.getByText('ALICE'));
    expect(props.setSort).toHaveBeenCalledWith('user-alice');

    const includedMeeples = screen.getAllByRole('img', { name: 'Included in the GR Index' });
    fireEvent.click(includedMeeples[0]);
    expect(props.setScoreUserRating).toHaveBeenCalledWith(false);
  });

  it('switches between individual user columns and combined User Rating header for 2+ users', () => {
    const combinedProps = createBaseProps({
      usernames: ['alice', 'bob'],
      showIndividualUserRatings: false,
    });
    const { rerender } = render(<GameRanker {...combinedProps} />);
    expect(screen.getByText('User Rating')).toBeInTheDocument();
    expect(screen.queryByText('ALICE')).not.toBeInTheDocument();

    rerender(<GameRanker {...combinedProps} showIndividualUserRatings={true} />);
    expect(screen.getByText('ALICE')).toBeInTheDocument();
    expect(screen.getByText('BOB')).toBeInTheDocument();
  });

  it('toggles Game ID selection via switch', () => {
    const setGameIds = vi.fn();
    const { rerender } = render(<GameRanker {...createBaseProps({ showGameId: true, gameIds: [], setGameIds })} />);

    fireEvent.click(screen.getByRole('checkbox'));
    expect(setGameIds).toHaveBeenCalledWith([174430]);

    rerender(<GameRanker {...createBaseProps({ showGameId: true, gameIds: [174430], setGameIds })} />);
    fireEvent.click(screen.getByRole('checkbox'));
    expect(setGameIds).toHaveBeenCalledWith([]);
  });

  it('renders vertical mobile card layout with labeled rows', () => {
    const props = createBaseProps({
      displayMode: 'vertical',
      screenWidth: 375,
      showYear: true,
    });
    render(<GameRanker {...props} />);

    expect(screen.getByText('Gloomhaven')).toBeInTheDocument();
    expect(screen.getByText('GR Index')).toBeInTheDocument();
    expect(screen.getByText('2-Player Rating')).toBeInTheDocument();
    expect(screen.getByText('Year')).toBeInTheDocument();
  });

  it('hides empty footer and renders desktop and condensed pagination footers', () => {
    const { rerender } = render(<GameRanker {...createBaseProps({ games: [] })} />);
    expect(screen.queryByText('No games')).not.toBeInTheDocument();
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument();

    const manyGames = Array.from({ length: 30 }, (_, i) =>
      createGame({ gameId: i + 1, name: `Game ${i + 1}` }),
    );
    const setPage = vi.fn();
    rerender(<GameRanker {...createBaseProps({ games: manyGames, setPage, gamesPerPage: 25, screenWidth: 1280 })} />);
    expect(screen.getByText('1 - 25 (of 30)')).toBeInTheDocument();
    expect(screen.getByText('per page')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Go to page 2' }));
    expect(setPage).toHaveBeenCalledWith(2);

    rerender(<GameRanker {...createBaseProps({ games: manyGames, setPage, gamesPerPage: 25, screenWidth: 700 })} />);
    expect(screen.queryByText('30 games')).not.toBeInTheDocument();
    expect(screen.getByText('/ page')).toBeInTheDocument();
    expect(screen.getByLabelText('Games per page')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Go to page 2' })).toBeInTheDocument();
  });
});
