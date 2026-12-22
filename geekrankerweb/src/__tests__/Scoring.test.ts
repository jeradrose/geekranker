import { describe, expect, it } from 'vitest';
import { formatGrIndexBreakdownTooltip, getGrIndex, getGrIndexBreakdown, ScoringOptions } from '../domain/scoring';
import { Game } from '../models';

const createGame = (overrides: Partial<Game> = {}): Game => ({
  gameId: 174430,
  name: 'Test Game',
  imageUrl: 'https://cf.geekdo-images.com/174430.jpg',
  playerCountStats: [
    {
      playerCount: 2,
      bestVotes: 9,
      recommendedVotes: 1,
      notRecommendedVotes: 0,
      totalVotes: 10,
      bestPercent: 0.9,
      recommendedPercent: 0.1,
      notRecommendedPercent: 0,
      score: 9,
      rank: 1,
    },
  ],
  userStats: [
    {
      username: 'alice',
      gameId: 174430,
      rating: 8,
      rank: 1,
      isOwned: true,
      isWishlisted: false,
      cacheDate: new Date(),
      accessDate: new Date(),
    },
  ],
  grIndex: 0,
  grIndexRank: 0,
  avgWeight: 3,
  avgWeightRank: 0,
  avgPlayerRating: 7,
  avgPlayerRatingRank: 0,
  avgUserRating: undefined,
  avgUserRatingRank: 0,
  geekRating: 6,
  geekRatingRank: 0,
  minPlayTime: 30,
  maxPlayTime: 60,
  isExpansion: false,
  threadSequence: 0,
  geekListSequence: 0,
  yearPublished: 2020,
  ...overrides,
});

const baseOptions = (overrides: Partial<ScoringOptions> = {}): ScoringOptions => ({
  activeUsernames: ['alice'],
  scoreUserRating: false,
  scorePlayerRating: false,
  scoreGeekRating: false,
  scoreIdealYear: false,
  idealYear: 2020,
  scorePlayerCount: false,
  playerCountRange: [2, 2],
  scoreIdealWeight: false,
  idealWeight: 3,
  scoreIdealTime: false,
  idealTime: 60,
  ...overrides,
});

