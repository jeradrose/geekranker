export interface Env {
  BGG_TOKEN?: string;
  ALLOWED_ORIGINS?: string;
}

export interface WorkerExecutionContext {
  waitUntil(promise: Promise<unknown>): void;
}

export interface CacheLike {
  match(request: Request): Promise<Response | undefined>;
  put(request: Request, response: Response): Promise<void>;
}

interface MemoryCacheEntry {
  body: string;
  contentType: string;
  ttlSeconds: number;
  expiresAt: number;
}

const MAX_MEMORY_CACHE_ENTRIES = 200;
const MAX_MEMORY_CACHE_BODY_BYTES = 131_072;
const memoryCache = new Map<string, MemoryCacheEntry>();

export const clearMemoryCache = (): void => {
  memoryCache.clear();
};

export const buildCanonicalCacheUrl = (targetUrl: URL): string => {
  const normalized = new URL(targetUrl.toString());
  if (normalized.hostname.toLowerCase() === "www.boardgamegeek.com") {
    normalized.hostname = "boardgamegeek.com";
  }
  return normalized.toString();
};

const getDefaultCache = (): CacheLike | undefined =>
  (globalThis as unknown as { caches?: { default?: CacheLike } }).caches?.default;

const setMemoryCacheEntry = (key: string, entry: MemoryCacheEntry): void => {
  if (entry.body.length > MAX_MEMORY_CACHE_BODY_BYTES) {
    return;
  }
  if (memoryCache.has(key)) {
    memoryCache.delete(key);
  } else if (memoryCache.size >= MAX_MEMORY_CACHE_ENTRIES) {
    const oldestKey = memoryCache.keys().next().value;
    if (oldestKey !== undefined) {
      memoryCache.delete(oldestKey);
    }
  }
  memoryCache.set(key, entry);
};

const parseMaxAgeSeconds = (cacheControl: string | null): number => {
  if (!cacheControl) return 0;
  const match = /max-age=(\d+)/i.exec(cacheControl);
  return match ? parseInt(match[1], 10) : 0;
};

export const DEFAULT_ALLOWED_ORIGINS = [
  "https://www.geekranker.com",
  "https://geekranker.com",
  "http://localhost:3000",
] as const;

const ALLOWED_BGG_HOSTS = new Set(["boardgamegeek.com", "www.boardgamegeek.com"]);
const ALLOWED_BGG_PATH_PREFIXES = ["/xmlapi2/", "/xmlapi/"];

const parseAllowedOrigins = (env: Env): readonly string[] => {
  if (!env.ALLOWED_ORIGINS || env.ALLOWED_ORIGINS.trim().length === 0) {
    return DEFAULT_ALLOWED_ORIGINS;
  }

  const parsed = env.ALLOWED_ORIGINS.split(",")
    .map((origin) => origin.trim())
    .filter((origin) => origin.length > 0);

  return parsed.length > 0 ? parsed : DEFAULT_ALLOWED_ORIGINS;
};

export const getCorsHeaders = (
  origin: string | null,
  allowedOrigins: readonly string[] = DEFAULT_ALLOWED_ORIGINS
): Record<string, string> => {
  const headers: Record<string, string> = {
    Vary: "Origin",
    "Access-Control-Allow-Methods": "GET, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
  };

  if (origin && allowedOrigins.includes(origin)) {
    headers["Access-Control-Allow-Origin"] = origin;
  }

  return headers;
};

export const validateBggTargetUrl = (rawUrl: string | null): URL | null => {
  if (!rawUrl || rawUrl.trim().length === 0) {
    return null;
  }

  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return null;
  }

  if (parsed.protocol !== "https:") {
    return null;
  }

  if (parsed.username || parsed.password || parsed.port) {
    return null;
  }

  if (!ALLOWED_BGG_HOSTS.has(parsed.hostname.toLowerCase())) {
    return null;
  }

  if (!ALLOWED_BGG_PATH_PREFIXES.some((prefix) => parsed.pathname.startsWith(prefix))) {
    return null;
  }

  return parsed;
};

export const getCacheTtlSeconds = (
  targetUrl: URL,
  status: number,
  bodyText: string
): number => {
  if (status !== 200) {
    return 0;
  }

  if (
    bodyText.includes("Please try again later for access.") ||
    /<errors[\s>]/i.test(bodyText)
  ) {
    return 0;
  }

  if (targetUrl.pathname.startsWith("/xmlapi2/thing")) {
    return 3600;
  }

  return 300;
};

const jsonResponse = (
  body: Record<string, string>,
  status: number,
  extraHeaders: Record<string, string> = {}
): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...extraHeaders,
    },
  });

