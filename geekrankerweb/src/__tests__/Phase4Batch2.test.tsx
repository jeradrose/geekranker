import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import App from '../App';
import {
  buildCollectionXml,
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
});
