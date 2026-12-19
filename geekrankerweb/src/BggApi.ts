import xml2js from "xml2js";
import { BggCollection, BggCollectionResult } from "./BggApiCollection";
import { BggGame, BggGamesResult } from "./BggApiGames";
import { BggGeekList, BggGeekListResult } from "./BggApiGeekList";
import { BggThread, BggThreadResult } from "./BggApiThread";
import { ApiState, SetApiState } from "./Utilities";

export const getBggGames = async (gameIds: number[], apiState: ApiState, setApiState: SetApiState): Promise<BggGame[]> => {
  const url = `https://boardgamegeek.com/xmlapi2/thing?id=${gameIds.join(',')}&stats=1`;

  const response = await fetchFromBgg<BggGamesResult>(url, apiState, setApiState);

  if (!response?.items?.item || !response.items.item.length) {
    setApiState(prev => ({ ...prev, isNotFound: true }));
  }

  return response?.items?.item;
}

export const getBggCollection = async (username: string, apiState: ApiState, setApiState: SetApiState): Promise<BggCollection> => {
  const url = `https://boardgamegeek.com/xmlapi2/collection?username=${username}&stats=1`;

  const response = await fetchFromBgg<BggCollectionResult>(url, apiState, setApiState);

  if (!response?.items?.item || !response.items.item.length) {
    setApiState(prev => ({ ...prev, isNotFound: true }));
  }

  return response?.items ?? { item: [] };
}

export const getBggThread = async (threadId: number, apiState: ApiState, setApiState: SetApiState): Promise<BggThread> => {
  const url = `https://boardgamegeek.com/xmlapi2/thread?id=${threadId}`;

  return (await fetchFromBgg<BggThreadResult>(url, apiState, setApiState)).thread;
}

export const getBggGeekList = async (geekListId: number, apiState: ApiState, setApiState: SetApiState): Promise<BggGeekList> => {
  const url = `https://boardgamegeek.com/xmlapi/geeklist/${geekListId}`;

  return (await fetchFromBgg<BggGeekListResult>(url, apiState, setApiState)).geeklist;
}

const delay = (t: number): Promise<void> =>
  new Promise(resolve => setTimeout(resolve, t));

// Build Authorization header if a token is configured. Vite exposes env vars matching envPrefix (REACT_APP_ / VITE_).
const getAuthHeaders = (): HeadersInit | undefined => {
  const token = import.meta.env.REACT_APP_BGG_TOKEN;
  if (token && token.trim().length > 0) {
    return { Authorization: `Bearer ${token}` };
  }
  return undefined;
}

// If a proxy URL is configured, send requests to the proxy instead of directly to BGG.
// The proxy is expected to accept a query param "url" that contains the full BGG URL to fetch.
// Example proxy endpoint: https://your-proxy.example.com/bgg?url=<encoded-bgg-url>
const rewriteUrlForProxy = (originalUrl: string): { url: string; useProxy: boolean } => {
  const proxyBase = import.meta.env.REACT_APP_BGG_PROXY_URL;
  if (proxyBase && proxyBase.trim().length > 0) {
    const separator = proxyBase.includes("?") ? "&" : "?";
    return { url: `${proxyBase}${separator}url=${encodeURIComponent(originalUrl)}`, useProxy: true };
  }
  return { url: originalUrl, useProxy: false };
}

const fetchFromBgg = async <T>(url: string, apiState: ApiState, setApiState: SetApiState, tries = 1): Promise<T> => {
  const maxRetries = 10;

  let errorHandled = false;

  try {
    const { url: finalUrl, useProxy } = rewriteUrlForProxy(url);
    // If using a proxy, do not send client-side Authorization; the proxy should attach it server-side.
    const headers = useProxy ? undefined : getAuthHeaders();
    const response = await fetch(finalUrl, headers ? { headers } : undefined);

    if (response.ok) {
      const responseText = await response.text();

      if (responseText.toLowerCase().indexOf("error message") >= 0 && responseText.toLowerCase().indexOf("not found") >= 0) {
        setApiState(prev => ({
          ...prev,
          isNotFound: true,
        }));
      }

      if (responseText.indexOf("Please try again later for access.") >= 0) {
        if (tries < maxRetries) {
          setApiState(prev => ({
            ...prev,
            isRequestPending: true,
          }));
          await delay(2000 * (tries + 1));
          return await fetchFromBgg(url, apiState, setApiState, tries + 1);
        }

        errorHandled = true;
        setApiState(prev => ({
          ...prev,
          isTooManyRetries: true,
          isRequestPending: undefined,
        }));
        throw new Error("Too many retries waiting for BGG API");
      }

      const parser = new xml2js.Parser();
      return await parser.parseStringPromise(responseText);
    }

    errorHandled = true;
    if (response.status === 429) {
      setApiState(prev => ({
        ...prev,
        isTooManyRetries: true,
        isRequestPending: undefined,
      }));
    } else {
      const message = response.status === 401
        ? "BGG API request was unauthorized (HTTP 401)."
        : `BGG API request failed (${response.status} ${response.statusText}).`;
      setApiState(prev => ({
        ...prev,
        errorMessage: message,
        isRequestPending: undefined,
      }));
    }
    throw new Error(response.statusText || `HTTP ${response.status}`);
  } catch (ex) {
    if (!errorHandled) {
      setApiState(prev => {
        if (prev.isTooManyRetries || prev.errorMessage) {
          return prev;
        }
        return {
          ...prev,
          errorMessage: "Failed to load data from the BGG API. Please try again.",
          isRequestPending: undefined,
        };
      });
    }
    throw ex;
  }
}
