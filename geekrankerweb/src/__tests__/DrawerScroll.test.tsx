import { act, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import SettingsDrawer from '../components/SettingsDrawer';
import GameDetailDrawer from '../components/GameDetailDrawer';
import { Game } from '../models';

const createMockVisualViewport = (width: number, height: number) => {
  const listeners = new Map<string, Set<EventListener>>();
  const vv = {
    width,
    height,
    scale: 1,
    offsetLeft: 0,
    offsetTop: 0,
    pageLeft: 0,
    pageTop: 0,
    addEventListener: vi.fn((type: string, listener: EventListener) => {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type)!.add(listener);
    }),
    removeEventListener: vi.fn((type: string, listener: EventListener) => {
      listeners.get(type)?.delete(listener);
    }),
    emitResize: (nextWidth: number, nextHeight: number) => {
      vv.width = nextWidth;
      vv.height = nextHeight;
      listeners.get('resize')?.forEach((fn) => fn(new Event('resize')));
    },
  };
  return vv;
};

const sampleGame: Game = {
  gameId: 174430,
  name: 'Gloomhaven',
  imageUrl: '',
  playerCountStats: [],
  userStats: [],
  grIndex: 8.5,
  grIndexRank: 1,
  avgWeight: 3.9,
  avgWeightRank: 1,
  avgPlayerRating: 8.6,
  avgPlayerRatingRank: 1,
  avgUserRating: undefined,
  avgUserRatingRank: 0,
  geekRating: 8.3,
  geekRatingRank: 1,
  minPlayTime: 60,
  maxPlayTime: 120,
  isExpansion: false,
  threadSequence: 0,
  geekListSequence: 0,
  yearPublished: 2017,
};

const baseSettingsProps = () => ({
  open: true,
  onClose: vi.fn(),
  tab: 'user' as const,
  displayMode: 'horizontal' as const,
  screenWidth: 390,
  activeUsernames: ['alice'],
  sort: 'gr-index',
  setSort: vi.fn(),
  showGameId: false,
  setShowGameId: vi.fn(),
  showThreadSequence: false,
  setShowThreadSequence: vi.fn(),
  showGeekListSequence: false,
  setShowGeekListSequence: vi.fn(),
  showGrIndex: true,
  setShowGrIndex: vi.fn(),
  showUserRating: true,
  setShowUserRating: vi.fn(),
  showPlayerRating: true,
  setShowPlayerRating: vi.fn(),
  showGeekRating: false,
  setShowGeekRating: vi.fn(),
  showPlayerCount: true,
  setShowPlayerCount: vi.fn(),
  playerCounts: [2, 3, 4],
  onTogglePlayerCount: vi.fn(),
  scoredPlayerCounts: [2, 3, 4],
  onToggleScoredPlayerCount: vi.fn(),
  showWeight: true,
  setShowWeight: vi.fn(),
  showTime: true,
  setShowTime: vi.fn(),
  showYear: false,
  setShowYear: vi.fn(),
  showIndividualUserRatings: false,
  setShowIndividualUserRatings: vi.fn(),
  includeOwned: true,
  setIncludeOwned: vi.fn(),
  includeWishlisted: false,
  setIncludeWishlisted: vi.fn(),
  includeRated: false,
  setIncludeRated: vi.fn(),
  includeBase: true,
  setIncludeBase: vi.fn(),
  includeExpansion: false,
  setIncludeExpansion: vi.fn(),
  gameIdFilter: 'all' as const,
  handleGameIdFilterChange: vi.fn(),
  scoreUserRating: true,
  setScoreUserRating: vi.fn(),
  scorePlayerRating: true,
  setScorePlayerRating: vi.fn(),
  scoreGeekRating: false,
  setScoreGeekRating: vi.fn(),
  scorePlayerCount: true,
  setScorePlayerCount: vi.fn(),
  scoreIdealWeight: false,
  setScoreIdealWeight: vi.fn(),
  idealWeight: 3,
  setIdealWeight: vi.fn(),
  scoreIdealTime: false,
  setScoreIdealTime: vi.fn(),
  idealTime: 60,
  setIdealTime: vi.fn(),
  scoreIdealYear: false,
  setScoreIdealYear: vi.fn(),
  idealYear: 2024,
  setIdealYear: vi.fn(),
  idealYearDefault: 2026,
  singleColumnView: false,
  setSingleColumnView: vi.fn(),
  handleSliderChange: vi.fn(),
  onClearCache: vi.fn(),
});

