import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import App from '../App';
import { setUrlSearch } from './testUtils';

const pasteText = (element: HTMLElement, text: string) =>
  fireEvent.paste(element, {
    clipboardData: {
      getData: (type: string) => (type === 'text/plain' || type === 'Text' ? text : ''),
    },
  });

describe('Smart paste UX and URL tab auto-switching', () => {
  it('appends pasted Game IDs, BGG URLs, and [thing] tags without wiping existing list, and replaces on full selection', () => {
    setUrlSearch('tab=game');
    render(<App />);

    const gameInput = screen.getByPlaceholderText('BGG Game ID(s)') as HTMLInputElement;
    fireEvent.change(gameInput, { target: { value: '174430' } });
    gameInput.setSelectionRange(6, 6);

    pasteText(gameInput, 'https://boardgamegeek.com/boardgame/68448/7-wonders');
    expect(gameInput).toHaveValue('174430 68448');

    gameInput.setSelectionRange(gameInput.value.length, gameInput.value.length);
    pasteText(gameInput, '[thing=224517]Brass: Birmingham (2018)[/thing]');
    expect(gameInput).toHaveValue('174430 68448 224517');

    // Full selection replaces entire list
    gameInput.setSelectionRange(0, gameInput.value.length);
    pasteText(gameInput, '167791');
    expect(gameInput).toHaveValue('167791');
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

  it('auto-switches from By Game ID to By Thread when pasting a Thread URL', () => {
    setUrlSearch('tab=game');
    render(<App />);

    const gameInput = screen.getByPlaceholderText('BGG Game ID(s)');
    pasteText(gameInput, 'http://m.boardgamegeek.com/thread/3029809');

    expect(screen.getByPlaceholderText(/bgg thread/i)).toHaveValue('3029809');
    expect(screen.getByText('Switched to By Thread for pasted link')).toBeInTheDocument();
  });

  it('auto-switches from By Username to By Game ID when pasting a Game URL', () => {
    setUrlSearch('tab=user');
    render(<App />);

    const userInput = screen.getByPlaceholderText('BGG Username(s)');
    pasteText(userInput, 'https://boardgamegeek.com/boardgame/68448/7-wonders');

    expect(screen.getByPlaceholderText('BGG Game ID(s)')).toHaveValue('68448');
    expect(screen.getByText('Switched to By Game ID for pasted link')).toBeInTheDocument();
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
