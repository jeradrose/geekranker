import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import App from '../App';
import * as GrApi from '../GrApi';
import {
  buildCollectionXml,
  buildThingXml,
  createFetchResponse,
} from './fixtures/bggXml';
import { setUrlSearch } from './testUtils';

afterEach(() => {
  vi.useRealTimers();
});

describe('Loading resilience', () => {
  it('BUG-18 (StrictMode): avoids intro flash and aborts the superseded StrictMode fetch', async () => {
    const collectionSignals: Array<AbortSignal | undefined> = [];

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.includes('/collection?username=alice')) {
        const signal = init?.signal ?? undefined;
        collectionSignals.push(signal);
        return await new Promise<Response>((resolve, reject) => {
          const onAbort = () => reject(new DOMException('Aborted', 'AbortError'));
          if (signal?.aborted) {
            onAbort();
            return;
          }
          signal?.addEventListener('abort', onAbort, { once: true });
          setTimeout(() => {
            signal?.removeEventListener('abort', onAbort);
            resolve(createFetchResponse(buildCollectionXml([{ objectId: 174430, own: true, rating: 9 }])));
          }, 20);
        });
      }
      if (url.includes('/thing?id=174430')) {
        return createFetchResponse(buildThingXml([{ id: 174430, name: 'Gloomhaven' }]));
      }
      throw new Error(`Unexpected URL: ${url}`);
    });

    setUrlSearch('u=alice');
    render(
      <React.StrictMode>
        <App />
      </React.StrictMode>,
    );

    expect(screen.queryByText(/welcome to geek ranker/i)).not.toBeInTheDocument();
    expect(screen.getByText(/loading users/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /loading games/i })).toBeDisabled();

    await waitFor(() => {
      expect(screen.getByText('Gloomhaven')).toBeInTheDocument();
    });

    expect(collectionSignals).toHaveLength(2);
    expect(collectionSignals[0]?.aborted).toBe(true);
    expect(collectionSignals[1]?.aborted).toBe(false);
    expect(screen.getByRole('button', { name: /^load games$/i })).toBeEnabled();
  });

  it('BUG-18 (mid-load change): aborts previous load so stale results never overwrite newer results', async () => {
    let aliceSignal: AbortSignal | undefined;
    let resolveAlice!: (response: Response) => void;

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.includes('/collection?username=alice')) {
        aliceSignal = init?.signal ?? undefined;
        return await new Promise<Response>((resolve) => {
          resolveAlice = resolve;
        });
      }
      if (url.includes('/collection?username=bob')) {
        return createFetchResponse(buildCollectionXml([{ objectId: 224517, own: true, rating: 8 }]));
      }
      if (url.includes('/thing?id=174430')) {
        return createFetchResponse(buildThingXml([{ id: 174430, name: 'Alice Game' }]));
      }
      if (url.includes('/thing?id=224517')) {
        return createFetchResponse(buildThingXml([{ id: 224517, name: 'Bob Game' }]));
      }
      throw new Error(`Unexpected URL: ${url}`);
    });

    render(<App />);
    const input = screen.getByPlaceholderText('BGG Username(s)');
    fireEvent.change(input, { target: { value: 'alice' } });
    fireEvent.click(screen.getByRole('button', { name: /load games/i }));

    await waitFor(() => {
      expect(aliceSignal).toBeDefined();
    });

    fireEvent.change(input, { target: { value: 'bob' } });
    expect(screen.getByRole('button', { name: /loading games/i })).toBeDisabled();
    // Load Games button is disabled while loading, so trigger via Enter key
    fireEvent.keyDown(input, { key: 'Enter' });

    await waitFor(() => {
      expect(screen.getByText('Bob Game')).toBeInTheDocument();
    });

    expect(aliceSignal?.aborted).toBe(true);

    // Resolve stale alice request after bob has rendered
    resolveAlice(createFetchResponse(buildCollectionXml([{ objectId: 174430, own: true, rating: 9 }])));
    await Promise.resolve();
    await new Promise((r) => setTimeout(r, 20));

    expect(screen.getByText('Bob Game')).toBeInTheDocument();
    expect(screen.queryByText('Alice Game')).not.toBeInTheDocument();
  });

  it('retries HTTP 202 responses even when the body omits the standard queued text', async () => {
    vi.useFakeTimers();
    let collectionCalls = 0;

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/collection?username=alice')) {
        collectionCalls++;
        if (collectionCalls === 1) {
          return createFetchResponse('<message>Queued</message>', 202, 'Accepted');
        }
        return createFetchResponse(buildCollectionXml([{ objectId: 174430, own: true, rating: 9 }]));
      }
      if (url.includes('/thing?id=174430')) {
        return createFetchResponse(buildThingXml([{ id: 174430, name: 'Gloomhaven' }]));
      }
      throw new Error(`Unexpected URL: ${url}`);
    });

    setUrlSearch('u=alice');
    render(<App />);

    await vi.advanceTimersByTimeAsync(100);
    expect(collectionCalls).toBe(1);
    expect(screen.getByText(/loading users/i)).toBeInTheDocument();
    expect(screen.queryByText(/welcome to geek ranker/i)).not.toBeInTheDocument();

    await vi.advanceTimersByTimeAsync(5000);
    expect(collectionCalls).toBe(2);
    expect(screen.getByText('Gloomhaven')).toBeInTheDocument();
  });

  it('recovers from corrupt JSON in localStorage by re-fetching from BGG', async () => {
    localStorage.setItem('user-alice', '{bad json');
    localStorage.setItem('game-174430', 'not-json');
    localStorage.setItem('game-expirations', '{');

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/collection?username=alice')) {
        return createFetchResponse(buildCollectionXml([{ objectId: 174430, own: true, rating: 9 }]));
      }
      if (url.includes('/thing?id=174430')) {
        return createFetchResponse(buildThingXml([{ id: 174430, name: 'Gloomhaven' }]));
      }
      throw new Error(`Unexpected URL: ${url}`);
    });

    setUrlSearch('u=alice');
    render(<App />);

    await waitFor(() => {
      expect(screen.getByText('Gloomhaven')).toBeInTheDocument();
    });
  });

  it('handles sparse BGG collection XML missing stats and status without throwing', async () => {
    const sparseCollectionXml = `<?xml version="1.0" encoding="utf-8"?>
<items totalitems="1">
  <item objecttype="thing" objectid="174430" subtype="boardgame">
    <name>Sparse Game</name>
  </item>
</items>`;

    vi.spyOn(globalThis, 'fetch').mockResolvedValue(createFetchResponse(sparseCollectionXml));

    const stats = await GrApi.getUsers(['alice'], [], {}, vi.fn());
    expect(stats).toHaveLength(1);
    expect(stats[0]).toMatchObject({
      username: 'alice',
      gameId: 174430,
      isOwned: false,
      isWishlisted: false,
      rating: undefined,
    });
  });

  it('shows an error banner on unexpected non-BGG errors instead of reverting to the tip page', async () => {
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(GrApi, 'getRankings').mockRejectedValue(new Error('Unexpected boom'));

    setUrlSearch('u=alice');
    render(<App />);

    await waitFor(() => {
      expect(screen.getByText(/an unexpected error occurred while loading games/i)).toBeInTheDocument();
    });

    expect(screen.queryByText(/welcome to geek ranker/i)).not.toBeInTheDocument();
    expect(consoleErrorSpy).toHaveBeenCalled();
  });

  it('centers the spinner and anchors the loader inside a relative container during indeterminate loading', () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(() => new Promise(() => {}));

    setUrlSearch('u=alice');
    render(<App />);

    const meepleImg = screen.getByText(/loading users/i).querySelector('img');
    expect(meepleImg).not.toBeNull();

    const meepleWrapper = meepleImg!.parentElement!;
    const loaderContainer = meepleWrapper.parentElement!;
    const gameProgress = loaderContainer.parentElement!;

    expect(getComputedStyle(gameProgress).justifyContent).toBe('center');
    expect(getComputedStyle(loaderContainer).position).toBe('relative');
    expect(getComputedStyle(meepleWrapper).position).toBe('absolute');
  });
});
