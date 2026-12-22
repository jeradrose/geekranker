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

  describe('UX-01: clickable 1-10 player-count chips and independent scoring toggles', () => {
    const setupPlayerCountMocks = () => {
      vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
        const url = String(input);
        if (url.includes('/collection?username=alice')) {
          return createFetchResponse(buildCollectionXml([{ objectId: 1, own: true, rating: 8 }]));
        }
        if (url.includes('/thing?id=1')) {
          return createFetchResponse(
            buildThingXml([
              {
                id: 1,
                name: 'Versatile Game',
                average: 8.0,
                playerCountPolls: [
                  { numPlayers: '2', best: 10, recommended: 0, notRecommended: 0 },
                  { numPlayers: '3', best: 0, recommended: 0, notRecommended: 10 },
                  { numPlayers: '4', best: 6, recommended: 0, notRecommended: 4 },
                  { numPlayers: '5', best: 8, recommended: 2, notRecommended: 0 },
                ],
              },
            ]),
          );
        }
        throw new Error(`Unexpected URL: ${url}`);
      });
    };

    it('adds/removes visible player-count columns using clickable chips and supports legacy ?pc=2+4 URLs', async () => {
      setupPlayerCountMocks();
      setUrlSearch('u=alice&pc=2+4');
      render(<App />);

      await waitFor(() => {
        expect(screen.getByText('Versatile Game')).toBeInTheDocument();
      });

      expect(screen.getByText('2-Player')).toBeInTheDocument();
      expect(screen.getByText('3-Player')).toBeInTheDocument();
      expect(screen.getByText('4-Player')).toBeInTheDocument();
      expect(screen.queryByText('5-Player')).not.toBeInTheDocument();

      fireEvent.click(screen.getByRole('button', { name: /open settings/i }));
      const drawer = screen.getByRole('presentation');
      fireEvent.click(within(drawer).getByRole('button', { name: 'Column 5 player' }));
      fireEvent.click(within(drawer).getByRole('button', { name: 'Column 3 player' }));

      await waitFor(() => {
        expect(screen.getByText('5-Player')).toBeInTheDocument();
        expect(screen.queryByText('3-Player')).not.toBeInTheDocument();
      });
      expect(window.location.search).toContain('pc=2%2C4%2C5');
    });

    it('toggles individual player-count header meeples independently and syncs scpcs URL param', async () => {
      setupPlayerCountMocks();
      setUrlSearch('u=alice&pc=2+4&scur=0&scpr=0');
      render(<App />);

      await waitFor(() => {
        expect(screen.getByText('Versatile Game')).toBeInTheDocument();
      });

      const threePlayerHeader = screen.getByText('3-Player').parentElement!;
      const threePlayerMeeple = within(threePlayerHeader).getByRole('img', { name: 'Included in the GR Index' });
      fireEvent.click(threePlayerMeeple);

      await waitFor(() => {
        expect(within(threePlayerHeader).getByRole('img', { name: 'Excluded from the GR Index' })).toBeInTheDocument();
        expect(window.location.search).toContain('scpcs=2%2C4');
      });

      const twoPlayerHeader = screen.getByText('2-Player').parentElement!;
      expect(within(twoPlayerHeader).getByRole('img', { name: 'Included in the GR Index' })).toBeInTheDocument();
    });
  });

  describe('Filter performance and URL sync regressions', () => {
    it('keeps loaded games visible without flashing intro cards on status filter toggle and skips unchanged replaceState calls', async () => {
      vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
        const url = String(input);
        if (url.includes('/collection?username=alice')) {
          return createFetchResponse(
            buildCollectionXml([
              { objectId: 1, own: true, rating: 8 },
              { objectId: 2, own: false, wantToPlay: true, rating: 7 },
            ]),
          );
        }
        if (url.includes('/thing?id=')) {
          return createFetchResponse(
            buildThingXml([
              { id: 1, name: 'Owned Game', average: 7.5 },
              { id: 2, name: 'WTP Game', average: 7.2 },
            ]),
          );
        }
        throw new Error(`Unexpected URL: ${url}`);
      });

      const replaceStateSpy = vi.spyOn(window.history, 'replaceState');
      setUrlSearch('u=alice');
      render(<App />);

      await waitFor(() => {
        expect(screen.getByText('Owned Game')).toBeInTheDocument();
      });

      const callsAfterLoad = replaceStateSpy.mock.calls.length;

      // Typing in the username input does not change URL query params and should not call replaceState.
      const input = screen.getByPlaceholderText('BGG Username(s)');
      fireEvent.change(input, { target: { value: 'alice typing' } });
      expect(replaceStateSpy.mock.calls.length).toBe(callsAfterLoad);

      // Toggling Want to Play updates visible games without flashing the Welcome intro cards.
      fireEvent.click(screen.getByRole('button', { name: /open settings/i }));
      const drawer = screen.getByRole('presentation');
      fireEvent.click(within(drawer).getByLabelText('Want to Play'));

      expect(screen.queryByText(/welcome to geek ranker/i)).not.toBeInTheDocument();

      await waitFor(() => {
        expect(screen.getByText('Owned Game')).toBeInTheDocument();
        expect(screen.getByText('WTP Game')).toBeInTheDocument();
      });
      expect(screen.queryByText(/welcome to geek ranker/i)).not.toBeInTheDocument();
      expect(window.location.search).toContain('wtp=1');
    });
  });
});
