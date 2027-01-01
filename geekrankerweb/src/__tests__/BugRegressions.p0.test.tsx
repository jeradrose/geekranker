import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import App from '../App';
import { getRankings } from '../GrApi';
import { getGameUserRating } from '../Utilities';
import {
  BGG_QUEUED_XML,
  buildBggErrorXml,
  buildCollectionXml,
  buildThingXml,
  createFetchResponse,
} from './fixtures/bggXml';
import { setUrlSearch } from './testUtils';

const getRenderedGameNames = (): string[] =>
  Array.from(document.querySelectorAll('a[href*="boardgamegeek.com/boardgame/"]')).map(
    (link) => link.textContent?.trim() ?? '',
  );

afterEach(() => {
  vi.useRealTimers();
});

describe('P0 bug regressions (BUG-01..BUG-06)', () => {
  it('BUG-01: preserves loading state and disabled button during BGG HTTP 202 retry', async () => {
    vi.useFakeTimers();
    let collectionCalls = 0;

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/collection?username=alice')) {
        collectionCalls++;
        if (collectionCalls === 1) {
          return createFetchResponse(BGG_QUEUED_XML, 202, 'Accepted');
        }
        return createFetchResponse(buildCollectionXml([{ objectId: 174430, own: true, rating: 9 }]));
      }
      if (url.includes('/thing?id=')) {
        return createFetchResponse(buildThingXml([{ id: 174430, name: 'Gloomhaven' }]));
      }
      throw new Error(`Unexpected URL: ${url}`);
    });

    setUrlSearch('u=alice');
    render(<App />);

    // Allow initial fetch to resolve with 202 and schedule retry delay (4000ms)
    await vi.advanceTimersByTimeAsync(100);

    expect(collectionCalls).toBe(1);
    expect(screen.getByRole('button', { name: /loading games/i })).toBeDisabled();
    expect(screen.getByText(/loading users/i)).toBeInTheDocument();
    expect(screen.queryByText(/welcome to geek ranker/i)).not.toBeInTheDocument();

    // Advance past retry delay and verify final load succeeds
    await vi.advanceTimersByTimeAsync(5000);
    await vi.waitFor(() => {
      expect(screen.getByText('Gloomhaven')).toBeInTheDocument();
    });
  });

  it('BUG-02: handles nonexistent BGG username errors XML gracefully without crashing or freezing UI', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/collection?username=nonexistentuser999')) {
        return createFetchResponse(buildBggErrorXml('Invalid username specified'), 200);
      }
      throw new Error(`Unexpected URL: ${url}`);
    });

    render(<App />);
    fireEvent.change(screen.getByPlaceholderText('BGG Username(s)'), {
      target: { value: 'nonexistentuser999' },
    });
    fireEvent.click(screen.getByRole('button', { name: /load games/i }));

    await waitFor(
      () => {
        expect(screen.getByRole('button', { name: /^load games$/i })).toBeEnabled();
        expect(screen.queryByText(/loading users/i)).not.toBeInTheDocument();
        expect(screen.getByText(/nonexistentuser999/i)).toBeInTheDocument();
      },
      { timeout: 1500 },
    );
  });

  it('BUG-03 (single user): sorts unrated games below rated games when sorting by user rating', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/collection?username=alice')) {
        return createFetchResponse(
          buildCollectionXml([
            { objectId: 1, own: true, rating: 8 },
            { objectId: 2, own: true, rating: 6 },
            { objectId: 3, own: true, rating: 'N/A' },
          ]),
        );
      }
      if (url.includes('/thing?id=')) {
        return createFetchResponse(
          buildThingXml([
            { id: 1, name: 'Game A' },
            { id: 2, name: 'Game B' },
            { id: 3, name: 'Game C' },
          ]),
        );
      }
      throw new Error(`Unexpected URL: ${url}`);
    });

    setUrlSearch('u=alice');
    render(<App />);

    await waitFor(() => {
      expect(screen.getByText('Game A')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText('ALICE'));
    expect(getRenderedGameNames()).toEqual(['Game A', 'Game B', 'Game C']);
  });

  it('BUG-03 (multi user): sorts unrated games below rated games when sorting by combined User Rating', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/collection?username=alice')) {
        return createFetchResponse(
          buildCollectionXml([
            { objectId: 1, own: true, rating: 8 },
            { objectId: 2, own: true, rating: 6 },
            { objectId: 3, own: true, rating: 'N/A' },
          ]),
        );
      }
      if (url.includes('/collection?username=bob')) {
        return createFetchResponse(
          buildCollectionXml([
            { objectId: 1, own: true, rating: 'N/A' },
            { objectId: 2, own: true, rating: 'N/A' },
            { objectId: 3, own: true, rating: 'N/A' },
          ]),
        );
      }
      if (url.includes('/thing?id=')) {
        return createFetchResponse(
          buildThingXml([
            { id: 1, name: 'Game A' },
            { id: 2, name: 'Game B' },
            { id: 3, name: 'Game C' },
          ]),
        );
      }
      throw new Error(`Unexpected URL: ${url}`);
    });

    setUrlSearch('u=alice+bob');
    render(<App />);

    await waitFor(() => {
      expect(screen.getByText('Game A')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText('User Rating'));
    expect(getRenderedGameNames()).toEqual(['Game A', 'Game B', 'Game C']);
  });

  it('BUG-04: scopes active tab inputs and columns so previous username does not leak into By Game ID', async () => {
    let collectionCalls = 0;

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/collection?username=alice')) {
        collectionCalls++;
        return createFetchResponse(buildCollectionXml([{ objectId: 101, own: true, rating: 9 }]));
      }
      if (url.includes('/thing?id=')) {
        const items = [];
        if (url.includes('101')) {
          items.push({ id: 101, name: 'Owned Game', average: 7.5 });
        }
        if (url.includes('174430')) {
          items.push({ id: 174430, name: 'Gloomhaven', average: 8.6 });
        }
        return createFetchResponse(buildThingXml(items));
      }
      throw new Error(`Unexpected URL: ${url}`);
    });

    render(<App />);
    fireEvent.change(screen.getByPlaceholderText('BGG Username(s)'), { target: { value: 'alice' } });
    fireEvent.click(screen.getByRole('button', { name: /load games/i }));

    await waitFor(() => {
      expect(screen.getByText('Owned Game')).toBeInTheDocument();
    });
    expect(collectionCalls).toBe(1);

    fireEvent.click(screen.getByRole('tab', { name: /^games$/i }));
    const gameInput = screen.getByPlaceholderText(/search bgg games or enter id/i);
    fireEvent.change(gameInput, { target: { value: '174430' } });
    fireEvent.keyDown(gameInput, { key: 'Enter' });

    await waitFor(() => {
      expect(screen.getByRole('link', { name: /gloomhaven/i })).toBeInTheDocument();
    });

    expect(screen.queryByText('ALICE')).not.toBeInTheDocument();
    expect(collectionCalls).toBe(1);

    const gloomhavenLink = screen.getByRole('link', { name: /gloomhaven/i });
    const grIndexCell = gloomhavenLink.parentElement?.nextElementSibling;
    expect(grIndexCell?.textContent).toMatch(/^\d+\.\d{2}#1$/);
  });

  it('BUG-05: replaces expired user cache entries instead of duplicating UserStats', async () => {
    const expiredDate = new Date(Date.now() - 48 * 60 * 60 * 1000).toISOString();
    localStorage.setItem(
      'user-alice',
      JSON.stringify([
        {
          username: 'alice',
          gameId: 174430,
          rating: 7,
          rank: undefined,
          isOwned: true,
          isWishlisted: false,
          cacheDate: expiredDate,
          accessDate: expiredDate,
        },
      ]),
    );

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

    const result = await getRankings(['alice'], [], undefined, undefined, {}, vi.fn(), true, false, false);

    expect(result.games).toHaveLength(1);
    expect(result.games[0].userStats).toHaveLength(1);
    expect(getGameUserRating('alice', result.games[0])).toBe(9);
  });

  it('BUG-06: exposes Settings, [thing], Copy Link, and Download CSV controls as accessible buttons', () => {
    render(<App />);

    expect(screen.getByRole('button', { name: /settings/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /thing/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /shareable link/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /csv|download/i })).toBeInTheDocument();
  });
});
