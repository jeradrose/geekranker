import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../App';
import { buildCollectionXml, buildThingXml, createFetchResponse } from './fixtures/bggXml';
import { resetBrowserState, setUrlSearch } from './testUtils';

describe('TECH-08: table rendering performance', () => {
  beforeEach(() => {
    resetBrowserState();
    vi.stubEnv('REACT_APP_BGG_PROXY_URL', '');
    localStorage.setItem('gamesPerPage', '200');
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('does not re-render GameRanker when typing in the username input with 200 loaded games', async () => {
    const games = Array.from({ length: 200 }, (_, i) => ({
      id: i + 1,
      name: `Board Game ${i + 1}`,
      average: 7 + (i % 30) / 10,
      bayesAverage: 6.5 + (i % 20) / 10,
      averageWeight: 1.5 + (i % 30) / 10,
    }));

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/collection?username=alice')) {
        return createFetchResponse(
          buildCollectionXml(games.map((g) => ({ objectId: g.id, own: true, rating: 8 }))),
        );
      }
      if (url.includes('/thing?id=')) {
        const match = url.match(/id=([^&]+)/);
        const requestedIds = new Set((match?.[1] ?? '').split(',').map((id) => parseInt(id, 10)));
        return createFetchResponse(buildThingXml(games.filter((g) => requestedIds.has(g.id))));
      }
      throw new Error(`Unexpected URL: ${url}`);
    });

    setUrlSearch('u=alice');
    render(<App />);

    expect(await screen.findByText('Board Game 1')).toBeInTheDocument();
    expect(screen.getByText('1 - 200 (of 200)')).toBeInTheDocument();

    const tableInner = document.querySelector('[data-render-count]') as HTMLElement;
    expect(tableInner).not.toBeNull();
    const initialRenderCount = Number(tableInner.getAttribute('data-render-count'));

    const usernameInput = screen.getByPlaceholderText('BGG Username(s)');
    fireEvent.change(usernameInput, { target: { value: 'alicex' } });
    fireEvent.change(usernameInput, { target: { value: 'alicexy' } });
    fireEvent.change(usernameInput, { target: { value: 'alicexyz' } });

    expect(Number(tableInner.getAttribute('data-render-count'))).toBe(initialRenderCount);

    // Quick search still filters properly with useDeferredValue
    fireEvent.change(screen.getByPlaceholderText('Find game...'), { target: { value: 'Board Game 199' } });
    await waitFor(() => {
      expect(screen.getByText('Board Game 199')).toBeInTheDocument();
      expect(screen.queryByText('Board Game 1')).not.toBeInTheDocument();
    });
    expect(Number(tableInner.getAttribute('data-render-count'))).toBeGreaterThan(initialRenderCount);

    // Sorting still works properly
    fireEvent.change(screen.getByPlaceholderText('Find game...'), { target: { value: '' } });
    await waitFor(() => {
      expect(screen.getByText('Board Game 1')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByText('Game'));
    expect(Number(tableInner.getAttribute('data-render-count'))).toBeGreaterThan(initialRenderCount + 1);
  }, 15000);
});
