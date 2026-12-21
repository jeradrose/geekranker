export interface Env {
  BGG_TOKEN?: string;
  ALLOWED_ORIGINS?: string;
}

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
  fetchFn: typeof fetch = fetch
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

  const upstream = await fetchFn(targetUrl.toString(), {
    method: "GET",
    headers: {
      Authorization: `Bearer ${token}`,
      "User-Agent": "GeekRanker-BGG-Proxy/1.0",
    },
  });

  const bodyText = await upstream.text();
  const ttlSeconds = getCacheTtlSeconds(targetUrl, upstream.status, bodyText);

  const responseHeaders = new Headers(corsHeaders);
  responseHeaders.set(
    "Content-Type",
    upstream.headers.get("Content-Type") || "application/xml; charset=utf-8"
  );
  responseHeaders.set(
    "Cache-Control",
    ttlSeconds > 0 ? `public, max-age=${ttlSeconds}` : "no-store"
  );

  return new Response(bodyText, {
    status: upstream.status,
    statusText: upstream.statusText,
    headers: responseHeaders,
  });
};

const worker = {
  fetch: (request: Request, env: Env): Promise<Response> => handleRequest(request, env),
};

export default worker;
