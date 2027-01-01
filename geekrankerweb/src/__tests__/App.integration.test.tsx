import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import App from '../App';
import {
  buildCollectionXml,
  buildGeekListXml,
  buildThingXml,
  buildThreadXml,
  createFetchResponse,
} from './fixtures/bggXml';
import { mockClipboard, mockObjectUrl, setUrlSearch, setViewportWidth } from './testUtils';

const sampleGamesXml = buildThingXml([
  {
    id: 174430,
    type: 'boardgame',
    name: 'Gloomhaven',
    yearPublished: 2017,
    minPlayTime: 60,
    maxPlayTime: 120,
    average: 8.6,
    bayesAverage: 8.3,
    averageWeight: 3.9,
    playerCountPolls: [
      { numPlayers: '2', best: 4, recommended: 6, notRecommended: 0 },
      { numPlayers: '3', best: 9, recommended: 1, notRecommended: 0 },
    ],
  },
  {
    id: 224517,
    type: 'boardgame',
    name: 'Azul',
    yearPublished: 2018,
    minPlayTime: 30,
    maxPlayTime: 45,
    average: 7.8,
    bayesAverage: 7.7,
    averageWeight: 1.8,
    playerCountPolls: [
      { numPlayers: '2', best: 9, recommended: 1, notRecommended: 0 },
      { numPlayers: '3', best: 5, recommended: 5, notRecommended: 0 },
    ],
  },
  {
    id: 250337,
    type: 'boardgameexpansion',
    name: 'Forgotten Circles',
    yearPublished: 2019,
    minPlayTime: 60,
    maxPlayTime: 120,
    average: 7.9,
    bayesAverage: 7.2,
    averageWeight: 4.1,
    playerCountPolls: [
      { numPlayers: '2', best: 3, recommended: 4, notRecommended: 3 },
      { numPlayers: '3', best: 6, recommended: 3, notRecommended: 1 },
    ],
  },
]);

const sampleCollectionXml = buildCollectionXml([
  { objectId: 174430, own: true, wishlist: false, rating: 9 },
  { objectId: 224517, own: true, wishlist: false, rating: 7 },
  { objectId: 250337, own: true, wishlist: false, rating: 8 },
]);

const mockSampleBggApi = () =>
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
    const url = String(input);
    if (url.includes('/collection?username=alice')) {
      return createFetchResponse(sampleCollectionXml);
    }
    if (url.includes('/thread?id=3029809')) {
      return createFetchResponse(
        buildThreadXml('Great Games', ['Check https://boardgamegeek.com/boardgame/174430 and https://boardgamegeek.com/boardgame/224517']),
      );
    }
    if (url.includes('/geeklist/292379')) {
      return createFetchResponse(
        buildGeekListXml(292379, 'Best Games List', [
          { objectId: 224517 },
          { objectId: 174430 },
        ]),
      );
    }
    if (url.includes('/thing?id=')) {
      return createFetchResponse(sampleGamesXml);
    }
    throw new Error(`Unexpected URL: ${url}`);
  });

const getRenderedGameNames = (): string[] =>
  Array.from(document.querySelectorAll('a[href*="boardgamegeek.com/boardgame/"]')).map(
    (link) => link.textContent?.trim() ?? '',
  );

