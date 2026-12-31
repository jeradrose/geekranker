import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../App';
import { buildThingXml, createFetchResponse } from './fixtures/bggXml';
import { resetBrowserState, setUrlSearch } from './testUtils';

const pasteText = (element: HTMLElement, text: string) =>
  fireEvent.paste(element, {
    clipboardData: {
      getData: (type: string) => (type === 'text/plain' || type === 'Text' ? text : ''),
    },
  });

describe('Smart paste UX and URL tab auto-switching', () => {
  beforeEach(() => {
    resetBrowserState();
    vi.stubEnv('REACT_APP_BGG_PROXY_URL', '');
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = decodeURIComponent(String(input));
      if (url.includes('/xmlapi2/thing')) {
        return createFetchResponse(
          buildThingXml([
            { id: 174430, name: 'Gloomhaven' },
            { id: 68448, name: '7 Wonders' },
            { id: 224517, name: 'Brass: Birmingham' },
          ]),
        );
      }
      throw new Error(`Unexpected URL: ${url}`);
    });
  });

  it('auto-loads deduped pasted Game IDs, BGG URLs, and [thing] tags on By Game, and clears them via Clear List', async () => {
    setUrlSearch('tab=game');
    render(<App />);

    const gameInput = screen.getByPlaceholderText(/search bgg games or enter id/i) as HTMLInputElement;
    pasteText(gameInput, '174430');
    await waitFor(() => {
      expect(window.location.search).toContain('g=174430');
    });

    pasteText(gameInput, 'https://boardgamegeek.com/boardgame/68448/7-wonders');
    await waitFor(() => {
      expect(window.location.search).toContain('g=174430+68448');
    });

    pasteText(gameInput, '[thing=224517]Brass: Birmingham (2018)[/thing] 68448');
    await waitFor(() => {
      expect(window.location.search).toContain('g=174430+68448+224517');
    });

    fireEvent.click(screen.getByRole('button', { name: /clear list/i }));
    await waitFor(() => {
      expect(window.location.search).not.toContain('g=');
    });
  });

  it('appends decoded and quoted usernames when pasting BGG user URLs on By Username', () => {
    setUrlSearch('tab=user');
    render(<App />);

    const userInput = screen.getByPlaceholderText('BGG Username(s)') as HTMLInputElement;
    fireEvent.change(userInput, { target: { value: 'jader201' } });
    userInput.setSelectionRange(8, 8);

    pasteText(userInput, 'https://boardgamegeek.com/user/Team%20Pixie');
    expect(userInput).toHaveValue('jader201 "Team Pixie"');
  });

  it('auto-switches from By Username to By GeekList when pasting a GeekList URL', () => {
    setUrlSearch('tab=user');
    render(<App />);

    const userInput = screen.getByPlaceholderText('BGG Username(s)');
    pasteText(userInput, 'https://boardgamegeek.com/geeklist/292379');

    expect(screen.getByPlaceholderText(/bgg geeklist/i)).toHaveValue('292379');
    expect(screen.getByText('Switched to By GeekList for pasted link')).toBeInTheDocument();
  });

  it('auto-switches from By Game to By Thread when pasting a Thread URL', () => {
    setUrlSearch('tab=game');
    render(<App />);

    const gameInput = screen.getByPlaceholderText(/search bgg games or enter id/i);
    pasteText(gameInput, 'http://m.boardgamegeek.com/thread/3029809');

    expect(screen.getByPlaceholderText(/bgg thread/i)).toHaveValue('3029809');
    expect(screen.getByText('Switched to By Thread for pasted link')).toBeInTheDocument();
  });

  it('auto-switches from By Username to By Game when pasting a Game URL', async () => {
    setUrlSearch('tab=user');
    render(<App />);

    const userInput = screen.getByPlaceholderText('BGG Username(s)');
    pasteText(userInput, 'https://boardgamegeek.com/boardgame/68448/7-wonders');

    expect(screen.getByText('Switched to By Game for pasted link')).toBeInTheDocument();
    await waitFor(() => {
      expect(window.location.search).toContain('g=68448');
    });
  });

  it('auto-switches from By GeekList to By Username when pasting a User URL', () => {
    setUrlSearch('tab=geeklist');
    render(<App />);

    const glInput = screen.getByPlaceholderText(/bgg geeklist/i);
    pasteText(glInput, 'https://www.boardgamegeek.com/collection/user/Team+Pixie?own=1');

    expect(screen.getByPlaceholderText('BGG Username(s)')).toHaveValue('"Team Pixie"');
    expect(screen.getByText('Switched to By Username for pasted link')).toBeInTheDocument();
  });

  it('stays on Advanced tab and routes pasted Thread URL into Thread field', () => {
    setUrlSearch('tab=advanced');
    render(<App />);

    const userInput = screen.getByLabelText('BGG Username(s)');
    pasteText(userInput, 'https://boardgamegeek.com/thread/3029809');

    expect(screen.getByRole('tab', { name: /advanced/i })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByLabelText(/bgg thread/i)).toHaveValue('3029809');
    expect(screen.getByText('Pasted link into Thread field')).toBeInTheDocument();
  });
});
