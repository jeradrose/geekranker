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

interface SampleGame {
  id: number;
  name: string;
  average?: number;
  averageWeight?: number;
  minPlayTime?: number;
  maxPlayTime?: number;
  yearPublished?: number;
  rating?: number;
}

const sampleGames: SampleGame[] = [
  { id: 1, name: 'Light Old Game', average: 9.0, averageWeight: 1.5, minPlayTime: 20, maxPlayTime: 30, yearPublished: 2012, rating: 9 },
  { id: 2, name: 'Sweet Spot Game', average: 8.0, averageWeight: 2.8, minPlayTime: 45, maxPlayTime: 60, yearPublished: 2020, rating: 8 },
  { id: 3, name: 'Heavy New Game', average: 8.5, averageWeight: 4.2, minPlayTime: 120, maxPlayTime: 180, yearPublished: 2024, rating: 8 },
];

const setupUserMock = (games: SampleGame[] = sampleGames) => {
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
    const url = String(input);
    if (url.includes('/collection?username=alice')) {
      return createFetchResponse(
        buildCollectionXml(games.map((g) => ({ objectId: g.id, own: true, rating: g.rating ?? 8 }))),
      );
    }
    if (url.includes('/thing?id=')) {
      return createFetchResponse(
        buildThingXml(
          games.map((g) => ({
            id: g.id,
            name: g.name,
            average: g.average ?? 7.5,
            averageWeight: g.averageWeight ?? 2.5,
            minPlayTime: g.minPlayTime ?? 30,
            maxPlayTime: g.maxPlayTime ?? 60,
            yearPublished: g.yearPublished ?? 2020,
          })),
        ),
      );
    }
    throw new Error(`Unexpected URL: ${url}`);
  });
};

