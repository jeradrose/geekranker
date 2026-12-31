import React from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../App';
import { clearBggSearchCache } from '../BggApi';
import {
  buildCollectionXml,
  buildThingXml,
  createFetchResponse,
} from './fixtures/bggXml';
import { resetBrowserState, setUrlSearch, setViewportWidth } from './testUtils';

const isBenignTestEnvWarning = (message: string): boolean =>
  message.includes('not wrapped in act(...)') ||
  message.includes('Not implemented: navigation');

const formatConsoleArgs = (args: unknown[]): string =>
  args
    .map((arg) => (typeof arg === 'string' ? arg : arg instanceof Error ? arg.message : String(arg)))
    .join(' ');

const mockMultiUserApi = () =>
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
    const url = decodeURIComponent(String(input));
    if (url.includes('/collection?username=alice')) {
      return createFetchResponse(
        buildCollectionXml([
          { objectId: 174430, own: true, wantToPlay: true, rating: 9, numPlays: 5 },
          { objectId: 224517, own: true, wishlist: true, rating: 8.5, numPlays: 2 },
          { objectId: 250337, own: true, rating: 7 },
        ]),
      );
    }
    if (url.includes('/collection?username=bob')) {
      return createFetchResponse(
        buildCollectionXml([
          { objectId: 174430, own: true, rating: 8, numPlays: 3 },
          { objectId: 224517, wantToPlay: true, rating: 9.5, numPlays: 1 },
        ]),
      );
    }
    if (url.includes('/xmlapi2/search')) {
      return createFetchResponse(`<?xml version="1.0" encoding="utf-8"?>
        <items total="3">
          <item type="boardgame" id="342550"><name type="primary" value="Amazonas"/><yearpublished value="2022"/></item>
          <item type="boardgame" id="15157"><name type="primary" value="Amazonas"/><yearpublished value="2005"/></item>
          <item type="boardgame" id="224517"><name type="primary" value="Brass: Birmingham"/><yearpublished value="2018"/></item>
        </items>`);
    }
    if (url.includes('/xmlapi2/thing')) {
      return createFetchResponse(
        buildThingXml([
          {
            id: 174430,
            name: 'Gloomhaven',
            average: 8.6,
            bayesAverage: 8.4,
            averageWeight: 3.9,
            minPlayTime: 60,
            maxPlayTime: 120,
            yearPublished: 2017,
            playerCountPolls: [{ numPlayers: '2', best: 5, recommended: 10, notRecommended: 1 }],
          },
          {
            id: 224517,
            name: 'Brass: Birmingham',
            average: 8.7,
            bayesAverage: 8.5,
            averageWeight: 3.9,
            minPlayTime: 60,
            maxPlayTime: 120,
            yearPublished: 2018,
            playerCountPolls: [{ numPlayers: '3', best: 20, recommended: 5, notRecommended: 0 }],
          },
          {
            id: 250337,
            type: 'boardgameexpansion',
            name: 'Forgotten Circles',
            average: 7.4,
            bayesAverage: 7.0,
            averageWeight: 4.1,
            minPlayTime: 60,
            maxPlayTime: 120,
            yearPublished: 2019,
          },
        ]),
      );
    }
    throw new Error(`Unexpected URL: ${url}`);
  });

