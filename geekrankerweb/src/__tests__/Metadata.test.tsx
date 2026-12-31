import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../App';
import { buildCollectionXml, buildThingXml, createFetchResponse, ThingGameFixture } from './fixtures/bggXml';
import { mockObjectUrl, resetBrowserState, setUrlSearch, setViewportWidth } from './testUtils';

const METADATA_FIXTURES: ThingGameFixture[] = [
  {
    id: 1,
    name: 'Brass: Birmingham',
    bggRank: 1,
    minAge: 14,
    suggestedPlayerAgeVotes: [
      { value: '12', numVotes: 20 },
      { value: '14', numVotes: 5 },
    ],
    categories: ['Economic', 'Industry'],
    mechanics: ['Hand Management', 'Network Building'],
    designers: ['Martin Wallace', 'Gavan Brown'],
    publishers: [
      'Roxley',
      'Maldito Games',
      'Funforge',
      'Rebel',
      'Arclight',
      'CrowD Games',
      'Gameland',
      'BoardM',
      'Korea Boardgames',
      'Skellig Games',
    ],
  },
  {
    id: 2,
    name: 'Cascadia',
    bggRank: 50,
    minAge: 10,
    categories: ['Animals'],
    mechanics: ['Tile Placement'],
    designers: ['Randy Flynn'],
    publishers: ['Flatout Games'],
  },
  {
    id: 3,
    name: 'Hand Tile Mix',
    bggRank: 120,
    minAge: 14,
    suggestedPlayerAgeVotes: [{ value: '14', numVotes: 10 }],
    categories: ['Economic'],
    mechanics: ['Hand Management', 'Tile Placement'],
    designers: ['Martin Wallace'],
    publishers: ['Roxley'],
  },
];

const setupMetadataMock = (games: ThingGameFixture[] = METADATA_FIXTURES) => {
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
    const url = String(input);
    if (url.includes('/collection?username=alice')) {
      return createFetchResponse(
        buildCollectionXml(games.map((g) => ({ objectId: g.id, own: true, rating: 8 }))),
      );
    }
    if (url.includes('/thing?id=')) {
      return createFetchResponse(buildThingXml(games));
    }
    throw new Error(`Unexpected URL: ${url}`);
  });
};

