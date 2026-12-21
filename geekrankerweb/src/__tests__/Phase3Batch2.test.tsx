import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import App from '../App';
import { getUsers } from '../GrApi';
import {
  buildCollectionXml,
  buildGeekListXml,
  buildThingXml,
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

const getRenderedGameNames = (): string[] =>
  Array.from(document.querySelectorAll('a[href*="boardgamegeek.com/boardgame/"]')).map(
    (link) => link.textContent?.trim() ?? '',
  );

describe('Phase 3 Batch 2 features', () => {
  describe('FEAT-04: collection status filters and compact Status / Plays columns', () => {
    it('parses all BGG status flags and numplays and refreshes legacy caches missing isWantToPlay', async () => {
      localStorage.setItem(
        'user-alice',
        JSON.stringify([
          {
            username: 'alice',
            gameId: 1,
            isOwned: true,
            isWishlisted: false,
            rating: 8,
            cacheDate: new Date().toISOString(),
            accessDate: new Date().toISOString(),
          },
        ]),
      );

      const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
        createFetchResponse(
          buildCollectionXml([
            {
              objectId: 1,
              own: true,
              wantToPlay: true,
              preordered: false,
              forTrade: true,
              wantToBuy: false,
              wantInTrade: false,
              prevOwned: false,
              rating: 9,
              numPlays: 12,
            },
          ]),
        ),
      );

      const stats = await getUsers(['alice'], [], {}, vi.fn());
      expect(fetchSpy).toHaveBeenCalledTimes(1);
      expect(stats[0]).toMatchObject({
        username: 'alice',
        gameId: 1,
        isOwned: true,
        isWantToPlay: true,
        isForTrade: true,
        isPreordered: false,
        numPlays: 12,
        rating: 9,
      });
    });

    it('filters by Want to Play and Preordered statuses and renders compact Status & Plays columns with sorting and CSV export', async () => {
      vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
        const url = String(input);
        if (url.includes('/collection?username=alice')) {
          return createFetchResponse(
            buildCollectionXml([
              { objectId: 1, own: true, wantToPlay: true, rating: 8, numPlays: 5 },
              { objectId: 2, own: false, preordered: true, rating: 'N/A', numPlays: 0 },
              { objectId: 3, own: false, forTrade: true, rating: 'N/A', numPlays: 14 },
            ]),
          );
        }
        if (url.includes('/collection?username=bob')) {
          return createFetchResponse(
            buildCollectionXml([
              { objectId: 1, own: true, wantToPlay: true, rating: 9, numPlays: 3 },
            ]),
          );
        }
        if (url.includes('/thing?id=')) {
          const match = url.match(/id=([^&]+)/);
          const ids = (match?.[1] ?? '').split(',').filter(Boolean).map(Number);
          return createFetchResponse(
            buildThingXml(
              [
                { id: 1, name: 'Group Hit', average: 8.2 },
                { id: 2, name: 'Coming Soon', average: 7.5 },
                { id: 3, name: 'Trade Bait', average: 6.8 },
              ].filter((g) => ids.includes(g.id)),
            ),
          );
        }
        throw new Error(`Unexpected URL: ${url}`);
      });

      let capturedBlob: Blob | undefined;
      Object.defineProperty(URL, 'createObjectURL', {
        value: vi.fn((obj: Blob | MediaSource) => {
          capturedBlob = obj as Blob;
          return 'blob:mock-csv';
        }),
        writable: true,
        configurable: true,
      });
      Object.defineProperty(URL, 'revokeObjectURL', {
        value: vi.fn(),
        writable: true,
        configurable: true,
      });
      vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

      setUrlSearch('u=alice+bob&own=1&wtp=1&pre=1&ft=1&sst=1&spl=1');
      render(<App />);

      await waitFor(() => {
        expect(screen.getByText('Group Hit')).toBeInTheDocument();
        expect(screen.getByText('Coming Soon')).toBeInTheDocument();
        expect(screen.getByText('Trade Bait')).toBeInTheDocument();
      });

      // Multi-user compact status badges
      expect(screen.getByText('Own (2)')).toBeInTheDocument();
      expect(screen.getByText('WTP (2)')).toBeInTheDocument();
      expect(screen.getByText('Pre (1)')).toBeInTheDocument();
      expect(screen.getByText('Trade (1)')).toBeInTheDocument();

      // Summed plays: Group Hit = 5 + 3 = 8, Trade Bait = 14
      expect(screen.getByText('8')).toBeInTheDocument();
      expect(screen.getByText('14')).toBeInTheDocument();

      // Sort by Plays descending -> Trade Bait (14), Group Hit (8), Coming Soon (0)
      fireEvent.click(screen.getByText('Plays'));
      expect(getRenderedGameNames()).toEqual(['Trade Bait', 'Group Hit', 'Coming Soon']);

      // Sort by Status descending -> Group Hit (WTP + Own x2) first
      fireEvent.click(screen.getByText('Status'));
      expect(getRenderedGameNames()[0]).toBe('Group Hit');

      // Export CSV includes Status and Plays columns
      fireEvent.click(screen.getByRole('button', { name: /download csv/i }));
      const csv = await readBlobText(capturedBlob!);
      expect(csv).toContain(',Status,Plays,');
      expect(csv).toContain('"Owned (alice, bob); Want to Play (alice, bob)",8');
    });

    it('exposes new status filters and Status/Plays column switches in Settings drawer', async () => {
      vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
        const url = String(input);
        if (url.includes('/collection?username=alice')) {
          return createFetchResponse(buildCollectionXml([{ objectId: 1, own: true, wantToPlay: true, numPlays: 7 }]));
        }
        if (url.includes('/thing?id=')) {
          return createFetchResponse(buildThingXml([{ id: 1, name: 'Test Game' }]));
        }
        throw new Error(`Unexpected URL: ${url}`);
      });

      setUrlSearch('u=alice');
      render(<App />);

      await waitFor(() => {
        expect(screen.getByText('Test Game')).toBeInTheDocument();
      });

      fireEvent.click(screen.getByRole('button', { name: /open settings/i }));
      const drawer = screen.getByRole('presentation');
      for (const label of ['Status', 'Plays', 'Want to Play', 'Want to Buy', 'Preordered', 'For Trade', 'Want in Trade', 'Prev. Owned']) {
        expect(within(drawer).getByLabelText(label)).toBeInTheDocument();
      }
    });
  });

  describe('FEAT-05: Match ANY (Union) vs Match ALL (Intersection) filter mode', () => {
    const setupIntersectMocks = () => {
      vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
        const url = String(input);
        if (url.includes('/collection?username=alice')) {
          return createFetchResponse(
            buildCollectionXml([
              { objectId: 1, own: true, rating: 8 },
              { objectId: 2, own: true, rating: 7 },
            ]),
          );
        }
        if (url.includes('/collection?username=bob')) {
          return createFetchResponse(
            buildCollectionXml([
              { objectId: 2, own: true, rating: 9 },
              { objectId: 3, own: true, rating: 6 },
            ]),
          );
        }
        if (url.includes('/geeklist/292379')) {
          return createFetchResponse(
            buildGeekListXml(292379, 'Shared List', [
              { objectId: 2 },
              { objectId: 4 },
            ]),
          );
        }
        if (url.includes('/thing?id=')) {
          const match = url.match(/id=([^&]+)/);
          const ids = (match?.[1] ?? '').split(',').filter(Boolean).map(Number);
          return createFetchResponse(
            buildThingXml(
              [
                { id: 1, name: 'Alice Only' },
                { id: 2, name: 'Shared All' },
                { id: 3, name: 'Bob Only' },
                { id: 4, name: 'GeekList Only' },
              ].filter((g) => ids.includes(g.id)),
            ),
          );
        }
        throw new Error(`Unexpected URL: ${url}`);
      });
    };

    it('intersects multiple users on By Username tab when match=all', async () => {
      setupIntersectMocks();
      setUrlSearch('u=alice+bob&match=all');
      render(<App />);

      await waitFor(() => {
        expect(screen.getByText('Shared All')).toBeInTheDocument();
      });

      expect(getRenderedGameNames()).toEqual(['Shared All']);
    });

    it('intersects users and GeekList on Advanced tab and toggles via Settings drawer', async () => {
      setupIntersectMocks();
      setUrlSearch('tab=advanced&u=alice+bob&gl=292379');
      render(<App />);

      await waitFor(() => {
        expect(screen.getByText('Alice Only')).toBeInTheDocument();
        expect(screen.getByText('Shared All')).toBeInTheDocument();
        expect(screen.getByText('Bob Only')).toBeInTheDocument();
        expect(screen.getByText('GeekList Only')).toBeInTheDocument();
      });

      fireEvent.click(screen.getByRole('button', { name: /open settings/i }));
      const drawer = screen.getByRole('presentation');
      fireEvent.click(within(drawer).getByLabelText('Match ALL (Intersection)'));

      await waitFor(() => {
        expect(getRenderedGameNames()).toEqual(['Shared All']);
      });
      expect(window.location.search).toContain('match=all');
    });

    it('shows a clear empty-filter message instead of intro cards when intersection yields 0 games', async () => {
      vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
        const url = String(input);
        if (url.includes('/collection?username=alice')) {
          return createFetchResponse(buildCollectionXml([{ objectId: 1, own: true }]));
        }
        if (url.includes('/geeklist/292379')) {
          return createFetchResponse(buildGeekListXml(292379, 'Other List', [{ objectId: 4 }]));
        }
        if (url.includes('/thing?id=')) {
          return createFetchResponse(buildThingXml([{ id: 1, name: 'Alice Only' }, { id: 4, name: 'GeekList Only' }]));
        }
        throw new Error(`Unexpected URL: ${url}`);
      });

      setUrlSearch('tab=advanced&u=alice&gl=292379&match=all');
      render(<App />);

      await waitFor(() => {
        expect(screen.getByText(/no games match your current filters/i)).toBeInTheDocument();
      });
      expect(screen.queryByText(/welcome to geek ranker/i)).not.toBeInTheDocument();
    });
  });
});
