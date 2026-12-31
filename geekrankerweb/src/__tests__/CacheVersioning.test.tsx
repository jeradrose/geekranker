import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../App';
import { GAME_CACHE_SCHEMA_VERSION } from '../GrApi';
import { BGG_QUEUED_XML, buildCollectionXml, buildThingXml, createFetchResponse } from './fixtures/bggXml';
import { resetBrowserState, setUrlSearch } from './testUtils';

describe('TECH-04 & TECH-10: Refresh button integration', () => {
  beforeEach(() => {
    resetBrowserState();
    vi.stubEnv('REACT_APP_BGG_PROXY_URL', '');
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('shows Refresh button after loading games, re-fetches user collection to pull new games, and preserves unrelated cached games', async () => {
    const freshDate = new Date().toISOString();
    localStorage.setItem(
      'game-999',
      JSON.stringify({
        gameId: 999,
        name: 'Unrelated Cached Game',
        imageUrl: '',
        playerCountStats: [],
        userStats: [],
        grIndex: 0,
        grIndexRank: 0,
        avgWeight: 2,
        avgWeightRank: 0,
        avgPlayerRating: 7,
        avgPlayerRatingRank: 0,
        avgUserRating: undefined,
        avgUserRatingRank: 0,
        geekRating: 6.5,
        geekRatingRank: 0,
        minPlayTime: 30,
        maxPlayTime: 60,
        isExpansion: false,
        threadSequence: 0,
        geekListSequence: 0,
        yearPublished: 2020,
        schemaVersion: GAME_CACHE_SCHEMA_VERSION,
        cacheDate: freshDate,
      }),
    );

    let collectionCallCount = 0;
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/collection?username=alice')) {
        collectionCallCount++;
        if (collectionCallCount === 1) {
          return createFetchResponse(buildCollectionXml([{ objectId: 101, own: true, rating: 8 }]));
        }
        return createFetchResponse(
          buildCollectionXml([
            { objectId: 101, own: true, rating: 8 },
            { objectId: 202, own: true, rating: 9 },
          ]),
        );
      }
      if (url.includes('/thing?id=101')) {
        return createFetchResponse(buildThingXml([{ id: 101, name: 'Initial Game' }]));
      }
      if (url.includes('/thing?id=202')) {
        return createFetchResponse(buildThingXml([{ id: 202, name: 'Newly Bought Game' }]));
      }
      throw new Error(`Unexpected URL: ${url}`);
    });

    setUrlSearch('u=alice');
    render(<App />);

    expect(await screen.findByText('Initial Game')).toBeInTheDocument();

    const refreshButton = screen.getByRole('button', { name: /refresh from bgg/i });
    expect(refreshButton).toBeInTheDocument();

    fireEvent.mouseOver(refreshButton);
    expect(
      await screen.findByText(/without clearing cached games/i),
    ).toBeInTheDocument();

    fireEvent.click(refreshButton);

    expect(await screen.findByText('Newly Bought Game')).toBeInTheDocument();
    expect(screen.getByText('Initial Game')).toBeInTheDocument();

    await waitFor(() => {
      expect(collectionCallCount).toBe(2);
    });
    const thingCalls = fetchSpy.mock.calls.filter((call) => String(call[0]).includes('/thing?id='));
    expect(thingCalls).toHaveLength(2);
    expect(String(thingCalls[1][0])).toContain('id=202');
    expect(localStorage.getItem('game-999')).not.toBeNull();
  });

  it('uses an inline Refresh spinner for fast refreshes and escalates to LoadingOverlay on HTTP 202 queue', async () => {
    let resolveRefresh!: (res: Response) => void;
    let collectionCalls = 0;

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/collection?username=alice')) {
        collectionCalls++;
        if (collectionCalls === 1) {
          return createFetchResponse(buildCollectionXml([{ objectId: 101, own: true, rating: 8 }]));
        }
        return new Promise<Response>((resolve) => {
          resolveRefresh = resolve;
        });
      }
      if (url.includes('/thing?id=101')) {
        return createFetchResponse(buildThingXml([{ id: 101, name: 'Initial Game' }]));
      }
      throw new Error(`Unexpected URL: ${url}`);
    });

    setUrlSearch('u=alice');
    render(<App />);
    expect(await screen.findByText('Initial Game')).toBeInTheDocument();

    const refreshButton = screen.getByRole('button', { name: /refresh from bgg/i });
    fireEvent.click(refreshButton);

    // Inline spinner appears inside a fixed 24x24 wrapper in Refresh button, full-screen LoadingOverlay stays hidden
    const spinner = await within(refreshButton).findByRole('progressbar');
    expect(spinner.parentElement).toHaveStyle({ width: '24px', height: '24px' });
    expect(screen.queryByRole('button', { name: /cancel/i })).not.toBeInTheDocument();

    // If BGG replies with HTTP 202 queued, escalate to full LoadingOverlay with Cancel
    resolveRefresh(createFetchResponse(BGG_QUEUED_XML, 202, 'Accepted'));
    expect(await screen.findByRole('button', { name: /cancel/i })).toBeInTheDocument();

    // Cancel cleanly exits loading state
    fireEvent.click(screen.getByRole('button', { name: /cancel/i }));
    await waitFor(() => {
      expect(screen.queryByRole('button', { name: /cancel/i })).not.toBeInTheDocument();
      expect(within(refreshButton).queryByRole('progressbar')).not.toBeInTheDocument();
    });
  });
});