describe('App integration', () => {
  it('renders intro cards for all 5 tabs and toggles tips', () => {
    render(<App />);

    expect(screen.getByText(/welcome to geek ranker/i)).toBeInTheDocument();
    fireEvent.click(screen.getByText(/click here to toggle tips/i));
    expect(screen.getByText(/just type your bgg username above/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: /^thread$/i }));
    expect(screen.getByText(/compare games mentioned in a bgg thread/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: /^geeklist$/i }));
    expect(screen.getByText(/view all games in a geeklist/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: /^games$/i }));
    expect(screen.getByText(/search for any bgg game by name or enter its id/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: /^multi$/i }));
    expect(screen.getByText(/basically everything you can do on geek ranker/i)).toBeInTheDocument();
  });

  it('renders all 5 compact mode tabs directly on 375px mobile without a dropdown and switches in 1 tap', () => {
    setViewportWidth(375);
    render(<App />);

    expect(screen.queryByLabelText('Select mode')).not.toBeInTheDocument();
    expect(screen.getAllByRole('tab').map((el) => el.textContent)).toEqual([
      'Users',
      'Games',
      'GeekList',
      'Thread',
      'Multi',
    ]);

    fireEvent.click(screen.getByRole('tab', { name: /^games$/i }));
    expect(screen.getByRole('tab', { name: /^games$/i })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByText(/search for any bgg game by name or enter its id/i)).toBeInTheDocument();
  });

  it('loads a user collection via input and Load Games button', async () => {
    mockSampleBggApi();
    render(<App />);

    fireEvent.change(screen.getByPlaceholderText('BGG Username(s)'), { target: { value: 'alice' } });
    fireEvent.click(screen.getByRole('button', { name: /load games/i }));

    await waitFor(() => {
      expect(screen.getByRole('link', { name: /gloomhaven/i })).toBeInTheDocument();
      expect(screen.getByRole('link', { name: /azul/i })).toBeInTheDocument();
    });
    expect(window.location.search).toContain('u=alice');
    expect(screen.queryByText('Forgotten Circles')).not.toBeInTheDocument();
  });

  it('loads games from URL query params across Thread, GeekList, and Game ID tabs', async () => {
    mockSampleBggApi();

    setUrlSearch('tab=thread&t=3029809');
    const { unmount } = render(<App />);
    await waitFor(() => {
      expect(screen.getByText('Gloomhaven')).toBeInTheDocument();
      expect(screen.getByText('Azul')).toBeInTheDocument();
      expect(screen.getByText('Great Games')).toBeInTheDocument();
    });
    unmount();

    setUrlSearch('tab=geeklist&gl=292379');
    const glView = render(<App />);
    await waitFor(() => {
      expect(screen.getByText('Gloomhaven')).toBeInTheDocument();
      expect(screen.getByText('Best Games List')).toBeInTheDocument();
    });
    glView.unmount();

    setUrlSearch('tab=game&g=174430');
    render(<App />);
    await waitFor(() => {
      expect(screen.getByText('Gloomhaven')).toBeInTheDocument();
    });
  });

  it('filters base/expansions and Game IDs via Settings drawer in Advanced tab', async () => {
    mockSampleBggApi();
    setUrlSearch('tab=advanced&u=alice&g=174430');
    render(<App />);

    await waitFor(() => {
      expect(screen.getByRole('link', { name: /gloomhaven/i })).toBeInTheDocument();
      expect(screen.getByRole('link', { name: /azul/i })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByTestId('SettingsIcon'));
    const drawer = screen.getByRole('presentation');

    // Enable expansions
    const expansionSwitch = within(drawer).getByLabelText('Expansions');
    fireEvent.click(expansionSwitch);
    await waitFor(() => {
      expect(screen.getByText('Forgotten Circles')).toBeInTheDocument();
    });

    // Filter to only selected game ID (174430)
    fireEvent.click(within(drawer).getByLabelText('Only Selected'));
    await waitFor(() => {
      expect(getRenderedGameNames()).toEqual(['Gloomhaven']);
    });

    // Hide selected game ID (174430)
    fireEvent.click(within(drawer).getByLabelText('Hide Selected'));
    await waitFor(() => {
      expect(getRenderedGameNames()).not.toContain('Gloomhaven');
      expect(getRenderedGameNames()).toContain('Azul');
    });
  });

  it('sorts rows by column headers and updates URL params on score meeple toggles', async () => {
    mockSampleBggApi();
    setUrlSearch('u=alice&sw=1&st=1&sy=1');
    render(<App />);

    await waitFor(() => {
      expect(screen.getByRole('link', { name: /gloomhaven/i })).toBeInTheDocument();
      expect(screen.getByRole('link', { name: /azul/i })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText('Game'));
    expect(getRenderedGameNames()).toEqual(['Azul', 'Gloomhaven']);

    fireEvent.click(screen.getByText('Average Rating'));
    expect(getRenderedGameNames()).toEqual(['Gloomhaven', 'Azul']);

    fireEvent.click(screen.getByText('2-Player'));
    expect(getRenderedGameNames()).toEqual(['Azul', 'Gloomhaven']);

    fireEvent.click(screen.getByText('Weight'));
    expect(getRenderedGameNames()).toEqual(['Gloomhaven', 'Azul']);

    fireEvent.click(screen.getByText('Time'));
    expect(getRenderedGameNames()).toEqual(['Gloomhaven', 'Azul']);

    fireEvent.click(screen.getByText('Year'));
    expect(getRenderedGameNames()).toEqual(['Azul', 'Gloomhaven']);

    // Toggle ALICE meeple off
    const includedMeeples = screen.getAllByRole('img', { name: 'Included in the GR Index' });
    fireEvent.click(includedMeeples[0]);
    expect(window.location.search).toContain('scur=0');
  });

  it('supports [thing], share link, and CSV export actions', async () => {
    mockSampleBggApi();
    const { writeText } = mockClipboard();
    const { createObjectURL } = mockObjectUrl();
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

    setUrlSearch('u=alice');
    render(<App />);

    await waitFor(() => {
      expect(screen.getByText('Gloomhaven')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText('[thing]'));
    expect(writeText).toHaveBeenCalledWith(expect.stringContaining('[thing=174430]Gloomhaven[/thing]'));
    expect(screen.getByText(/bgg thing links copied to clipboard/i)).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('LinkIcon'));
    expect(writeText).toHaveBeenLastCalledWith(expect.stringContaining('u=alice'));

    fireEvent.click(screen.getByTestId('DownloadIcon'));
    expect(createObjectURL).toHaveBeenCalledTimes(1);
    expect(clickSpy).toHaveBeenCalledTimes(1);
  });

  it('extracts thread ID when pasting a BGG thread URL without www', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('tab', { name: /^thread$/i }));

    const threadInput = screen.getByPlaceholderText('BGG Thread - Enter the ID, or paste a link!');
    fireEvent.paste(threadInput, {
      clipboardData: {
        getData: () => 'https://boardgamegeek.com/thread/3029809/example',
      },
    });

    expect(threadInput).toHaveValue('3029809');
  });
});
