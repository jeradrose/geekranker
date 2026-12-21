import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import App from '../App';
import {
  BGG_QUEUED_XML,
  buildCollectionXml,
  buildThingXml,
  createFetchResponse,
} from './fixtures/bggXml';
import { setUrlSearch } from './testUtils';

afterEach(() => {
  vi.useRealTimers();
});

const mockUsersAndGames = (
  collections: Record<string, Array<{ objectId: number; own?: boolean; rating: number | 'N/A' }>>,
  games: Array<{ id: number; name: string; average?: number; omitPoll?: boolean }>,
) => {
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
    const url = String(input);
    for (const [username, items] of Object.entries(collections)) {
      if (url.includes(`/collection?username=${username}`)) {
        return createFetchResponse(buildCollectionXml(items));
      }
    }
    if (url.includes('/thing?id=')) {
      const match = url.match(/id=([^&]+)/);
      const requested = (match?.[1] ?? '').split(',').filter(Boolean).map(Number);
      return createFetchResponse(buildThingXml(games.filter((g) => requested.includes(g.id))));
    }
    throw new Error(`Unexpected URL: ${url}`);
  });
};

describe('Phase 3 features', () => {
  describe('FEAT-01: auto-hide unrated User Rating', () => {
    it('auto-hides User Rating column, excludes it from GR Index, and shows snackbar when 0% rated', async () => {
      mockUsersAndGames(
        {
          alice: [
            { objectId: 1, own: true, rating: 'N/A' },
            { objectId: 2, own: true, rating: 'N/A' },
          ],
        },
        [
          { id: 1, name: 'Unrated One', average: 8.0, omitPoll: true },
          { id: 2, name: 'Unrated Two', average: 6.0, omitPoll: true },
        ],
      );

      setUrlSearch('u=alice');
      render(<App />);

      await waitFor(() => {
        expect(screen.getByText('Unrated One')).toBeInTheDocument();
      });

      expect(screen.queryByText('ALICE')).not.toBeInTheDocument();
      expect(screen.getByText(/user rating hidden and excluded from gr index/i)).toBeInTheDocument();
      // GR Index should be non-zero (only Average Rating = 8.0 scored when no playerCount polls exist -> mean of 8 and 0 = 4.00)
      expect(screen.getByText('4.00')).toBeInTheDocument();
    });

    it('auto-hides when fewer than 10% of games are rated (1/11) and keeps visible at >=10% (1/10)', async () => {
      const elevenItems = Array.from({ length: 11 }, (_, i) => ({
        objectId: i + 1,
        own: true,
        rating: i === 0 ? 9 : ('N/A' as const),
      }));
      const elevenGames = Array.from({ length: 11 }, (_, i) => ({
        id: i + 1,
        name: `Game ${i + 1}`,
        average: 7.5,
      }));

      mockUsersAndGames({ sparse: elevenItems }, elevenGames);
      setUrlSearch('u=sparse');
      const { unmount } = render(<App />);

      await waitFor(() => {
        expect(screen.getByText('Game 1')).toBeInTheDocument();
      });
      expect(screen.queryByText('SPARSE')).not.toBeInTheDocument();
      expect(screen.getByText(/fewer than 10% of games rated/i)).toBeInTheDocument();
      unmount();

      mockUsersAndGames({ tenpct: elevenItems.slice(0, 10) }, elevenGames.slice(0, 10));
      setUrlSearch('u=tenpct');
      render(<App />);

      await waitFor(() => {
        expect(screen.getByText('Game 1')).toBeInTheDocument();
      });
      expect(screen.getByText('TENPCT')).toBeInTheDocument();
    });

    it('respects explicit sur=1 and scur=1 URL overrides even when 0% rated', async () => {
      mockUsersAndGames(
        {
          alice: [{ objectId: 1, own: true, rating: 'N/A' }],
        },
        [{ id: 1, name: 'Unrated One', average: 8.0 }],
      );

      setUrlSearch('u=alice&sur=1&scur=1');
      render(<App />);

      await waitFor(() => {
        expect(screen.getByText('Unrated One')).toBeInTheDocument();
      });

      expect(screen.getByText('ALICE')).toBeInTheDocument();
      expect(screen.queryByText(/user rating hidden and excluded/i)).not.toBeInTheDocument();
    });

    it('restores User Rating column and scoring when switching from an unrated user to a rated user', async () => {
      mockUsersAndGames(
        {
          unrated: [{ objectId: 1, own: true, rating: 'N/A' }],
          rated: [{ objectId: 2, own: true, rating: 9 }],
        },
        [
          { id: 1, name: 'Unrated Game', average: 7.0 },
          { id: 2, name: 'Rated Game', average: 8.0 },
        ],
      );

      setUrlSearch('u=unrated');
      render(<App />);

      await waitFor(() => {
        expect(screen.getByText('Unrated Game')).toBeInTheDocument();
      });
      expect(screen.queryByText('UNRATED')).not.toBeInTheDocument();

      const input = screen.getByPlaceholderText('BGG Username(s)');
      fireEvent.change(input, { target: { value: 'rated' } });
      fireEvent.click(screen.getByRole('button', { name: /load games/i }));

      await waitFor(() => {
        expect(screen.getByText('Rated Game')).toBeInTheDocument();
        expect(screen.getByText('RATED')).toBeInTheDocument();
      });
    });
  });

  describe('FEAT-03: saved username pre-population (no auto-load)', () => {
    it('saves loaded username(s) to localStorage', async () => {
      mockUsersAndGames(
        { alice: [{ objectId: 1, own: true, rating: 8 }] },
        [{ id: 1, name: 'Alice Game', average: 8.0 }],
      );

      render(<App />);
      fireEvent.change(screen.getByPlaceholderText('BGG Username(s)'), { target: { value: 'alice' } });
      fireEvent.click(screen.getByRole('button', { name: /load games/i }));

      await waitFor(() => {
        expect(screen.getByText('Alice Game')).toBeInTheDocument();
      });

      expect(localStorage.getItem('savedUsernames')).toBe('alice');
    });

    it('pre-populates saved username on visit without auto-loading until Load Games is clicked', async () => {
      localStorage.setItem('savedUsernames', 'alice');
      const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
        const url = String(input);
        if (url.includes('/collection?username=alice')) {
          return createFetchResponse(buildCollectionXml([{ objectId: 1, own: true, rating: 8 }]));
        }
        if (url.includes('/thing?id=1')) {
          return createFetchResponse(buildThingXml([{ id: 1, name: 'Alice Game', average: 8.0 }]));
        }
        throw new Error(`Unexpected URL: ${url}`);
      });

      render(
        <React.StrictMode>
          <App />
        </React.StrictMode>,
      );

      expect(screen.getByPlaceholderText('BGG Username(s)')).toHaveValue('alice');
      expect(localStorage.getItem('savedUsernames')).toBe('alice');
      expect(screen.getByText(/welcome to geek ranker/i)).toBeInTheDocument();
      expect(fetchSpy).not.toHaveBeenCalled();

      fireEvent.click(screen.getByRole('button', { name: /load games/i }));

      await waitFor(() => {
        expect(screen.getByText('Alice Game')).toBeInTheDocument();
      });
      expect(fetchSpy).toHaveBeenCalled();
    });

    it('prefers ?u= URL param over savedUsernames and updates savedUsernames', async () => {
      localStorage.setItem('savedUsernames', 'alice');
      mockUsersAndGames(
        { bob: [{ objectId: 2, own: true, rating: 9 }] },
        [{ id: 2, name: 'Bob Game', average: 8.5 }],
      );

      setUrlSearch('u=bob');
      render(<App />);

      expect(screen.getByPlaceholderText('BGG Username(s)')).toHaveValue('bob');
      await waitFor(() => {
        expect(screen.getByText('Bob Game')).toBeInTheDocument();
      });
      expect(localStorage.getItem('savedUsernames')).toBe('bob');
    });

    it('removes savedUsernames when the user clears the username input', () => {
      localStorage.setItem('savedUsernames', 'alice');
      render(<App />);

      const input = screen.getByPlaceholderText('BGG Username(s)');
      expect(input).toHaveValue('alice');

      fireEvent.change(input, { target: { value: '' } });
      expect(localStorage.getItem('savedUsernames')).toBeNull();
    });
  });

  describe('UX-02: ascending/descending column sort toggle', () => {
    const getRenderedGameNames = (): string[] =>
      Array.from(document.querySelectorAll('a[href*="boardgamegeek.com/boardgame/"]')).map(
        (link) => link.textContent?.trim() ?? '',
      );

    it('toggles sort direction on repeated header clicks and syncs sd query param', async () => {
      vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
        const url = String(input);
        if (url.includes('/collection?username=alice')) {
          return createFetchResponse(
            buildCollectionXml([
              { objectId: 1, own: true, rating: 8 },
              { objectId: 2, own: true, rating: 7 },
              { objectId: 3, own: true, rating: 9 },
            ]),
          );
        }
        if (url.includes('/thing?id=')) {
          return createFetchResponse(
            buildThingXml([
              { id: 1, name: 'Bravo', average: 8.0, minPlayTime: 30, maxPlayTime: 60 },
              { id: 2, name: 'Alpha', average: 6.5, minPlayTime: 15, maxPlayTime: 30 },
              { id: 3, name: 'Charlie', average: 9.0, minPlayTime: 90, maxPlayTime: 120 },
            ]),
          );
        }
        throw new Error(`Unexpected URL: ${url}`);
      });

      setUrlSearch('u=alice');
      render(<App />);

      await waitFor(() => {
        expect(screen.getByText('Bravo')).toBeInTheDocument();
      });

      fireEvent.click(screen.getByText('Average Rating'));
      expect(getRenderedGameNames()).toEqual(['Charlie', 'Bravo', 'Alpha']);
      expect(window.location.search).not.toContain('sd=');

      fireEvent.click(screen.getByText('Average Rating'));
      expect(getRenderedGameNames()).toEqual(['Alpha', 'Bravo', 'Charlie']);
      expect(window.location.search).toContain('sd=asc');

      fireEvent.click(screen.getByText('Game'));
      expect(getRenderedGameNames()).toEqual(['Alpha', 'Bravo', 'Charlie']);
      expect(window.location.search).not.toContain('sd=');

      fireEvent.click(screen.getByText('Game'));
      expect(getRenderedGameNames()).toEqual(['Charlie', 'Bravo', 'Alpha']);
      expect(window.location.search).toContain('sd=desc');
    });

    it('honors sort=time&sd=asc from URL query params', async () => {
      vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
        const url = String(input);
        if (url.includes('/collection?username=alice')) {
          return createFetchResponse(
            buildCollectionXml([
              { objectId: 1, own: true, rating: 8 },
              { objectId: 2, own: true, rating: 7 },
              { objectId: 3, own: true, rating: 9 },
            ]),
          );
        }
        if (url.includes('/thing?id=')) {
          return createFetchResponse(
            buildThingXml([
              { id: 1, name: 'Medium', minPlayTime: 30, maxPlayTime: 60 },
              { id: 2, name: 'Short', minPlayTime: 15, maxPlayTime: 30 },
              { id: 3, name: 'Long', minPlayTime: 90, maxPlayTime: 120 },
            ]),
          );
        }
        throw new Error(`Unexpected URL: ${url}`);
      });

      setUrlSearch('u=alice&sort=time&sd=asc');
      render(<App />);

      await waitFor(() => {
        expect(screen.getByText('Short')).toBeInTheDocument();
      });

      expect(getRenderedGameNames()).toEqual(['Short', 'Medium', 'Long']);
    });
  });

  describe('UX-09: queued BGG status text and cancel button', () => {
    it('shows queued retry attempt text during HTTP 202 wait and clears it once 200 succeeds', async () => {
      vi.useFakeTimers();
      let collectionCalls = 0;

      vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
        const url = String(input);
        if (url.includes('/collection?username=alice')) {
          collectionCalls++;
          if (collectionCalls === 1) {
            return createFetchResponse(BGG_QUEUED_XML, 202, 'Accepted');
          }
          return createFetchResponse(buildCollectionXml([{ objectId: 174430, own: true, rating: 9 }]));
        }
        if (url.includes('/thing?id=174430')) {
          return createFetchResponse(buildThingXml([{ id: 174430, name: 'Gloomhaven' }]));
        }
        throw new Error(`Unexpected URL: ${url}`);
      });

      setUrlSearch('u=alice');
      render(<App />);

      await vi.advanceTimersByTimeAsync(100);
      expect(screen.getByText(/queued at bgg — waiting for response \(attempt 1\/10\)\.\.\./i)).toBeInTheDocument();

      await vi.advanceTimersByTimeAsync(5000);
      expect(screen.getByText('Gloomhaven')).toBeInTheDocument();
      expect(screen.queryByText(/queued at bgg/i)).not.toBeInTheDocument();
    });

    it('cancels an active fetch, hides the overlay, re-enables Load Games, and ignores late responses', async () => {
      let aliceSignal: AbortSignal | undefined;
      let resolveAlice!: (response: Response) => void;

      vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
        const url = String(input);
        if (url.includes('/collection?username=alice')) {
          aliceSignal = init?.signal ?? undefined;
          return await new Promise<Response>((resolve) => {
            resolveAlice = resolve;
          });
        }
        if (url.includes('/thing?id=174430')) {
          return createFetchResponse(buildThingXml([{ id: 174430, name: 'Late Game' }]));
        }
        throw new Error(`Unexpected URL: ${url}`);
      });

      setUrlSearch('u=alice');
      render(<App />);

      await waitFor(() => {
        expect(aliceSignal).toBeDefined();
      });

      fireEvent.click(screen.getByRole('button', { name: /^cancel$/i }));

      expect(aliceSignal?.aborted).toBe(true);
      expect(screen.queryByText(/loading users/i)).not.toBeInTheDocument();
      expect(screen.getByRole('button', { name: /^load games$/i })).toBeEnabled();
      expect(screen.getByText(/loading cancelled\./i)).toBeInTheDocument();

      resolveAlice(createFetchResponse(buildCollectionXml([{ objectId: 174430, own: true, rating: 9 }])));
      await Promise.resolve();
      await new Promise((r) => setTimeout(r, 20));

      expect(screen.queryByText('Late Game')).not.toBeInTheDocument();
    });
  });
});