describe('Runtime console warning audit', () => {
  let warnSpy: ReturnType<typeof vi.spyOn>;
  let errorSpy: ReturnType<typeof vi.spyOn>;
  let warnings: string[];
  let errors: string[];

  beforeEach(() => {
    resetBrowserState();
    clearBggSearchCache();
    warnings = [];
    errors = [];
    warnSpy = vi.spyOn(console, 'warn').mockImplementation((...args: unknown[]) => {
      const msg = formatConsoleArgs(args);
      if (!isBenignTestEnvWarning(msg)) warnings.push(msg);
    });
    errorSpy = vi.spyOn(console, 'error').mockImplementation((...args: unknown[]) => {
      const msg = formatConsoleArgs(args);
      if (!isBenignTestEnvWarning(msg)) errors.push(msg);
    });
  });

  afterEach(() => {
    warnSpy.mockRestore();
    errorSpy.mockRestore();
  });

  it('emits no console warnings or errors across desktop StrictMode flows', async () => {
    mockMultiUserApi();
    setViewportWidth(1280);
    setUrlSearch('u=alice+bob&sst=1&spl=1');

    render(
      <React.StrictMode>
        <App />
      </React.StrictMode>,
    );

    await waitFor(() => {
      expect(screen.getByRole('link', { name: /gloomhaven/i })).toBeInTheDocument();
      expect(screen.getByRole('link', { name: /brass: birmingham/i })).toBeInTheDocument();
    });

    // Toggle sort & meeple
    fireEvent.click(screen.getByText('Average Rating'));
    const meeples = screen.getAllByRole('img', { name: /included in the gr index/i });
    fireEvent.click(meeples[0]);

    // Open GR Index, Status, and Plays poppers
    fireEvent.click(screen.getByLabelText('GR Index breakdown for Gloomhaven'));
    expect(await screen.findByText(/gr index breakdown/i)).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText('Collection status breakdown for Gloomhaven'));
    expect(await screen.findByText('Collection Status')).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText('Plays breakdown for Gloomhaven'));
    expect(await screen.findByText(/plays — 8 total/i)).toBeInTheDocument();

    // Open & close GameDetailDrawer
    fireEvent.click(screen.getByRole('link', { name: /gloomhaven/i }));
    expect(await screen.findByText('Open on BGG')).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText('Close game details'));

    // Hide & undo a game
    fireEvent.click(screen.getByLabelText('Hide Brass: Birmingham'));
    expect(await screen.findByRole('button', { name: 'UNDO' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'UNDO' }));

    // Settings drawer: toggle Show all settings, change sort, player counts, range filters
    fireEvent.click(screen.getByLabelText('Open settings'));
    const drawer = screen.getByRole('presentation');
    fireEvent.click(within(drawer).getByLabelText('Show all settings'));
    fireEvent.click(within(drawer).getByLabelText('Column 5 player'));
    fireEvent.change(within(drawer).getByLabelText('Min weight'), { target: { value: '2' } });
    fireEvent.click(within(drawer).getByLabelText('Close settings'));

    // Switch through remaining tabs
    fireEvent.click(screen.getByRole('tab', { name: /by thread/i }));
    fireEvent.click(screen.getByRole('tab', { name: /by geeklist/i }));
    fireEvent.click(screen.getByRole('tab', { name: /by game/i }));

    // Game autocomplete with duplicate titles + select + remove + clear
    const gameInput = screen.getByPlaceholderText(/search bgg games or enter id/i);
    fireEvent.focus(gameInput);
    fireEvent.change(gameInput, { target: { value: 'amazon' } });
    const brassOpt = await screen.findByRole('option', { name: /brass: birmingham/i });
    fireEvent.click(brassOpt);
    await waitFor(() => {
      expect(screen.getByRole('link', { name: /brass: birmingham/i })).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: /clear list/i }));

    fireEvent.click(screen.getByRole('tab', { name: /advanced/i }));

    expect(warnings).toEqual([]);
    expect(errors).toEqual([]);
  }, 15000);

  it('sanitizes invalid ?tab param and invalid localStorage.gamesPerPage without MUI warnings on mobile', async () => {
    mockMultiUserApi();
    setViewportWidth(375);
    localStorage.setItem('gamesPerPage', '10');
    localStorage.setItem('singleColumnView', 'true');
    setUrlSearch('tab=bogus&u=alice');

    render(
      <React.StrictMode>
        <App />
      </React.StrictMode>,
    );

    await waitFor(() => {
      expect(screen.getByRole('link', { name: /gloomhaven/i })).toBeInTheDocument();
    });

    expect(window.location.search).not.toContain('tab=bogus');
    expect(warnings).toEqual([]);
    expect(errors).toEqual([]);
  });
});