describe('getGrIndex (FEAT-02 arithmetic mean)', () => {
  it('computes the arithmetic mean across enabled factors', () => {
    const game = createGame();
    const score = getGrIndex(
      game,
      baseOptions({
        scoreUserRating: true,    // 8
        scorePlayerRating: true,  // 7
        scorePlayerCount: true,   // 9
      }),
    );

    expect(score).toBeCloseTo(8.0, 5);
  });

  it('penalizes missing player-count fit as 0 in the mean rather than zeroing the entire score', () => {
    const game = createGame({
      playerCountStats: [],
      avgPlayerRating: 8,
    });
    const score = getGrIndex(
      game,
      baseOptions({
        scorePlayerRating: true, // 8
        scorePlayerCount: true,  // 0
      }),
    );

    expect(score).toBeCloseTo(4.0, 5);
  });

  it('counts unrated games as 0 when user rating scoring is enabled', () => {
    const game = createGame({
      userStats: [
        {
          username: 'alice',
          gameId: 174430,
          rating: undefined,
          rank: undefined,
          isOwned: true,
          isWishlisted: false,
          cacheDate: new Date(),
          accessDate: new Date(),
        },
      ],
      avgPlayerRating: 8,
    });
    const score = getGrIndex(
      game,
      baseOptions({
        scoreUserRating: true,   // 0
        scorePlayerRating: true, // 8
      }),
    );

    expect(score).toBeCloseTo(4.0, 5);
  });

  it('returns 0 when no scoring factors are enabled', () => {
    expect(getGrIndex(createGame(), baseOptions())).toBe(0);
  });

  it('computes ideal weight, ideal time, and ideal year factor math correctly', () => {
    const game = createGame({
      avgWeight: 4,      // diff 1 from ideal 3 -> (5-1)/5 = 0.8
      maxPlayTime: 120,  // ideal 60 < 120 -> 60/120 = 0.5
      yearPublished: 2010, // diff 10 from ideal 2020 -> 1/(1+0.5) = 2/3
    });

    const weightScore = getGrIndex(game, baseOptions({ scoreIdealWeight: true, idealWeight: 3 }));
    expect(weightScore).toBeCloseTo(8.0, 5);

    const timeScore = getGrIndex(game, baseOptions({ scoreIdealTime: true, idealTime: 60 }));
    expect(timeScore).toBeCloseTo(5.0, 5);

    const yearScore = getGrIndex(game, baseOptions({ scoreIdealYear: true, idealYear: 2020 }));
    expect(yearScore).toBeCloseTo((10 * 2) / 3, 5);

    const combined = getGrIndex(
      game,
      baseOptions({
        scoreIdealWeight: true,
        idealWeight: 3,
        scoreIdealTime: true,
        idealTime: 60,
        scoreIdealYear: true,
        idealYear: 2020,
      }),
    );
    expect(combined).toBeCloseTo((10 * (0.8 + 0.5 + 2 / 3)) / 3, 5);
  });

  it('clamps out-of-range weight deviation to 0 and handles zero idealTime safely', () => {
    const game = createGame({ avgWeight: 5, maxPlayTime: 60 });
    expect(getGrIndex(game, baseOptions({ scoreIdealWeight: true, idealWeight: -1 }))).toBe(0);
    expect(getGrIndex(game, baseOptions({ scoreIdealTime: true, idealTime: 0 }))).toBe(0);
  });

  it('scores only selected non-contiguous scoredPlayerCounts when provided', () => {
    const game = createGame({
      playerCountStats: [
        { playerCount: 2, bestVotes: 10, recommendedVotes: 0, notRecommendedVotes: 0, totalVotes: 10, bestPercent: 1, recommendedPercent: 0, notRecommendedPercent: 0, score: 10, rank: 1 },
        { playerCount: 3, bestVotes: 0, recommendedVotes: 0, notRecommendedVotes: 10, totalVotes: 10, bestPercent: 0, recommendedPercent: 0, notRecommendedPercent: 1, score: 0, rank: 1 },
        { playerCount: 4, bestVotes: 6, recommendedVotes: 0, notRecommendedVotes: 4, totalVotes: 10, bestPercent: 0.6, recommendedPercent: 0, notRecommendedPercent: 0.4, score: 6, rank: 1 },
      ],
    });

    const score = getGrIndex(
      game,
      baseOptions({
        scorePlayerCount: true,
        playerCountRange: [2, 4],
        scoredPlayerCounts: [2, 4],
      }),
    );

    expect(score).toBeCloseTo(8.0, 5);
  });

  it('returns per-factor breakdown entries whose mean matches getGrIndex (UX-03)', () => {
    const game = createGame({ avgWeight: 4, maxPlayTime: 120, yearPublished: 2010 });
    const options = baseOptions({
      scoreUserRating: true,
      scorePlayerRating: true,
      scorePlayerCount: true,
      scoreIdealWeight: true,
      scoreIdealTime: true,
      scoreIdealYear: true,
    });

    const breakdown = getGrIndexBreakdown(game, options);
    expect(breakdown.map(f => f.label)).toEqual([
      'User Rating',
      'Avg. Player Rating',
      'Ideal Year',
      'Player Count',
      'Ideal Weight',
      'Ideal Time',
    ]);

    const breakdownMean = breakdown.reduce((sum, f) => sum + f.score, 0) / breakdown.length;
    expect(breakdownMean).toBeCloseTo(getGrIndex(game, options), 5);

    const tooltip = formatGrIndexBreakdownTooltip(game, options);
    expect(tooltip).toContain('User Rating: 8.00');
    expect(tooltip).toContain(`→ ${breakdownMean.toFixed(2)}`);
    expect(formatGrIndexBreakdownTooltip(game, baseOptions())).toBe('No GR Index scoring factors enabled');
  });
});
