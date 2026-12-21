import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import App from '../App';
import {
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
});
