import { render, screen } from '@testing-library/react';
import xml2js from 'xml2js';
import App from './App';
import { resetBrowserState, setUrlSearch } from './__tests__/testUtils';

test('renders Geek Ranker intro, Load Games button, and default By Username tab', () => {
  Object.defineProperty(document.documentElement, 'clientWidth', {
    value: 1280,
    configurable: true,
  });
  render(<App />);
  expect(screen.getByText(/welcome to geek ranker/i)).toBeInTheDocument();
  expect(screen.getByRole('button', { name: /load games/i })).toBeInTheDocument();
  expect(screen.getByRole('tab', { name: /by username/i })).toHaveAttribute('aria-selected', 'true');
});

test('parses XML via xml2js under Vitest', async () => {
  const parser = new xml2js.Parser();
  const parsed = await parser.parseStringPromise('<item id="174430"><name value="Gloomhaven" /></item>');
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