describe('Android mobile Drawer scrolling', () => {
  const originalClientWidth = Object.getOwnPropertyDescriptor(document.documentElement, 'clientWidth');
  const originalVisualViewport = Object.getOwnPropertyDescriptor(window, 'visualViewport');

  afterEach(() => {
    if (originalClientWidth) {
      Object.defineProperty(document.documentElement, 'clientWidth', originalClientWidth);
    } else {
      delete (document.documentElement as unknown as Record<string, unknown>).clientWidth;
    }

    if (originalVisualViewport) {
      Object.defineProperty(window, 'visualViewport', originalVisualViewport);
    } else {
      delete (window as unknown as Record<string, unknown>).visualViewport;
    }
  });

  it('caps SettingsDrawer paper height to visualViewport on Android-like expanded layout viewport and updates on resize', () => {
    const vv = createMockVisualViewport(390, 740);
    Object.defineProperty(document.documentElement, 'clientWidth', { value: 1630, configurable: true });
    Object.defineProperty(window, 'visualViewport', { value: vv, configurable: true });

    render(<SettingsDrawer {...baseSettingsProps()} />);

    const paper = document.querySelector('.MuiDrawer-paper') as HTMLElement;
    expect(paper).toBeInTheDocument();
    expect(getComputedStyle(paper).height).toBe('740px');
    expect(getComputedStyle(paper).maxHeight).toBe('740px');
    expect(getComputedStyle(paper).overflowY).toBe('auto');
    expect(
      Array.from(document.head.querySelectorAll('style')).some((el) =>
        /touch-action\s*:\s*pan-y/.test(el.textContent || ''),
      ),
    ).toBe(true);

    act(() => {
      vv.emitResize(390, 420);
    });

    expect(getComputedStyle(paper).height).toBe('420px');
    expect(getComputedStyle(paper).maxHeight).toBe('420px');
  });

  it('caps GameDetailDrawer paper height to visualViewport on mobile and skips fixed pixel height on desktop', () => {
    const vv = createMockVisualViewport(390, 700);
    Object.defineProperty(document.documentElement, 'clientWidth', { value: 1630, configurable: true });
    Object.defineProperty(window, 'visualViewport', { value: vv, configurable: true });

    const { unmount } = render(
      <GameDetailDrawer
        game={sampleGame}
        onClose={vi.fn()}
        activeUsernames={['alice']}
        scoringOptions={{
          activeUsernames: ['alice'],
          scoreUserRating: false,
          scorePlayerRating: true,
          scoreGeekRating: false,
          scoreIdealYear: false,
          idealYear: 2024,
          scorePlayerCount: true,
          playerCountRange: [2, 4],
          scoreIdealWeight: false,
          idealWeight: 3,
          scoreIdealTime: false,
          idealTime: 60,
        }}
        onHideGame={vi.fn()}
      />,
    );

    const mobilePaper = document.querySelector('.MuiDrawer-paper') as HTMLElement;
    expect(screen.getByText('Gloomhaven')).toBeInTheDocument();
    expect(getComputedStyle(mobilePaper).height).toBe('700px');
    expect(getComputedStyle(mobilePaper).maxHeight).toBe('700px');
    unmount();

    const desktopVv = createMockVisualViewport(1280, 900);
    Object.defineProperty(document.documentElement, 'clientWidth', { value: 1280, configurable: true });
    Object.defineProperty(window, 'visualViewport', { value: desktopVv, configurable: true });

    render(<SettingsDrawer {...baseSettingsProps()} screenWidth={1280} />);
    const desktopPaper = document.querySelector('.MuiDrawer-paper') as HTMLElement;
    expect(getComputedStyle(desktopPaper).height).not.toBe('900px');
    expect(getComputedStyle(desktopPaper).maxHeight).not.toBe('900px');
    expect(['100dvh', `${window.innerHeight}px`]).toContain(getComputedStyle(desktopPaper).maxHeight);
  });
});