export const handleRequest = async (
  request: Request,
  env: Env,
  fetchFn: typeof fetch = fetch,
  ctx?: WorkerExecutionContext,
  cache: CacheLike | undefined = getDefaultCache()
): Promise<Response> => {
  const allowedOrigins = parseAllowedOrigins(env);
  const origin = request.headers.get("Origin");
  const corsHeaders = getCorsHeaders(origin, allowedOrigins);

  if (origin !== null && !allowedOrigins.includes(origin)) {
    return jsonResponse({ error: "Origin not allowed." }, 403, { Vary: "Origin" });
  }

  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders });
  }

  if (request.method !== "GET") {
    return jsonResponse(
      { error: "Method not allowed. Only GET and OPTIONS are supported." },
      405,
      { ...corsHeaders, Allow: "GET, OPTIONS" }
    );
  }

  const requestUrl = new URL(request.url);
  const targetUrl = validateBggTargetUrl(requestUrl.searchParams.get("url"));

  if (!targetUrl) {
    return jsonResponse(
      { error: "Invalid or disallowed target URL." },
      400,
      corsHeaders
    );
  }

  const token = env.BGG_TOKEN?.trim();
  if (!token) {
    return jsonResponse(
      { error: "Server misconfiguration: BGG_TOKEN is not set." },
      500,
      corsHeaders
    );
  }

  const canonicalCacheUrl = buildCanonicalCacheUrl(targetUrl);
  const now = Date.now();

  // 1. L1 bounded isolate memory cache (works immediately on workers.dev)
  const memEntry = memoryCache.get(canonicalCacheUrl);
  if (memEntry) {
    if (memEntry.expiresAt > now) {
      const responseHeaders = new Headers(corsHeaders);
      responseHeaders.set("Content-Type", memEntry.contentType);
      responseHeaders.set("Cache-Control", `public, max-age=${memEntry.ttlSeconds}`);
      responseHeaders.set("X-Cache", "HIT-MEM");
      return new Response(memEntry.body, {
        status: 200,
        statusText: "OK",
        headers: responseHeaders,
      });
    }
    memoryCache.delete(canonicalCacheUrl);
  }

  // 2. Shared Cache API (caches.default — active on custom domains / compatible zones)
  const cacheKeyRequest = new Request(canonicalCacheUrl, { method: "GET" });
  if (cache) {
    try {
      const cachedResponse = await cache.match(cacheKeyRequest);
      if (cachedResponse) {
        const bodyText = await cachedResponse.text();
        const contentType =
          cachedResponse.headers.get("Content-Type") || "application/xml; charset=utf-8";
        const ttlSeconds = parseMaxAgeSeconds(cachedResponse.headers.get("Cache-Control")) || 300;
        setMemoryCacheEntry(canonicalCacheUrl, {
          body: bodyText,
          contentType,
          ttlSeconds,
          expiresAt: now + ttlSeconds * 1000,
        });
        const responseHeaders = new Headers(corsHeaders);
        responseHeaders.set("Content-Type", contentType);
        responseHeaders.set(
          "Cache-Control",
          cachedResponse.headers.get("Cache-Control") || `public, max-age=${ttlSeconds}`
        );
        responseHeaders.set("X-Cache", "HIT");
        return new Response(bodyText, {
          status: cachedResponse.status,
          statusText: cachedResponse.statusText,
          headers: responseHeaders,
        });
      }
    } catch {
      // Cache API unavailable or unsupported in current environment; continue to upstream
    }
  }

  const upstream = await fetchFn(targetUrl.toString(), {
    method: "GET",
    headers: {
      Authorization: `Bearer ${token}`,
      "User-Agent": "GeekRanker-BGG-Proxy/1.0",
    },
  });

  const bodyText = await upstream.text();
  const ttlSeconds = getCacheTtlSeconds(targetUrl, upstream.status, bodyText);
  const contentType =
    upstream.headers.get("Content-Type") || "application/xml; charset=utf-8";

  if (ttlSeconds > 0) {
    setMemoryCacheEntry(canonicalCacheUrl, {
      body: bodyText,
      contentType,
      ttlSeconds,
      expiresAt: Date.now() + ttlSeconds * 1000,
    });

    if (cache) {
      // Store CORS-free response so each caller receives only its own validated CORS headers
      const cacheableResponse = new Response(bodyText, {
        status: upstream.status,
        statusText: upstream.statusText,
        headers: {
          "Content-Type": contentType,
          "Cache-Control": `public, max-age=${ttlSeconds}`,
        },
      });
      try {
        const putPromise = cache.put(cacheKeyRequest, cacheableResponse).catch(() => {});
        if (ctx) {
          ctx.waitUntil(putPromise);
        } else {
          await putPromise;
        }
      } catch {
        // Ignore Cache API write errors on environments where it is a no-op/unsupported
      }
    }
  }

  const responseHeaders = new Headers(corsHeaders);
  responseHeaders.set("Content-Type", contentType);
  responseHeaders.set(
    "Cache-Control",
    ttlSeconds > 0 ? `public, max-age=${ttlSeconds}` : "no-store"
  );
  responseHeaders.set("X-Cache", ttlSeconds > 0 ? "MISS" : "BYPASS");

  return new Response(bodyText, {
    status: upstream.status,
    statusText: upstream.statusText,
    headers: responseHeaders,
  });
};

const worker = {
  fetch: (request: Request, env: Env, ctx: WorkerExecutionContext): Promise<Response> =>
    handleRequest(request, env, fetch, ctx),
};

export default worker;
