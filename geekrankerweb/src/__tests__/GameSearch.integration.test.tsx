import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../App';
import { clearBggSearchCache } from '../BggApi';
import { setStaticGameIndexForTests } from '../domain/gameIndex';
import { GAME_CACHE_SCHEMA_VERSION } from '../GrApi';
import { buildThingXml, createFetchResponse } from './fixtures/bggXml';
import { Game } from '../models';
import { resetBrowserState, setUrlSearch } from './testUtils';

const createCachedGame = (overrides: Partial<Game> = {}): Game => ({
  gameId: 1,
  name: 'Test Game',
  imageUrl: 'https://example.com/img.jpg',
  playerCountStats: [],
  userStats: [],
  grIndex: 0,
  grIndexRank: 0,
  avgWeight: 2.5,
  avgWeightRank: 0,
  avgPlayerRating: 7.8,
  avgPlayerRatingRank: 0,
  avgUserRating: undefined,
  avgUserRatingRank: 0,
  geekRating: 7.2,
  geekRatingRank: 0,
  minPlayTime: 30,
  maxPlayTime: 60,
  isExpansion: false,
  threadSequence: 0,
  geekListSequence: 0,
  yearPublished: 2020,
  schemaVersion: GAME_CACHE_SCHEMA_VERSION,
  cacheDate: new Date().toISOString(),
  ...overrides,
});

const BRASS_SEARCH_XML = `<?xml version="1.0" encoding="utf-8"?>
<items total="3">
  <item type="boardgame" id="351766">
    <name type="primary" value="The Brass Age"/>
    <yearpublished value="2021"/>
  </item>
  <item type="boardgame" id="224517">
    <name type="primary" value="Brass: Birmingham"/>
    <yearpublished value="2018"/>
  </item>
  <item type="boardgame" id="28720">
    <name type="primary" value="Brass: Lancashire"/>
    <yearpublished value="2007"/>
  </item>
</items>`;