describe('Phase 4 Batch 3: FEAT-09 range filters', () => {
  it('filters by Weight, Playtime, and Year in Settings, re-ranks, syncs URL, and clears from toolbar', async () => {
    setupUserMock();
    setUrlSearch('u=alice&sort=player-rating&sd=desc');
    render(<App />);

    await waitFor(() => {
      expect(screen.getByText('Light Old Game')).toBeInTheDocument();
    });

    expect(screen.getByText('Showing 3 of 3')).toBeInTheDocument();
    expect(screen.getAllByText('#3').length).toBeGreaterThanOrEqual(1);

    fireEvent.click(screen.getByRole('button', { name: /open settings/i }));
    const drawer = screen.getByRole('presentation');

    fireEvent.change(within(drawer).getByLabelText('Min weight'), { target: { value: '2' } });
    fireEvent.change(within(drawer).getByLabelText('Max weight'), { target: { value: '3.5' } });
    fireEvent.change(within(drawer).getByLabelText('Min playtime'), { target: { value: '30' } });
    fireEvent.change(within(drawer).getByLabelText('Max playtime'), { target: { value: '90' } });
    fireEvent.change(within(drawer).getByLabelText('Min year'), { target: { value: '2018' } });
    fireEvent.change(within(drawer).getByLabelText('Max year'), { target: { value: '2022' } });
    fireEvent.keyDown(drawer, { key: 'Escape' });

    await waitFor(() => {
      expect(screen.getByText('Showing 1 of 1')).toBeInTheDocument();
    });
    expect(screen.getByText('Sweet Spot Game')).toBeInTheDocument();
    expect(screen.queryByText('Light Old Game')).not.toBeInTheDocument();
    expect(screen.queryByText('Heavy New Game')).not.toBeInTheDocument();

    // Re-ranked to #1 after filtering out higher-rated Light Old Game and Heavy New Game
    expect(screen.getAllByText('#1').length).toBeGreaterThanOrEqual(1);
    expect(screen.queryByText('#3')).not.toBeInTheDocument();

    const params = new URLSearchParams(window.location.search);
    expect(params.get('wmin')).toBe('2');
    expect(params.get('wmax')).toBe('3.5');
    expect(params.get('tmin')).toBe('30');
    expect(params.get('tmax')).toBe('90');
    expect(params.get('ymin')).toBe('2018');
    expect(params.get('ymax')).toBe('2022');

    // Clear individual range chips from toolbar
    expect(screen.getByRole('button', { name: 'Clear weight range filter' })).toHaveTextContent('Weight 2–3.5');
    expect(screen.getByRole('button', { name: 'Clear playtime range filter' })).toHaveTextContent('Time 30–90m');
    expect(screen.getByRole('button', { name: 'Clear year range filter' })).toHaveTextContent('Year 2018–2022');

    fireEvent.click(screen.getByRole('button', { name: 'Clear weight range filter' }));
    fireEvent.click(screen.getByRole('button', { name: 'Clear playtime range filter' }));
    fireEvent.click(screen.getByRole('button', { name: 'Clear year range filter' }));

    await waitFor(() => {
      expect(screen.getByText('Showing 3 of 3')).toBeInTheDocument();
    });
    expect(window.location.search).not.toContain('wmin=');
    expect(window.location.search).not.toContain('tmin=');
    expect(window.location.search).not.toContain('ymin=');
  }, 15000);

  it('initializes range filters from URL query params', async () => {
    setupUserMock();
    setUrlSearch('u=alice&wmin=2&wmax=3.5&tmax=60&ymin=2018');
    render(<App />);

    await waitFor(() => {
      expect(screen.getByText('Sweet Spot Game')).toBeInTheDocument();
    });

    expect(screen.queryByText('Light Old Game')).not.toBeInTheDocument();
    expect(screen.queryByText('Heavy New Game')).not.toBeInTheDocument();
    expect(screen.getByText('Showing 1 of 1')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Clear weight range filter' })).toHaveTextContent('Weight 2–3.5');
    expect(screen.getByRole('button', { name: 'Clear playtime range filter' })).toHaveTextContent('Time ≤60m');
    expect(screen.getByRole('button', { name: 'Clear year range filter' })).toHaveTextContent('Year 2018+');
  });

  it('shows Clear range filters button on empty-filter state and restores games', async () => {
    setupUserMock();
    setUrlSearch('u=alice&wmin=4.9');
    render(<App />);

    await waitFor(() => {
      expect(screen.getByText(/no games match your current filters/i)).toBeInTheDocument();
    });

    const emptyMessage = screen.getByText(/no games match your current filters/i);
    fireEvent.click(within(emptyMessage.parentElement!).getByRole('button', { name: /clear range filters/i }));

    await waitFor(() => {
      expect(screen.getByText('Showing 3 of 3')).toBeInTheDocument();
    });
    expect(screen.getByText('Light Old Game')).toBeInTheDocument();
    expect(screen.getByText('Sweet Spot Game')).toBeInTheDocument();
    expect(screen.getByText('Heavy New Game')).toBeInTheDocument();
  });

  it('shows range filter inputs on non-user tabs without enabling Show all settings', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/geeklist/12345')) {
        return createFetchResponse(
          buildGeekListXml(12345, 'Sample List', [
            { objectId: 1 },
            { objectId: 2 },
          ]),
        );
      }
      if (url.includes('/thing?id=')) {
        return createFetchResponse(
          buildThingXml(
            sampleGames.slice(0, 2).map((g) => ({
              id: g.id,
              name: g.name,
              average: g.average ?? 7.5,
              averageWeight: g.averageWeight ?? 2.5,
              minPlayTime: g.minPlayTime ?? 30,
              maxPlayTime: g.maxPlayTime ?? 60,
              yearPublished: g.yearPublished ?? 2020,
            })),
          ),
        );
      }
      throw new Error(`Unexpected URL: ${url}`);
    });

    setUrlSearch('tab=geeklist&gl=12345');
    render(<App />);

    await waitFor(() => {
      expect(screen.getByText('Light Old Game')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /open settings/i }));
    const drawer = screen.getByRole('presentation');

    expect(within(drawer).getByText('Filters')).toBeInTheDocument();
    expect(within(drawer).queryByText('Status:')).not.toBeInTheDocument();
    expect(within(drawer).getByLabelText('Min weight')).toBeInTheDocument();
    expect(within(drawer).getByLabelText('Max playtime')).toBeInTheDocument();
    expect(within(drawer).getByLabelText('Min year')).toBeInTheDocument();
  });

  it('strips invalid characters in range inputs and ignores invalid URL range params', async () => {
    setupUserMock();
    setUrlSearch('u=alice&wmin=abc&tmin=xyz&ymin=-5');
    render(<App />);

    await waitFor(() => {
      expect(screen.getByText('Light Old Game')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /open settings/i }));
    const drawer = screen.getByRole('presentation');

    const minWeight = within(drawer).getByLabelText('Min weight') as HTMLInputElement;
    const maxWeight = within(drawer).getByLabelText('Max weight') as HTMLInputElement;
    const maxPlaytime = within(drawer).getByLabelText('Max playtime') as HTMLInputElement;
    const minYear = within(drawer).getByLabelText('Min year') as HTMLInputElement;

    expect(minWeight.value).toBe('');
    expect(maxPlaytime.value).toBe('');
    expect(minYear.value).toBe('');

    fireEvent.change(minWeight, { target: { value: '2.5abc' } });
    fireEvent.change(maxWeight, { target: { value: '-3.5.9!' } });
    fireEvent.change(maxPlaytime, { target: { value: '60.5min' } });
    fireEvent.change(minYear, { target: { value: '2020xyz' } });

    expect(minWeight.value).toBe('2.5');
    expect(maxWeight.value).toBe('3.59');
    expect(maxPlaytime.value).toBe('605');
    expect(minYear.value).toBe('2020');
  });
});

