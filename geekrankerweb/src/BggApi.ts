import { parseXmlToJson } from "./xmlParser";
import { BggCollection, BggCollectionResult } from "./BggApiCollection";
import { BggGame, BggGamesResult } from "./BggApiGames";
import { BggGeekList, BggGeekListResult } from "./BggApiGeekList";
import { BggThread, BggThreadResult } from "./BggApiThread";
import { ApiState, SetApiState } from "./Utilities";

export const getBggGames = async (gameIds: number[], apiState: ApiState, setApiState: SetApiState, signal?: AbortSignal): Promise<BggGame[]> => {
  const url = `https://boardgamegeek.com/xmlapi2/thing?id=${gameIds.join(',')}&stats=1`;

  const response = await fetchFromBgg<BggGamesResult>(url, apiState, setApiState, 1, signal);

  if (!signal?.aborted && (!response?.items?.item || !response.items.item.length)) {
    setApiState(prev => ({ ...prev, isNotFound: true }));
  }

  return response?.items?.item;
}

export const getBggCollection = async (username: string, apiState: ApiState, setApiState: SetApiState, signal?: AbortSignal): Promise<BggCollection> => {
  const url = `https://boardgamegeek.com/xmlapi2/collection?username=${username}&stats=1`;

  const response = await fetchFromBgg<BggCollectionResult>(url, apiState, setApiState, 1, signal);

  if (!signal?.aborted && (!response?.items?.item || !response.items.item.length)) {
    setApiState(prev => ({ ...prev, isNotFound: true }));
  }

  return response?.items ?? { item: [] };
}

export const getBggThread = async (threadId: number, apiState: ApiState, setApiState: SetApiState, signal?: AbortSignal): Promise<BggThread> => {
  const url = `https://boardgamegeek.com/xmlapi2/thread?id=${threadId}`;

  return (await fetchFromBgg<BggThreadResult>(url, apiState, setApiState, 1, signal)).thread;
}

export const getBggGeekList = async (geekListId: number, apiState: ApiState, setApiState: SetApiState, signal?: AbortSignal): Promise<BggGeekList> => {
  const url = `https://boardgamegeek.com/xmlapi/geeklist/${geekListId}`;

  return (await fetchFromBgg<BggGeekListResult>(url, apiState, setApiState, 1, signal)).geeklist;
}

const isAbortError = (ex: unknown, signal?: AbortSignal): boolean =>
  Boolean(
    signal?.aborted ||
    (ex instanceof DOMException && ex.name === "AbortError") ||
    (ex instanceof Error && ex.name === "AbortError")
  );

const createAbortError = (): DOMException => new DOMException("Aborted", "AbortError");

const delay = (t: number, signal?: AbortSignal): Promise<void> =>
  new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(createAbortError());
      return;
    }

    const onAbort = () => {
      clearTimeout(timer);
      reject(createAbortError());
    };

    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, t);

    signal?.addEventListener("abort", onAbort, { once: true });
  });

// Build Authorization header if a token is configured. Vite exposes env vars matching envPrefix (REACT_APP_ / VITE_).
const getAuthHeaders = (): HeadersInit | undefined => {
  const token = import.meta.env.REACT_APP_BGG_TOKEN;
  if (token && token.trim().length > 0) {
    return { Authorization: `Bearer ${token}` };
  }
  return undefined;
}

export const shouldUseDevLocalProxy = (isDev: boolean, hostname: string): boolean => {
  if (!isDev) return false;
  const host = hostname.trim().toLowerCase();
  if (!host) return false;
  return host !== "localhost" && host !== "127.0.0.1" && host !== "::1" && host !== "[::1]";
};