describe('Game search & autocomplete integration', () => {
  beforeEach(() => {
    resetBrowserState();
    vi.stubEnv('REACT_APP_BGG_PROXY_URL', '');
    clearBggSearchCache();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('shows instant localStorage cache suggestions when typing 2+ characters', async () => {
    localStorage.setItem(
      'game-174430',
      JSON.stringify(createCachedGame({ gameId: 174430, name: 'Gloomhaven', yearPublished: 2017, avgPlayerRating: 8.6 })),
    );

    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    setUrlSearch('tab=game');
    render(<App />);

    const input = screen.getByPlaceholderText(/search bgg games or enter id/i);
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: 'gl' } });

    const option = await screen.findByRole('option', { name: /gloomhaven/i });
    expect(option).toHaveTextContent('2017');
    expect(option).toHaveTextContent('8.6');
    expect(option).toHaveTextContent('#174430');
    const bggSearchCalls = fetchSpy.mock.calls.filter(([url]) =>
      String(url).includes('/xmlapi2/search'),
    );
    expect(bggSearchCalls).toHaveLength(0);
  });

  it('auto-loads selected games incrementally on By Game (no chips, no Load Games button) and supports direct row remove, undo, and Clear List', async () => {
    let resolveLancashire: ((res: Response) => void) | null = null;
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = decodeURIComponent(String(input));
      if (url.includes('/xmlapi2/search')) {
        return createFetchResponse(BRASS_SEARCH_XML);
      }
      if (url.includes('/xmlapi2/thing?id=224517')) {
        return createFetchResponse(
          buildThingXml([{ id: 224517, name: 'Brass: Birmingham', yearPublished: 2018 }]),
        );
      }
      if (url.includes('/xmlapi2/thing?id=28720')) {
        return new Promise<Response>(resolve => {
          resolveLancashire = resolve;
        });
      }
      throw new Error(`Unexpected URL: ${url}`);
    });

    setUrlSearch('tab=game');
    render(<App />);

    expect(screen.queryByRole('button', { name: /load games/i })).not.toBeInTheDocument();

    const input = screen.getByPlaceholderText(/search bgg games or enter id/i);
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: 'brass b' } });

    await waitFor(
      () => {
        expect(fetchSpy).toHaveBeenCalledWith(
          expect.stringContaining('/xmlapi2/search?query=brass%20b&type=boardgame'),
          expect.anything(),
        );
      },
      { timeout: 2000 },
    );

    const options = await screen.findAllByRole('option');
    expect(within(options[0]).getByText('Brass: Birmingham')).toBeInTheDocument();
    expect(within(options[1]).getByText('The Brass Age')).toBeInTheDocument();

    // Selecting immediately loads Brass: Birmingham without any chip
    fireEvent.click(options[0]);
    expect(screen.queryByRole('button', { name: 'Brass: Birmingham' })).not.toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByRole('link', { name: /brass: birmingham/i })).toBeInTheDocument();
    });
    expect(window.location.search).toContain('g=224517');
    expect(screen.getByRole('button', { name: /clear list/i })).toBeInTheDocument();

    // Adding a second game loads incrementally WITHOUT wiping the table or showing full loading overlay
    fireEvent.change(input, { target: { value: 'brass' } });
    const lancashireOption = await screen.findByRole('option', { name: /brass: lancashire/i });
    fireEvent.click(lancashireOption);

    await waitFor(() => expect(resolveLancashire).not.toBeNull(), { timeout: 2000 });
    expect(screen.getByRole('link', { name: /brass: birmingham/i })).toBeInTheDocument();
    expect(screen.queryByText(/loading games\.\.\./i)).not.toBeInTheDocument();

    resolveLancashire!(
      createFetchResponse(buildThingXml([{ id: 28720, name: 'Brass: Lancashire', yearPublished: 2007 }])),
    );

    await waitFor(() => {
      expect(screen.getByRole('link', { name: /brass: lancashire/i })).toBeInTheDocument();
    });
    expect(window.location.search).toContain('g=224517+28720');

    // Back-to-back removes keep the second Undo snackbar open (not dismissed by clickaway)
    fireEvent.click(screen.getByLabelText('Remove Brass: Birmingham'));
    expect(screen.getByText('Removed "Brass: Birmingham"')).toBeInTheDocument();

    fireEvent.click(screen.getByLabelText('Remove Brass: Lancashire'));
    expect(screen.getByText('Removed "Brass: Lancashire"')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'UNDO' })).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.queryByRole('link', { name: /brass: birmingham/i })).not.toBeInTheDocument();
      expect(screen.queryByRole('link', { name: /brass: lancashire/i })).not.toBeInTheDocument();
    });
    expect(window.location.search).not.toContain('g=');

    fireEvent.click(screen.getByRole('button', { name: 'UNDO' }));
    await waitFor(() => {
      expect(screen.getByRole('link', { name: /brass: lancashire/i })).toBeInTheDocument();
    });
    expect(window.location.search).toContain('g=28720');

    // Clear List wipes table and URL
    fireEvent.click(screen.getByRole('button', { name: /clear list/i }));
    await waitFor(() => {
      expect(screen.queryByRole('link', { name: /brass: birmingham/i })).not.toBeInTheDocument();
      expect(screen.queryByRole('link', { name: /brass: lancashire/i })).not.toBeInTheDocument();
    });
    expect(window.location.search).not.toContain('g=');
  });

  it('auto-loads numeric Game ID immediately on Enter', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = decodeURIComponent(String(input));
      if (url.includes('/xmlapi2/thing')) {
        return createFetchResponse(buildThingXml([{ id: 174430, name: 'Gloomhaven', yearPublished: 2017 }]));
      }
      throw new Error(`Unexpected URL: ${url}`);
    });

    setUrlSearch('tab=game');
    render(<App />);

    const input = screen.getByPlaceholderText(/search bgg games or enter id/i);
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: '174430' } });
    fireEvent.keyDown(input, { key: 'Enter' });

    await waitFor(() => {
      expect(screen.getByRole('link', { name: /gloomhaven/i })).toBeInTheDocument();
    });
    expect(window.location.search).toContain('g=174430');
  });

  it('shows rate-limit helper text on HTTP 429 without triggering full-page error card', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(createFetchResponse('Rate limited', 429, 'Too Many Requests'));

    setUrlSearch('tab=game');
    render(<App />);

    const input = screen.getByPlaceholderText(/search bgg games or enter id/i);
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: 'wingspan' } });

    await waitFor(
      () => {
        expect(screen.getByText(/temporarily rate-limited/i)).toBeInTheDocument();
      },
      { timeout: 2000 },
    );
    expect(screen.queryByText(/too many retries/i)).not.toBeInTheDocument();
  });

  it('keeps separate chip row below the single-line search input on Advanced tab and loads on Load Games', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = decodeURIComponent(String(input));
      if (url.includes('/xmlapi2/search')) {
        return createFetchResponse(BRASS_SEARCH_XML);
      }
      if (url.includes('/xmlapi2/thing')) {
        return createFetchResponse(
          buildThingXml([{ id: 224517, name: 'Brass: Birmingham', yearPublished: 2018 }]),
        );
      }
      throw new Error(`Unexpected URL: ${url}`);
    });

    setUrlSearch('tab=advanced');
    render(<App />);

    const input = screen.getByLabelText('BGG Game(s)');
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: 'brass b' } });

    const option = await screen.findByRole('option', { name: /brass: birmingham/i });
    fireEvent.click(option);

    // Chip rendered below input, NOT auto-loaded yet on Advanced
    expect(screen.getByRole('button', { name: 'Brass: Birmingham' })).toBeInTheDocument();
    expect(fetchSpy.mock.calls.filter(([u]) => decodeURIComponent(String(u)).includes('/xmlapi2/thing'))).toHaveLength(0);

    fireEvent.click(screen.getByRole('button', { name: /load games/i }));
    await waitFor(() => {
      expect(screen.getByRole('link', { name: /brass: birmingham/i })).toBeInTheDocument();
    });
  });

  it('prevents duplicate-title key collisions and filters/clears stale results immediately on query change', async () => {
    const FOREST_XML = `<?xml version="1.0" encoding="utf-8"?>
      <items total="3">
        <item type="boardgame" id="101"><name type="primary" value="Forest Floor"/><yearpublished value="2025"/></item>
        <item type="boardgame" id="391163"><name type="primary" value="Forest Shuffle"/><yearpublished value="2023"/></item>
        <item type="boardgame" id="412576"><name type="primary" value="Forest Shuffle: Alpine"/><yearpublished value="2024"/></item>
      </items>`;
    const LIFE_XML = `<?xml version="1.0" encoding="utf-8"?>
      <items total="2">
        <item type="boardgame" id="358196"><name type="primary" value="Lifeline"/><yearpublished value="2022"/></item>
        <item type="boardgame" id="43488"><name type="primary" value="Life of the Party"/><yearpublished value="2004"/></item>
      </items>`;
    const AMAZONIA_XML = `<?xml version="1.0" encoding="utf-8"?>
      <items total="4">
        <item type="boardgame" id="342550"><name type="primary" value="Amazonas"/><yearpublished value="2022"/></item>
        <item type="boardgame" id="15157"><name type="primary" value="Amazonas"/><yearpublished value="2005"/></item>
        <item type="boardgame" id="10848"><name type="primary" value="Amazonas"/><yearpublished value="1992"/></item>
        <item type="boardgame" id="295607"><name type="primary" value="Amazonia"/><yearpublished value="2021"/></item>
      </items>`;

    let resolveForestShuf: ((res: Response) => void) | null = null;
    let resolveAmazonia: ((res: Response) => void) | null = null;

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = decodeURIComponent(String(input));
      if (url.includes('query=forest shuf')) {
        return new Promise<Response>(resolve => {
          resolveForestShuf = resolve;
        });
      }
      if (url.includes('query=forest')) {
        return createFetchResponse(FOREST_XML);
      }
      if (url.includes('query=life')) {
        return createFetchResponse(LIFE_XML);
      }
      if (url.includes('query=amazonia')) {
        return new Promise<Response>(resolve => {
          resolveAmazonia = resolve;
        });
      }
      if (url.includes('/xmlapi2/thing')) {
        return createFetchResponse(
          buildThingXml([{ id: 391163, name: 'Forest Shuffle', yearPublished: 2023 }]),
        );
      }
      throw new Error(`Unexpected URL: ${url}`);
    });

    setUrlSearch('tab=game');
    render(<App />);

    const input = screen.getByPlaceholderText(/search bgg games or enter id/i);
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: 'forest' } });

    expect(await screen.findByRole('option', { name: /forest floor/i })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: /forest shuffle\s*\(2023\)/i })).toBeInTheDocument();

    // Extending "forest" -> "forest shuf" immediately narrows out "Forest Floor" before new response arrives
    fireEvent.change(input, { target: { value: 'forest shuf' } });
    await waitFor(() => {
      expect(screen.queryByRole('option', { name: /forest floor/i })).not.toBeInTheDocument();
    });
    expect(screen.getByRole('option', { name: /forest shuffle\s*\(2023\)/i })).toBeInTheDocument();

    await waitFor(() => expect(resolveForestShuf).not.toBeNull(), { timeout: 2000 });
    resolveForestShuf!(createFetchResponse(FOREST_XML));
    const shuffleOpt = await screen.findByRole('option', { name: /forest shuffle\s*\(2023\)/i });
    fireEvent.click(shuffleOpt);
    await waitFor(() => {
      expect(screen.getByRole('link', { name: /forest shuffle/i })).toBeInTheDocument();
    });

    // Switch to "life", wait for results, then switch to unrelated query "amazonia"
    fireEvent.change(input, { target: { value: 'life' } });
    expect(await screen.findByRole('option', { name: /lifeline/i })).toBeInTheDocument();

    fireEvent.change(input, { target: { value: 'amazonia' } });
    await waitFor(() => {
      expect(screen.queryByRole('option', { name: /lifeline/i })).not.toBeInTheDocument();
      expect(screen.queryByRole('option', { name: /life of the party/i })).not.toBeInTheDocument();
    });

    await waitFor(() => expect(resolveAmazonia).not.toBeNull(), { timeout: 2000 });
    resolveAmazonia!(createFetchResponse(AMAZONIA_XML));

    await waitFor(() => {
      expect(screen.getByRole('option', { name: /amazonia\s*\(2021\)/i })).toBeInTheDocument();
    });
    const amazonasOptions = screen.getAllByRole('option', { name: /amazonas/i });
    expect(amazonasOptions).toHaveLength(3);
    expect(amazonasOptions.map(el => el.textContent)).toEqual([
      expect.stringContaining('#342550'),
      expect.stringContaining('#15157'),
      expect.stringContaining('#10848'),
    ]);
    expect(screen.queryByRole('option', { name: /lifeline/i })).not.toBeInTheDocument();
  });

  it('serves instant rank-sorted static index matches with Rank #1 and skips /xmlapi2/search when >= 5 matches exist', async () => {
    setStaticGameIndexForTests([
      [224517, 'Brass: Birmingham', 2018, 1, 8.56],
      [28720, 'Brass: Lancashire', 2007, 20, 8.15],
      [199999, 'Brass Monkey', 2020, 1500, 6.5],
      [200001, 'Brass Rails', 2019, 1800, 6.4],
      [200002, 'The Brass Age', 2021, 2200, 6.2],
    ]);

    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    setUrlSearch('tab=game');
    render(<App />);

    const input = screen.getByPlaceholderText(/search bgg games or enter id/i);
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: 'brass' } });

    const options = await screen.findAllByRole('option');
    expect(options[0]).toHaveTextContent('Brass: Birmingham');
    expect(options[0]).toHaveTextContent('Rank #1');
    expect(options[1]).toHaveTextContent('Brass: Lancashire');
    expect(options[1]).toHaveTextContent('Rank #20');
    expect(options[options.length - 1]).toHaveTextContent('Search all of BGG for "brass"');

    // Wait past BGG debounce window to prove live search was skipped
    await new Promise((resolve) => setTimeout(resolve, 450));
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('triggers on-demand live /xmlapi2/search when clicking "Search all of BGG" and merges results without clearing input', async () => {
    setStaticGameIndexForTests([
      [224517, 'Brass: Birmingham', 2018, 1, 8.56],
      [28720, 'Brass: Lancashire', 2007, 20, 8.15],
      [199999, 'Brass Monkey', 2020, 1500, 6.5],
      [200001, 'Brass Rails', 2019, 1800, 6.4],
      [200002, 'The Brass Age', 2021, 2200, 6.2],
    ]);

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = decodeURIComponent(String(input));
      if (url.includes('/xmlapi2/search')) {
        return createFetchResponse(`<?xml version="1.0" encoding="utf-8"?>
          <items total="2">
            <item type="boardgame" id="224517"><name type="primary" value="Brass: Birmingham"/><yearpublished value="2018"/></item>
            <item type="boardgame" id="499999"><name type="primary" value="Brass: Unranked Promo"/><yearpublished value="2026"/></item>
          </items>`);
      }
      throw new Error(`Unexpected URL: ${url}`);
    });

    setUrlSearch('tab=game');
    render(<App />);

    const input = screen.getByPlaceholderText(/search bgg games or enter id/i);
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: 'brass' } });

    const searchAllOption = await screen.findByRole('option', {
      name: /search all of bgg for "brass"/i,
    });
    fireEvent.click(searchAllOption);

    await waitFor(() => {
      expect(fetchSpy).toHaveBeenCalledWith(
        expect.stringContaining('/xmlapi2/search?query=brass&type=boardgame'),
        expect.anything(),
      );
    });

    expect(input).toHaveValue('brass');
    expect(await screen.findByRole('option', { name: /brass: unranked promo/i })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: /brass: birmingham/i })).toHaveTextContent('Rank #1');
    expect(screen.queryByRole('option', { name: /search all of bgg/i })).not.toBeInTheDocument();
  });

  it('automatically falls back to live /xmlapi2/search when static index returns fewer than 5 matches', async () => {
    setStaticGameIndexForTests([
      [224517, 'Brass: Birmingham', 2018, 1, 8.56],
      [28720, 'Brass: Lancashire', 2007, 20, 8.15],
    ]);

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = decodeURIComponent(String(input));
      if (url.includes('/xmlapi2/search')) {
        return createFetchResponse(`<?xml version="1.0" encoding="utf-8"?>
          <items total="1">
            <item type="boardgame" id="500001"><name type="primary" value="Brass: Future Edition"/><yearpublished value="2027"/></item>
          </items>`);
      }
      throw new Error(`Unexpected URL: ${url}`);
    });

    setUrlSearch('tab=game');
    render(<App />);

    const input = screen.getByPlaceholderText(/search bgg games or enter id/i);
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: 'brass' } });

    await waitFor(
      () => {
        expect(fetchSpy).toHaveBeenCalledWith(
          expect.stringContaining('/xmlapi2/search?query=brass&type=boardgame'),
          expect.anything(),
        );
      },
      { timeout: 2000 },
    );

    expect(await screen.findByRole('option', { name: /brass: future edition/i })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: /brass: birmingham/i })).toBeInTheDocument();
  });

  it('shows BGG Top 25 / 50 / 100 quick-load buttons on empty By Game tab, loads Top ranked IDs, and hides them once loaded', async () => {
    setStaticGameIndexForTests([
      [224517, 'Brass: Birmingham', 2018, 1, 8.56],
      [161936, 'Pandemic Legacy: Season 1', 2015, 2, 8.52],
      [174430, 'Gloomhaven', 2017, 3, 8.55],
    ]);

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = decodeURIComponent(String(input));
      if (url.includes('/xmlapi2/thing')) {
        return createFetchResponse(
          buildThingXml([
            { id: 224517, name: 'Brass: Birmingham', yearPublished: 2018 },
            { id: 161936, name: 'Pandemic Legacy: Season 1', yearPublished: 2015 },
            { id: 174430, name: 'Gloomhaven', yearPublished: 2017 },
          ]),
        );
      }
      throw new Error(`Unexpected URL: ${url}`);
    });

    setUrlSearch('tab=game');
    render(<App />);

    expect(screen.getByRole('button', { name: 'BGG Top 25' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'BGG Top 50' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'BGG Top 100' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'BGG Top 25' }));

    await waitFor(() => {
      expect(screen.getByRole('link', { name: /brass: birmingham/i })).toBeInTheDocument();
      expect(screen.getByRole('link', { name: /pandemic legacy: season 1/i })).toBeInTheDocument();
      expect(screen.getByRole('link', { name: /gloomhaven/i })).toBeInTheDocument();
    });

    expect(window.location.search).toContain('g=224517+161936+174430');
    expect(screen.queryByRole('button', { name: 'BGG Top 25' })).not.toBeInTheDocument();
  });

  it('shows a snackbar without console errors when clicking BGG Top 25 and the static index fails to load', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(createFetchResponse('Not Found', 404, 'Not Found'));

    setUrlSearch('tab=game');
    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: 'BGG Top 25' }));

    expect(await screen.findByText(/unable to load bgg top games index/i)).toBeInTheDocument();
    expect(warnSpy).not.toHaveBeenCalled();
    expect(errorSpy).not.toHaveBeenCalled();
  });

  it('shows Top ranked suggestions on focus (excluding selected games), filters from 1+ letter, and clarifies helper text when 1-2 letters have no ranked match', async () => {
    setStaticGameIndexForTests([
      [224517, 'Brass: Birmingham', 2018, 1, 8.56],
      [161936, 'Pandemic Legacy: Season 1', 2015, 2, 8.52],
      [174430, 'Gloomhaven', 2017, 3, 8.55],
    ]);

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = decodeURIComponent(String(input));
      if (url.includes('/xmlapi2/thing?id=224517')) {
        return createFetchResponse(
          buildThingXml([{ id: 224517, name: 'Brass: Birmingham', yearPublished: 2018 }]),
        );
      }
      throw new Error(`Unexpected URL: ${url}`);
    });

    setUrlSearch('tab=game');
    render(<App />);

    const input = screen.getByPlaceholderText(/search bgg games or enter id/i);
    fireEvent.focus(input);

    // Focusing an empty box shows top ranked suggestions immediately
    const initialOptions = await screen.findAllByRole('option');
    expect(initialOptions.map((o) => o.textContent)).toEqual([
      expect.stringContaining('Brass: Birmingham'),
      expect.stringContaining('Pandemic Legacy: Season 1'),
      expect.stringContaining('Gloomhaven'),
    ]);

    // Typing a single letter filters immediately with no misleading "Type at least 3 letters" text
    fireEvent.change(input, { target: { value: 'b' } });
    const filteredOptions = await screen.findAllByRole('option');
    expect(filteredOptions).toHaveLength(1);
    expect(filteredOptions[0]).toHaveTextContent('Brass: Birmingham');
    expect(screen.queryByText(/type at least 3 letters/i)).not.toBeInTheDocument();

    // Selecting Brass: Birmingham excludes it when re-opening the empty dropdown
    fireEvent.click(filteredOptions[0]);
    await waitFor(() => {
      expect(screen.getByRole('link', { name: /brass: birmingham/i })).toBeInTheDocument();
    });

    fireEvent.click(input);
    const remainingOptions = await screen.findAllByRole('option');
    expect(remainingOptions.map((o) => o.textContent)).toEqual([
      expect.stringContaining('Pandemic Legacy: Season 1'),
      expect.stringContaining('Gloomhaven'),
    ]);

    // Typing a 1-letter query with no ranked match shows the clarified helper text
    fireEvent.change(input, { target: { value: 'z' } });
    expect(
      await screen.findByText(/no ranked matches — type at least 3 letters to search all of bgg/i),
    ).toBeInTheDocument();

    const bggSearchCalls = fetchSpy.mock.calls.filter(([url]) =>
      String(url).includes('/xmlapi2/search'),
    );
    expect(bggSearchCalls).toHaveLength(0);
  });
});