describe('Conditional Status Matching (ANY / ALL)', () => {
  const setupGroupMock = () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/collection?username=alice')) {
        return createFetchResponse(
          buildCollectionXml([
            { objectId: 1, own: true, wantToPlay: false, rating: 8 },
            { objectId: 2, own: true, wantToPlay: false, rating: 7 },
          ]),
        );
      }
      if (url.includes('/collection?username=bob')) {
        return createFetchResponse(
          buildCollectionXml([
            { objectId: 1, own: false, wantToPlay: true },
            { objectId: 3, own: false, wantToPlay: true },
          ]),
        );
      }
      if (url.includes('/thing?id=')) {
        const allGames = [
          { id: 1, name: 'Group Ready Game', average: 8.5 },
          { id: 2, name: 'Owned Only Game', average: 7.5 },
          { id: 3, name: 'Want Only Game', average: 8.0 },
        ];
        const idParam = new URL(url).searchParams.get('id') || '';
        const requestedIds = idParam.split(',').map((id) => parseInt(id, 10));
        return createFetchResponse(buildThingXml(allGames.filter((g) => requestedIds.includes(g.id))));
      }
      throw new Error(`Unexpected URL: ${url}`);
    });
  };

  it('hides Status Matching with 1 status, reveals it with 2+, filters group AND, and syncs smatch=all', async () => {
    setupGroupMock();
    setUrlSearch('u=alice+bob');
    render(<App />);

    await waitFor(() => {
      expect(screen.getByText('Group Ready Game')).toBeInTheDocument();
      expect(screen.getByText('Owned Only Game')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /open settings/i }));
    const drawer = screen.getByRole('presentation');

    expect(within(drawer).queryByText('Status Matching:')).not.toBeInTheDocument();
    expect(within(drawer).getByText('User / List Matching:')).toBeInTheDocument();

    fireEvent.click(within(drawer).getByLabelText('Want to Play'));
    expect(within(drawer).getByText('Status Matching:')).toBeInTheDocument();

    fireEvent.click(within(drawer).getByLabelText('Match ALL statuses (AND)'));
    fireEvent.keyDown(drawer, { key: 'Escape' });

    await waitFor(() => {
      expect(screen.getByText('Group Ready Game')).toBeInTheDocument();
      expect(screen.queryByText('Owned Only Game')).not.toBeInTheDocument();
      expect(screen.queryByText('Want Only Game')).not.toBeInTheDocument();
    });
    expect(new URLSearchParams(window.location.search).get('smatch')).toBe('all');
  }, 15000);

  it('initializes Status Matching from smatch=all URL query param', async () => {
    setupGroupMock();
    setUrlSearch('u=alice+bob&own=1&wtp=1&smatch=all');
    render(<App />);

    await waitFor(() => {
      expect(screen.getByText('Group Ready Game')).toBeInTheDocument();
    });
    expect(screen.queryByText('Owned Only Game')).not.toBeInTheDocument();
    expect(screen.queryByText('Want Only Game')).not.toBeInTheDocument();
  });

  it('opens Status and Plays breakdown poppers and shows user names in Game Detail drawer', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/collection?username=alice')) {
        return createFetchResponse(
          buildCollectionXml([
            { objectId: 1, own: true, wantToPlay: false, rating: 8, numPlays: 5 },
          ]),
        );
      }
      if (url.includes('/collection?username=bob')) {
        return createFetchResponse(
          buildCollectionXml([
            { objectId: 1, own: false, wantToPlay: true, numPlays: 3 },
          ]),
        );
      }
      if (url.includes('/thing?id=')) {
        return createFetchResponse(
          buildThingXml([{ id: 1, name: 'Group Ready Game', average: 8.5 }]),
        );
      }
      throw new Error(`Unexpected URL: ${url}`);
    });

    setUrlSearch('u=alice+bob&own=1&wtp=1&sst=1&spl=1');
    render(<App />);

    await waitFor(() => {
      expect(screen.getByText('Group Ready Game')).toBeInTheDocument();
    });

    const statusCell = screen.getByRole('button', { name: 'Collection status breakdown for Group Ready Game' });
    fireEvent.click(statusCell);
    await waitFor(() => {
      expect(screen.getByText('Collection Status')).toBeInTheDocument();
    });
    expect(screen.getByText('Owned')).toBeInTheDocument();
    expect(screen.getByText('Want to Play')).toBeInTheDocument();
    expect(screen.getByText('alice')).toBeInTheDocument();
    expect(screen.getByText('bob')).toBeInTheDocument();

    // Clicking the active cell again dismisses the popper
    fireEvent.click(statusCell);
    await waitFor(() => {
      expect(screen.queryByText('Collection Status')).not.toBeInTheDocument();
    });

    // Re-open and dismiss by clicking outside the popup
    fireEvent.click(statusCell);
    await waitFor(() => {
      expect(screen.getByText('Collection Status')).toBeInTheDocument();
    });
    // Allow MUI ClickAwayListener's setTimeout(0) activation guard to arm
    await new Promise((resolve) => setTimeout(resolve, 10));
    fireEvent.click(document.body);
    await waitFor(() => {
      expect(screen.queryByText('Collection Status')).not.toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Plays breakdown for Group Ready Game' }));
    await waitFor(() => {
      expect(screen.getByText('Plays — 8 total')).toBeInTheDocument();
    });
    expect(screen.getByText('5')).toBeInTheDocument();
    expect(screen.getByText('3')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('link', { name: 'Group Ready Game' }));
    await waitFor(() => {
      expect(screen.getByText('8 (alice: 5, bob: 3)')).toBeInTheDocument();
    });
    const drawer = screen.getByRole('presentation');
    expect(within(drawer).getByText('Owned')).toBeInTheDocument();
    expect(within(drawer).getByText('Want to Play')).toBeInTheDocument();
    expect(within(drawer).getByText('alice')).toBeInTheDocument();
    expect(within(drawer).getByText('bob')).toBeInTheDocument();
  });
});
