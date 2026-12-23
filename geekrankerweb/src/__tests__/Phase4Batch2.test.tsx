import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import App from '../App';
import {
  buildCollectionXml,
  buildGeekListXml,
  buildThingXml,
  createFetchResponse,
} from './fixtures/bggXml';
import { setUrlSearch } from './testUtils';

const setupUserCollectionMock = (games: Array<{ id: number; name: string; average?: number; rating?: number }>) => {
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
    const url = String(input);
    if (url.includes('/collection?username=alice')) {
      return createFetchResponse(
        buildCollectionXml(
          games.map((g) => ({
            objectId: g.id,
            own: true,
            rating: g.rating ?? 8,
          })),
        ),
      );
    }
    if (url.includes('/thing?id=')) {
      return createFetchResponse(
        buildThingXml(
          games.map((g) => ({
            id: g.id,
            name: g.name,
            average: g.average ?? 7.5,
          })),
        ),
      );
    }
    throw new Error(`Unexpected URL: ${url}`);
  });
};

describe('Phase 4 Batch 2 power-user UX features', () => {
  describe('UX-13: Show all settings toggle in Settings drawer', () => {
    it('reveals Advanced controls on By Username tab and allows hiding GR Index', async () => {
      setupUserCollectionMock([
        { id: 1, name: 'Brass: Birmingham', average: 8.6, rating: 9 },
        { id: 2, name: 'Gloomhaven', average: 8.5, rating: 8 },
      ]);
      setUrlSearch('u=alice');
      render(<App />);

      await waitFor(() => {
        expect(screen.getByText('Brass: Birmingham')).toBeInTheDocument();
      });

      expect(screen.getByText('GR Index')).toBeInTheDocument();

      fireEvent.click(screen.getByRole('button', { name: /open settings/i }));
      const drawer = screen.getByRole('presentation');

      expect(within(drawer).getByText('Settings')).toBeInTheDocument();
      expect(within(drawer).getByText('All')).toBeInTheDocument();
      expect(within(drawer).getByText('Columns')).toBeInTheDocument();
      expect(within(drawer).queryByLabelText('Base Games')).not.toBeInTheDocument();
      expect(within(drawer).queryByRole('button', { name: /clear cache/i })).not.toBeInTheDocument();

      fireEvent.click(within(drawer).getByLabelText('Show all settings'));

      expect(within(drawer).getByLabelText('Base Games')).toBeInTheDocument();
      expect(within(drawer).getByLabelText('Expansions')).toBeInTheDocument();
      expect(within(drawer).getByRole('button', { name: /clear cache/i })).toBeInTheDocument();

      fireEvent.click(within(drawer).getByLabelText('GR Index'));
      fireEvent.keyDown(drawer, { key: 'Escape' });

      await waitFor(() => {
        expect(screen.queryByText('GR Index')).not.toBeInTheDocument();
      });
      expect(window.location.search).toContain('sgi=0');
    });
  });

  describe('UX-04: quick title search bar', () => {
    it('filters visible rows by title, preserves ranks, shows count, and clears cleanly', async () => {
      setupUserCollectionMock([
        { id: 1, name: 'Brass: Birmingham', average: 9.0, rating: 9 },
        { id: 2, name: 'Gloomhaven', average: 7.0, rating: 7 },
        { id: 3, name: 'Wingspan', average: 8.0, rating: 8 },
      ]);
      setUrlSearch('u=alice&sort=player-rating&sd=desc');
      render(<App />);

      await waitFor(() => {
        expect(screen.getByText('Brass: Birmingham')).toBeInTheDocument();
        expect(screen.getByText('Wingspan')).toBeInTheDocument();
        expect(screen.getByText('Gloomhaven')).toBeInTheDocument();
      });

      expect(screen.getByText('Showing 3 of 3')).toBeInTheDocument();
      const searchInput = screen.getByPlaceholderText('Find game...');
      fireEvent.change(searchInput, { target: { value: 'gloom' } });

      expect(screen.getByText('Gloomhaven')).toBeInTheDocument();
      expect(screen.queryByText('Brass: Birmingham')).not.toBeInTheDocument();
      expect(screen.queryByText('Wingspan')).not.toBeInTheDocument();
      expect(screen.getByText('Showing 1 of 3')).toBeInTheDocument();
      // Rank #3 from full list is preserved (not renumbered to #1)
      expect(screen.getAllByText('#3').length).toBeGreaterThanOrEqual(1);

      // Punctuation-tolerant search matches titles with colons
      fireEvent.change(searchInput, { target: { value: 'brass b' } });
      expect(screen.getByText('Brass: Birmingham')).toBeInTheDocument();
      expect(screen.queryByText('Gloomhaven')).not.toBeInTheDocument();
      expect(screen.getByText('Showing 1 of 3')).toBeInTheDocument();

      // Empty search state offers Clear search button
      fireEvent.change(searchInput, { target: { value: 'zzzzz' } });
      const emptyMessage = screen.getByText(/no games match your current filters/i);
      expect(emptyMessage).toBeInTheDocument();
      fireEvent.click(within(emptyMessage.parentElement!).getByRole('button', { name: /clear search/i }));

      expect(screen.getByText('Brass: Birmingham')).toBeInTheDocument();
      expect(screen.getByText('Wingspan')).toBeInTheDocument();
      expect(screen.getByText('Gloomhaven')).toBeInTheDocument();
    });
  });

  describe('FEAT-06: hide and restore specific games on any list', () => {
    it('hides games on Username tab, syncs ?hide=, re-ranks remaining games, and restores all', async () => {
      setupUserCollectionMock([
        { id: 1, name: 'Top Game', average: 9.0, rating: 9 },
        { id: 2, name: 'Second Game', average: 8.0, rating: 8 },
      ]);
      setUrlSearch('u=alice&sort=player-rating&sd=desc');
      render(<App />);

      await waitFor(() => {
        expect(screen.getByText('Top Game')).toBeInTheDocument();
        expect(screen.getByText('Second Game')).toBeInTheDocument();
      });

      fireEvent.click(screen.getByRole('button', { name: 'Hide Top Game' }));

      await waitFor(() => {
        expect(screen.queryByText('Top Game')).not.toBeInTheDocument();
        expect(screen.getByText('Second Game')).toBeInTheDocument();
      });
      expect(window.location.search).toContain('hide=1');
      expect(screen.getByRole('button', { name: /1 hidden · show all/i })).toBeInTheDocument();
      expect(screen.getByText('Hid "Top Game"')).toBeInTheDocument();
      // Second Game should now be ranked #1
      expect(screen.getAllByText('#1').length).toBeGreaterThanOrEqual(1);

      // Undo snackbar restores just that hidden game
      fireEvent.click(screen.getByRole('button', { name: 'UNDO' }));
      await waitFor(() => {
        expect(screen.getByText('Top Game')).toBeInTheDocument();
      });
      expect(window.location.search).not.toContain('hide=');

      // Hide again and restore via toolbar Show all button
      fireEvent.click(screen.getByRole('button', { name: 'Hide Top Game' }));
      await waitFor(() => {
        expect(screen.queryByText('Top Game')).not.toBeInTheDocument();
      });
      fireEvent.click(screen.getByRole('button', { name: /1 hidden · show all/i }));

      await waitFor(() => {
        expect(screen.getByText('Top Game')).toBeInTheDocument();
      });
      expect(window.location.search).not.toContain('hide=');
    });

    it('hides games on GeekList tab as well', async () => {
      vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
        const url = String(input);
        if (url.includes('/geeklist/292379')) {
          return createFetchResponse(buildGeekListXml(292379, 'Best List', [{ objectId: 10 }, { objectId: 20 }]));
        }
        if (url.includes('/thing?id=')) {
          return createFetchResponse(buildThingXml([{ id: 10, name: 'List Alpha' }, { id: 20, name: 'List Beta' }]));
        }
        throw new Error(`Unexpected URL: ${url}`);
      });

      setUrlSearch('tab=geeklist&gl=292379');
      render(<App />);

      await waitFor(() => {
        expect(screen.getByText('List Alpha')).toBeInTheDocument();
        expect(screen.getByText('List Beta')).toBeInTheDocument();
      });

      fireEvent.click(screen.getByRole('button', { name: 'Hide List Alpha' }));
      await waitFor(() => {
        expect(screen.queryByText('List Alpha')).not.toBeInTheDocument();
        expect(screen.getByText('List Beta')).toBeInTheDocument();
      });
      expect(window.location.search).toContain('hide=10');
    });
  });

  describe('UX-03 & UX-10: Game Detail drawer with GR Index breakdown and player-count polls', () => {
    it('adds a GR Index breakdown title tooltip and opens detail drawer with factor and poll breakdowns', async () => {
      vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
        const url = String(input);
        if (url.includes('/collection?username=alice')) {
          return createFetchResponse(buildCollectionXml([{ objectId: 174430, own: true, rating: 9, numPlays: 5 }]));
        }
        if (url.includes('/thing?id=174430')) {
          return createFetchResponse(
            buildThingXml([
              {
                id: 174430,
                name: 'Gloomhaven',
                average: 8.6,
                bayesAverage: 8.3,
                averageWeight: 3.9,
                minPlayTime: 60,
                maxPlayTime: 120,
                yearPublished: 2017,
                playerCountPolls: [
                  { numPlayers: '2', best: 8, recommended: 2, notRecommended: 0 },
                  { numPlayers: '3', best: 5, recommended: 4, notRecommended: 1 },
                ],
              },
            ]),
          );
        }
        throw new Error(`Unexpected URL: ${url}`);
      });

      setUrlSearch('u=alice');
      render(<App />);

      await waitFor(() => {
        expect(screen.getByText('Gloomhaven')).toBeInTheDocument();
      });

      // Click GR Index cell to open breakdown Popover table (UX-03)
      fireEvent.click(screen.getByRole('button', { name: 'GR Index breakdown for Gloomhaven' }));
      const popoverTable = await screen.findByRole('table');
      expect(within(popoverTable).getByText('User Rating')).toBeInTheDocument();
      expect(within(popoverTable).getByText('Avg. Player Rating')).toBeInTheDocument();
      expect(within(popoverTable).getByText('Player Count')).toBeInTheDocument();
      expect(within(popoverTable).getByText('9.00')).toBeInTheDocument();

      // Open Game Detail drawer via Popover button (UX-10)
      fireEvent.click(screen.getByRole('button', { name: /game details →/i }));
      const dialog = await screen.findByRole('dialog', { name: 'Details for Gloomhaven' });

      expect(within(dialog).getByText(/GR Index Breakdown/i)).toBeInTheDocument();
      expect(within(dialog).getByText('User Rating')).toBeInTheDocument();
      expect(within(dialog).getByText('Avg. Player Rating')).toBeInTheDocument();
      expect(within(dialog).getByText('Player Count')).toBeInTheDocument();
      expect(within(dialog).getByLabelText('2p vote distribution')).toBeInTheDocument();
      expect(within(dialog).getByText(/Best 80% \(8\)/i)).toBeInTheDocument();
      expect(within(dialog).getByText(/Rec 20% \(2\)/i)).toBeInTheDocument();
      expect(within(dialog).getByText(/Best 50% \(5\)/i)).toBeInTheDocument();
      expect(within(dialog).getByRole('link', { name: /open on bgg/i })).toHaveAttribute('target', '_blank');

      // Hide from inside drawer closes drawer and hides game
      fireEvent.click(within(dialog).getByRole('button', { name: /hide from list/i }));
      await waitFor(() => {
        expect(screen.queryByRole('dialog', { name: 'Details for Gloomhaven' })).not.toBeInTheDocument();
        expect(screen.queryByText('Gloomhaven')).not.toBeInTheDocument();
      });
      expect(window.location.search).toContain('hide=174430');
    });
  });
});