// If a proxy URL is configured, send requests to the proxy instead of directly to BGG.
// The proxy is expected to accept a query param "url" that contains the full BGG URL to fetch.
// Example proxy endpoint: https://your-proxy.example.com/bgg?url=<encoded-bgg-url>
export const rewriteUrlForProxy = (
  originalUrl: string,
  options?: { proxyBase?: string; isDev?: boolean; hostname?: string },
): { url: string; useProxy: boolean } => {
  const proxyBase = options?.proxyBase ?? import.meta.env.REACT_APP_BGG_PROXY_URL;
  if (proxyBase && proxyBase.trim().length > 0) {
    const isDev = options?.isDev ?? import.meta.env.DEV;
    const hostname = options?.hostname ?? (typeof window !== "undefined" ? window.location.hostname : "");
    if (shouldUseDevLocalProxy(isDev, hostname)) {
      return { url: `/__bgg-proxy?url=${encodeURIComponent(originalUrl)}`, useProxy: true };
    }
    const separator = proxyBase.includes("?") ? "&" : "?";
    return { url: `${proxyBase}${separator}url=${encodeURIComponent(originalUrl)}`, useProxy: true };
  }
  return { url: originalUrl, useProxy: false };
};

const fetchFromBgg = async <T>(url: string, apiState: ApiState, setApiState: SetApiState, tries = 1, signal?: AbortSignal): Promise<T> => {
  if (signal?.aborted) {
    throw createAbortError();
  }

  const maxRetries = 10;

  let errorHandled = false;

  try {
    const { url: finalUrl, useProxy } = rewriteUrlForProxy(url);
    // If using a proxy, do not send client-side Authorization; the proxy should attach it server-side.
    const headers = useProxy ? undefined : getAuthHeaders();
    const fetchInit: RequestInit | undefined = (headers || signal)
      ? { ...(headers ? { headers } : {}), ...(signal ? { signal } : {}) }
      : undefined;
    const response = await fetch(finalUrl, fetchInit);

    if (response.ok) {
      const responseText = await response.text();

      if (signal?.aborted) {
        throw createAbortError();
      }

      if (responseText.toLowerCase().indexOf("error message") >= 0 && responseText.toLowerCase().indexOf("not found") >= 0) {
        setApiState(prev => ({
          ...prev,
          isNotFound: true,
        }));
      }

      if (response.status === 202 || responseText.indexOf("Please try again later for access.") >= 0) {
        if (tries < maxRetries) {
          setApiState(prev => ({
            ...prev,
            isRequestPending: true,
            retryAttempt: tries,
            maxRetries,
          }));
          await delay(2000 * (tries + 1), signal);
          return await fetchFromBgg(url, apiState, setApiState, tries + 1, signal);
        }

        errorHandled = true;
        setApiState(prev => ({
          ...prev,
          isTooManyRetries: true,
          isRequestPending: undefined,
          retryAttempt: undefined,
          maxRetries: undefined,
        }));
        throw new Error("Too many retries waiting for BGG API");
      }

      setApiState(prev =>
        prev.isRequestPending
          ? {
              ...prev,
              isRequestPending: undefined,
              retryAttempt: undefined,
              maxRetries: undefined,
            }
          : prev
      );

      return parseXmlToJson<T>(responseText);
    }

    if (signal?.aborted) {
      throw createAbortError();
    }

    errorHandled = true;
    if (response.status === 429) {
      setApiState(prev => ({
        ...prev,
        isTooManyRetries: true,
        isRequestPending: undefined,
        retryAttempt: undefined,
        maxRetries: undefined,
      }));
    } else {
      const message = response.status === 401
        ? "BGG API request was unauthorized (HTTP 401)."
        : `BGG API request failed (${response.status} ${response.statusText}).`;
      setApiState(prev => ({
        ...prev,
        errorMessage: message,
        isRequestPending: undefined,
        retryAttempt: undefined,
        maxRetries: undefined,
      }));
    }
    throw new Error(response.statusText || `HTTP ${response.status}`);
  } catch (ex) {
    if (isAbortError(ex, signal)) {
      throw ex;
    }
    if (!errorHandled) {
      setApiState(prev => {
        if (prev.isTooManyRetries || prev.errorMessage) {
          return prev;
        }
        return {
          ...prev,
          errorMessage: "Failed to load data from the BGG API. Please try again.",
          isRequestPending: undefined,
          retryAttempt: undefined,
          maxRetries: undefined,
        };
      });
    }
    throw ex;
  }
}
