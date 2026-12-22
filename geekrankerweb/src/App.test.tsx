import { render, screen } from '@testing-library/react';
import { parseXmlToJson } from './xmlParser';
import App from './App';
import { resetBrowserState, setUrlSearch } from './__tests__/testUtils';

test('renders Geek Ranker intro, Load Games button, and default By Username tab', () => {
  render(<App />);
  expect(screen.getByText(/welcome to geek ranker/i)).toBeInTheDocument();
  expect(screen.getByRole('button', { name: /load games/i })).toBeInTheDocument();
  expect(screen.getByRole('tab', { name: /by username/i })).toHaveAttribute('aria-selected', 'true');
});

test('parses XML via DOMParser helper under Vitest', () => {
  const parsed = parseXmlToJson<{ item: { $: { id: string }; name: Array<{ $: { value: string } }> } }>(
    '<item id="174430"><name value="Gloomhaven" /></item>',
  );
  expect(parsed.item.$.id).toBe('174430');
  expect(parsed.item.name[0].$.value).toBe('Gloomhaven');
});

test('test harness helpers update URL search params and reset browser state', () => {
  localStorage.setItem('test-key', 'value');
  setUrlSearch('tab=geeklist&gl=292379');
  expect(window.location.search).toBe('?tab=geeklist&gl=292379');

  resetBrowserState();
  expect(localStorage.getItem('test-key')).toBeNull();
  expect(window.location.search).toBe('');
});
