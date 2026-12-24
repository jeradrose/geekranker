import { afterEach, describe, expect, it, vi } from 'vitest';
import { getBggCollection, getBggGames, getBggGeekList, getBggThread, rewriteUrlForProxy, shouldUseDevLocalProxy } from '../BggApi';
import { ApiState, SetApiState } from '../Utilities';
import {
  BGG_QUEUED_XML,
  buildCollectionXml,
  buildGeekListXml,
  buildThingXml,
  buildThreadXml,
  createFetchResponse,
} from './fixtures/bggXml';

const createMockSetApiState = (initialState: ApiState = {}) => {
  let state: ApiState = initialState;
  const setApiState = vi.fn<SetApiState>((updater) => {
    state = typeof updater === 'function' ? updater(state) : updater;
  });
  return { setApiState, getState: () => state };
};

afterEach(() => {
  vi.useRealTimers();
});

describe('BggApi', () => {
  it('fetches games from xmlapi2/thing and parses response', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(createFetchResponse(buildThingXml([{ id: 174430, name: 'Gloomhaven' }, { id: 224517, name: 'Brass: Birmingham' }])));
    const { setApiState } = createMockSetApiState();

    const games = await getBggGames([174430, 224517], {}, setApiState);

    expect(fetchSpy).toHaveBeenCalledWith('https://boardgamegeek.com/xmlapi2/thing?id=174430,224517&stats=1', undefined);
    expect(games).toHaveLength(2);
    expect(games[0].$.id).toBe('174430');
    expect(games[1].name[0].$.value).toBe('Brass: Birmingham');
  });

  it('sets isNotFound when getBggGames returns no items', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(createFetchResponse(buildThingXml([])));
    const { setApiState, getState } = createMockSetApiState();

    const games = await getBggGames([99999999], {}, setApiState);

    expect(games).toBeUndefined();
    expect(getState()).toEqual({ isNotFound: true });
  });

  it('fetches user collection and sets isNotFound when empty', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(createFetchResponse(buildCollectionXml([{ objectId: 174430, own: true, rating: 9 }])))
      .mockResolvedValueOnce(createFetchResponse(buildCollectionXml([])));
    const { setApiState, getState } = createMockSetApiState();

    const collection = await getBggCollection('alice', {}, setApiState);
    expect(fetchSpy).toHaveBeenNthCalledWith(1, 'https://boardgamegeek.com/xmlapi2/collection?username=alice&stats=1', undefined);
    expect(collection.item).toHaveLength(1);

    await getBggCollection('emptyuser', {}, setApiState);
    expect(getState()).toEqual({ isNotFound: true });
  });

  it('fetches thread from xmlapi2/thread', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(createFetchResponse(buildThreadXml('Best 2p Games', ['Check https://boardgamegeek.com/boardgame/174430'])));
    const { setApiState } = createMockSetApiState();

    const thread = await getBggThread(3029809, {}, setApiState);

    expect(fetchSpy).toHaveBeenCalledWith('https://boardgamegeek.com/xmlapi2/thread?id=3029809', undefined);
    expect(thread.subject).toEqual(['Best 2p Games']);
  });

  it('fetches geeklist from xmlapi/geeklist', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(createFetchResponse(buildGeekListXml(292379, "People's Choice", [{ objectId: 174430 }])));
    const { setApiState } = createMockSetApiState();

    const geekList = await getBggGeekList(292379, {}, setApiState);

    expect(fetchSpy).toHaveBeenCalledWith('https://boardgamegeek.com/xmlapi/geeklist/292379', undefined);
    expect(geekList.title).toEqual(["People's Choice"]);
    expect(geekList.item).toHaveLength(1);
  });

  it('attaches Authorization Bearer header when REACT_APP_BGG_TOKEN is set and no proxy is configured', async () => {
    vi.stubEnv('REACT_APP_BGG_TOKEN', 'secret-token');
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(createFetchResponse(buildThingXml([{ id: 13, name: 'Catan' }])));

    await getBggGames([13], {}, vi.fn());

    expect(fetchSpy).toHaveBeenCalledWith(
      'https://boardgamegeek.com/xmlapi2/thing?id=13&stats=1',
      { headers: { Authorization: 'Bearer secret-token' } },
    );
  });

  it('rewrites URL for proxy and omits client Authorization header when REACT_APP_BGG_PROXY_URL is set', async () => {
    vi.stubEnv('REACT_APP_BGG_TOKEN', 'secret-token');
    vi.stubEnv('REACT_APP_BGG_PROXY_URL', 'https://proxy.example.com/bgg');
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(createFetchResponse(buildThingXml([{ id: 13, name: 'Catan' }])));

    await getBggGames([13], {}, vi.fn());
    const expectedTarget = encodeURIComponent('https://boardgamegeek.com/xmlapi2/thing?id=13&stats=1');
    expect(fetchSpy).toHaveBeenNthCalledWith(1, `https://proxy.example.com/bgg?url=${expectedTarget}`, undefined);

    vi.stubEnv('REACT_APP_BGG_PROXY_URL', 'https://proxy.example.com/bgg?foo=bar');
    await getBggGames([13], {}, vi.fn());
    expect(fetchSpy).toHaveBeenNthCalledWith(2, `https://proxy.example.com/bgg?foo=bar&url=${expectedTarget}`, undefined);
  });

  it('uses same-origin /__bgg-proxy only during dev on non-localhost LAN hosts', () => {
    const bggUrl = 'https://boardgamegeek.com/xmlapi2/thing?id=174430&stats=1';
    const encoded = encodeURIComponent(bggUrl);

    expect(shouldUseDevLocalProxy(true, '192.168.68.101')).toBe(true);
    expect(shouldUseDevLocalProxy(true, 'localhost')).toBe(false);
    expect(shouldUseDevLocalProxy(true, '127.0.0.1')).toBe(false);
    expect(shouldUseDevLocalProxy(false, '192.168.68.101')).toBe(false);

    expect(
      rewriteUrlForProxy(bggUrl, {
        proxyBase: 'https://proxy.example.com',
        isDev: true,
        hostname: '192.168.68.101',
      }),
    ).toEqual({ url: `/__bgg-proxy?url=${encoded}`, useProxy: true });

    expect(
      rewriteUrlForProxy(bggUrl, {
        proxyBase: 'https://proxy.example.com',
        isDev: true,
        hostname: 'localhost',
      }),
    ).toEqual({ url: `https://proxy.example.com?url=${encoded}`, useProxy: true });

    expect(
      rewriteUrlForProxy(bggUrl, {
        proxyBase: 'https://proxy.example.com',
        isDev: false,
        hostname: '192.168.68.101',
      }),
    ).toEqual({ url: `https://proxy.example.com?url=${encoded}`, useProxy: true });
  });

  it('retries queued BGG responses, sets retry metadata during wait, and clears it on success', async () => {
    vi.useFakeTimers();
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(createFetchResponse(BGG_QUEUED_XML, 202, 'Accepted'))
      .mockResolvedValueOnce(createFetchResponse(buildCollectionXml([{ objectId: 174430, own: true, rating: 8 }])));
    const states: ApiState[] = [];
    let state: ApiState = { currentlyLoading: 'users' };
    const setApiState = vi.fn<SetApiState>((updater) => {
      state = typeof updater === 'function' ? updater(state) : updater;
      states.push(state);
    });

    const promise = getBggCollection('alice', {}, setApiState);
    await vi.advanceTimersByTimeAsync(100);
    expect(state).toEqual({
      currentlyLoading: 'users',
      isRequestPending: true,
      retryAttempt: 1,
      maxRetries: 10,
    });

    await vi.advanceTimersByTimeAsync(4000);
    const result = await promise;

    expect(fetchSpy).toHaveBeenCalledTimes(2);
    expect(states[0]).toMatchObject({ isRequestPending: true, retryAttempt: 1, maxRetries: 10 });
    expect(state).toEqual({ currentlyLoading: 'users' });
    expect(result.item).toHaveLength(1);
  });

  it('rejects and sets errorMessage (not isTooManyRetries) on HTTP 500 response', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(createFetchResponse('', 500, 'Internal Server Error'));
    const { setApiState, getState } = createMockSetApiState();

    await expect(getBggThread(123, {}, setApiState)).rejects.toThrow('Internal Server Error');
    expect(getState().isTooManyRetries).toBeUndefined();
    expect(getState().errorMessage).toContain('500');
  });

  it('rejects and sets isTooManyRetries on HTTP 429 response', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(createFetchResponse('', 429, 'Too Many Requests'));
    const { setApiState, getState } = createMockSetApiState();

    await expect(getBggThread(123, {}, setApiState)).rejects.toThrow('Too Many Requests');
    expect(getState().isTooManyRetries).toBe(true);
  });
});