describe('FEAT-08: metadata drawer, columns, filters, and CSV integration', () => {
  beforeEach(() => {
    resetBrowserState();
    vi.stubEnv('REACT_APP_BGG_PROXY_URL', '');
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('shows BGG Rank, both Community & Publisher age, metadata chips, and collapses >8 publishers in GameDetailDrawer', async () => {
    setupMetadataMock();
    setUrlSearch('u=alice');
    render(<App />);

    fireEvent.click(await screen.findByText('Brass: Birmingham'));
    const dialog = await screen.findByRole('dialog', { name: /details for brass: birmingham/i });

    expect(within(dialog).getByText('#1')).toBeInTheDocument();
    expect(within(dialog).getByText('12+ (Community) / 14+ (Publisher)')).toBeInTheDocument();
    expect(within(dialog).getByText('Martin Wallace')).toBeInTheDocument();
    expect(within(dialog).getByText('Economic')).toBeInTheDocument();
    expect(within(dialog).getByText('Hand Management')).toBeInTheDocument();

    // 10 publishers -> 8 shown, "+2 more" button
    expect(within(dialog).getByText('Roxley')).toBeInTheDocument();
    expect(within(dialog).queryByText('Skellig Games')).not.toBeInTheDocument();
    const moreBtn = within(dialog).getByRole('button', { name: '+2 more' });
    fireEvent.click(moreBtn);
    expect(within(dialog).getByText('Skellig Games')).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Show less' })).toBeInTheDocument();

    // Equal community & published age on Hand Tile Mix
    fireEvent.click(within(dialog).getByRole('button', { name: /close game details/i }));
    fireEvent.click(screen.getByText('Hand Tile Mix'));
    const dialog2 = await screen.findByRole('dialog', { name: /details for hand tile mix/i });
    expect(within(dialog2).getByText('14+ (Community & Publisher)')).toBeInTheDocument();
    expect(within(dialog2).getByText('#120')).toBeInTheDocument();
  });

  it('toggles BGG Rank & Age columns in horizontal and vertical modes and sorts by BGG Rank', async () => {
    setupMetadataMock();
    setUrlSearch('u=alice&sbr=1&sage=1&sort=bgg-rank');
    render(<App />);

    expect(await screen.findByText('Brass: Birmingham')).toBeInTheDocument();
    expect(screen.getAllByText('#1').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('#50')).toBeInTheDocument();
    expect(screen.getByText('#120')).toBeInTheDocument();
    expect(screen.getByText('12+')).toBeInTheDocument();
    expect(screen.getByText('10+')).toBeInTheDocument();
    expect(screen.getByText('14+')).toBeInTheDocument();

    const rankHeader = screen.getByText('BGG Rank').closest('[class]');
    expect(rankHeader).not.toBeNull();
    const ageCell = screen.getByText('12+').closest('div');
    expect(ageCell).toHaveStyle({ justifyContent: 'flex-end' });
    const rank50Cell = screen.getByText('#50').closest('div');
    expect(rank50Cell).toHaveStyle({ justifyContent: 'flex-end' });

    // Verify ascending rank order
    const links = screen.getAllByRole('link').filter((el) => el.getAttribute('href')?.includes('/boardgame/'));
    expect(links.map((el) => el.textContent)).toEqual(['Brass: Birmingham', 'Cascadia', 'Hand Tile Mix']);

    // Check vertical mode renders BGG Rank & Age labels
    setViewportWidth(375);
    localStorage.setItem('singleColumnView', 'true');
    const { unmount } = render(<App />);
    await waitFor(() => {
      expect(screen.getAllByText('BGG Rank').length).toBeGreaterThanOrEqual(1);
      expect(screen.getAllByText('Age').length).toBeGreaterThanOrEqual(1);
    });
    unmount();
  });

  it('filters by single Max Age (preferring community age) and clears via toolbar chip', async () => {
    setupMetadataMock();
    setUrlSearch('u=alice');
    render(<App />);

    expect(await screen.findByText('Brass: Birmingham')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /open settings/i }));
    const drawer = screen.getByRole('presentation');
    fireEvent.change(within(drawer).getByLabelText('Max age'), { target: { value: '12' } });
    fireEvent.keyDown(drawer, { key: 'Escape' });

    await waitFor(() => {
      expect(screen.getByText('Brass: Birmingham')).toBeInTheDocument();
      expect(screen.getByText('Cascadia')).toBeInTheDocument();
      expect(screen.queryByText('Hand Tile Mix')).not.toBeInTheDocument();
    });
    expect(window.location.search).toContain('amax=12');

    fireEvent.click(screen.getByRole('button', { name: /clear max age filter/i }));
    expect(await screen.findByText('Hand Tile Mix')).toBeInTheDocument();
  });

  it('filters by multi-select Mechanics defaulting to ANY, renders chips below input, reveals ANY/ALL switch at 2+ items, syncs URL, and removes via chips', async () => {
    setupMetadataMock();
    setUrlSearch('u=alice');
    render(<App />);

    expect(await screen.findByText('Brass: Birmingham')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /open settings/i }));
    const drawer = screen.getByRole('presentation');

    // Publishers hidden until "All" settings switch is enabled
    expect(within(drawer).queryByLabelText('Publishers')).not.toBeInTheDocument();
    fireEvent.click(within(drawer).getByLabelText('Show all settings'));
    expect(within(drawer).getByLabelText('Publishers')).toBeInTheDocument();

    // Select 1 mechanic -> chip renders outside input, no ANY/ALL switch yet
    const mechInput = within(drawer).getByLabelText('Mechanics');
    fireEvent.mouseDown(mechInput);
    fireEvent.click(await within(drawer).findByRole('option', { name: /hand management/i }));
    expect(within(drawer).getByText('Hand Management', { selector: '.MuiChip-label' })).toBeInTheDocument();
    expect(within(drawer).queryByRole('radiogroup', { name: /mechanics match mode/i })).not.toBeInTheDocument();

    // Select 2nd mechanic -> defaults to ANY (all 3 match)
    fireEvent.click(await screen.findByRole('option', { name: /tile placement/i }));
    const matchGroup = within(drawer).getByRole('radiogroup', { name: /mechanics match mode/i });
    expect(within(matchGroup).getByRole('radio', { name: /match any/i })).toBeChecked();

    fireEvent.keyDown(drawer, { key: 'Escape' });
    await waitFor(() => {
      expect(screen.getByText('Brass: Birmingham')).toBeInTheDocument();
      expect(screen.getByText('Cascadia')).toBeInTheDocument();
      expect(screen.getByText('Hand Tile Mix')).toBeInTheDocument();
    });

    // Switch to ALL (AND) -> only Hand Tile Mix has both, and facet counts narrow dynamically
    fireEvent.click(screen.getByRole('button', { name: /open settings/i }));
    const drawer2 = document.querySelector('.MuiDrawer-root') as HTMLElement;
    const matchGroup2 = within(drawer2).getByRole('radiogroup', { name: /mechanics match mode/i });
    fireEvent.click(within(matchGroup2).getByRole('radio', { name: /match all/i }));

    // Confirm co-occurring count reflects only Hand Tile Mix when Mechanics dropdown is open
    const mechField = within(drawer2).getByLabelText('Mechanics').closest('.MuiAutocomplete-root') as HTMLElement;
    if (!within(drawer2).queryByRole('listbox')) {
      fireEvent.click(within(mechField).getByRole('button', { name: 'Open' }));
    }
    expect(await within(drawer2).findByRole('option', { name: /hand management\s*\(1\)/i })).toBeInTheDocument();
    expect(within(drawer2).queryByRole('option', { name: /network building/i })).not.toBeInTheDocument();

    fireEvent.keyDown(drawer2, { key: 'Escape' });

    await waitFor(() => {
      expect(screen.getByText('Hand Tile Mix')).toBeInTheDocument();
      expect(screen.queryByText('Brass: Birmingham')).not.toBeInTheDocument();
      expect(screen.queryByText('Cascadia')).not.toBeInTheDocument();
    });
    expect(window.location.search).toContain('mechm=all');

    // Remove one toolbar chip -> back to 1 mechanic (Hand Management) -> Brass & Hand Tile Mix
    fireEvent.click(screen.getByRole('button', { name: /remove mechanic filter tile placement/i }));
    await waitFor(() => {
      expect(screen.getByText('Brass: Birmingham')).toBeInTheDocument();
      expect(screen.getByText('Hand Tile Mix')).toBeInTheDocument();
      expect(screen.queryByText('Cascadia')).not.toBeInTheDocument();
    });
    expect(window.location.search).not.toContain('mechm=');
  });

  it('restores metadata filters from URL on mount and exports metadata columns in CSV', async () => {
    setupMetadataMock();
    let capturedBlob: Blob | undefined;
    const { createObjectURL } = mockObjectUrl();
    createObjectURL.mockImplementation((obj) => {
      capturedBlob = obj as Blob;
      return 'blob:meta-csv';
    });
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

    setUrlSearch('u=alice&sbr=1&sage=1&cat=Economic&des=Martin+Wallace');
    render(<App />);

    await waitFor(() => {
      expect(screen.getByText('Brass: Birmingham')).toBeInTheDocument();
      expect(screen.getByText('Hand Tile Mix')).toBeInTheDocument();
      expect(screen.queryByText('Cascadia')).not.toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /download csv/i }));
    expect(capturedBlob).toBeDefined();
    const csv = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(reader.error);
      reader.readAsText(capturedBlob!);
    });
    expect(csv).toContain(',BGG Rank,Age,');
    expect(csv).toContain(',Categories,Mechanics,Designers,Publishers');
    expect(csv).toContain('"Economic; Industry","Hand Management; Network Building","Martin Wallace; Gavan Brown"');
  });

  it('displays inherited base-game rank with asterisk tooltip in table and note in Detail Drawer', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/collection?username=alice')) {
        return createFetchResponse(buildCollectionXml([{ objectId: 271320, own: true, rating: 9 }]));
      }
      if (url.includes('id=271320')) {
        return createFetchResponse(
          buildThingXml([
            {
              id: 271320,
              name: 'The Castles of Burgundy (2019)',
              bggRank: 'Not Ranked',
              compilationLinks: [{ id: 84876, name: 'The Castles of Burgundy' }],
            },
          ]),
        );
      }
      if (url.includes('id=84876')) {
        return createFetchResponse(buildThingXml([{ id: 84876, name: 'The Castles of Burgundy', bggRank: 17 }]));
      }
      throw new Error(`Unexpected URL: ${url}`);
    });

    setUrlSearch('u=alice&sbr=1');
    render(<App />);

    const rankCell = await screen.findByText('#17*');
    expect(rankCell).toBeInTheDocument();

    fireEvent.mouseOver(rankCell);
    expect(await screen.findByText('Base game rank: The Castles of Burgundy (#17)')).toBeInTheDocument();

    fireEvent.click(screen.getByText('The Castles of Burgundy (2019)'));
    const dialog = await screen.findByRole('dialog', { name: /details for the castles of burgundy/i });
    expect(within(dialog).getByText('#17 (base game: The Castles of Burgundy)')).toBeInTheDocument();
  });
});
