import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  CacheLike,
  clearMemoryCache,
  DEFAULT_ALLOWED_ORIGINS,
  Env,
  getCacheTtlSeconds,
  handleRequest,
  validateBggTargetUrl,
} from "../../../bgg-proxy/src/index";

const PROXY_BASE = "https://geekranker-bgg-proxy.example.workers.dev";
const ALLOWED_ORIGIN = DEFAULT_ALLOWED_ORIGINS[0];

const makeEnv = (overrides: Partial<Env> = {}): Env => ({
  BGG_TOKEN: "secret-bgg-token",
  ...overrides,
});

const makeMemoryCacheApi = (): { cache: CacheLike; store: Map<string, Response> } => {
  const store = new Map<string, Response>();
  const cache: CacheLike = {
    match: async (req) => store.get(req.url)?.clone(),
    put: async (req, res) => {
      store.set(req.url, res.clone());
    },
  };
  return { cache, store };
};

describe("BGG Proxy Worker (TECH-02)", () => {
  beforeEach(() => {
    clearMemoryCache();
  });
  it("responds 204 with CORS headers to allowed OPTIONS preflight", async () => {
    const fetchSpy = vi.fn<typeof fetch>();
    const request = new Request(`${PROXY_BASE}/`, {
      method: "OPTIONS",
      headers: { Origin: ALLOWED_ORIGIN },
    });

    const response = await handleRequest(request, makeEnv(), fetchSpy);

    expect(response.status).toBe(204);
    expect(response.headers.get("Access-Control-Allow-Origin")).toBe(ALLOWED_ORIGIN);
    expect(response.headers.get("Access-Control-Allow-Methods")).toBe("GET, OPTIONS");
    expect(response.headers.get("Vary")).toBe("Origin");
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("rejects disallowed origins with 403", async () => {
    const fetchSpy = vi.fn<typeof fetch>();
    const target = encodeURIComponent("https://boardgamegeek.com/xmlapi2/thing?id=174430&stats=1");
    const request = new Request(`${PROXY_BASE}/?url=${target}`, {
      method: "GET",
      headers: { Origin: "https://evil.example.com" },
    });

    const response = await handleRequest(request, makeEnv(), fetchSpy);

    expect(response.status).toBe(403);
    expect(response.headers.get("Access-Control-Allow-Origin")).toBeNull();
    expect(response.headers.get("Vary")).toBe("Origin");
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("rejects non-GET methods with 405", async () => {
    const fetchSpy = vi.fn<typeof fetch>();
    const request = new Request(`${PROXY_BASE}/`, {
      method: "POST",
      headers: { Origin: ALLOWED_ORIGIN },
    });

    const response = await handleRequest(request, makeEnv(), fetchSpy);

    expect(response.status).toBe(405);
    expect(response.headers.get("Allow")).toBe("GET, OPTIONS");
    expect(response.headers.get("Access-Control-Allow-Origin")).toBe(ALLOWED_ORIGIN);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it.each([
    ["missing url", null],
    ["invalid url", "not-a-url"],
    ["http instead of https", "http://boardgamegeek.com/xmlapi2/thing?id=174430"],
    ["disallowed host", "https://example.com/xmlapi2/thing?id=174430"],
    ["subdomain spoof", "https://boardgamegeek.com.evil.com/xmlapi2/thing?id=174430"],
    ["disallowed path", "https://boardgamegeek.com/boardgame/174430"],
    ["credentials in url", "https://user:pass@boardgamegeek.com/xmlapi2/thing?id=174430"],
    ["non-default port", "https://boardgamegeek.com:8443/xmlapi2/thing?id=174430"],
  ])("rejects invalid target URL (%s) with 400", async (_label, rawUrl) => {
    expect(validateBggTargetUrl(rawUrl)).toBeNull();

    const fetchSpy = vi.fn<typeof fetch>();
    const query = rawUrl === null ? "" : `?url=${encodeURIComponent(rawUrl)}`;
    const request = new Request(`${PROXY_BASE}/${query}`, {
      method: "GET",
      headers: { Origin: ALLOWED_ORIGIN },
    });

    const response = await handleRequest(request, makeEnv(), fetchSpy);

    expect(response.status).toBe(400);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("returns 500 when BGG_TOKEN is missing", async () => {
    const fetchSpy = vi.fn<typeof fetch>();
    const target = encodeURIComponent("https://boardgamegeek.com/xmlapi2/thing?id=174430");
    const request = new Request(`${PROXY_BASE}/?url=${target}`, {
      method: "GET",
      headers: { Origin: ALLOWED_ORIGIN },
    });

    const response = await handleRequest(request, makeEnv({ BGG_TOKEN: "" }), fetchSpy);

    expect(response.status).toBe(500);
    expect(response.headers.get("Access-Control-Allow-Origin")).toBe(ALLOWED_ORIGIN);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("injects Bearer token and caches /xmlapi2/thing responses for 3600s", async () => {
    const targetUrl = "https://boardgamegeek.com/xmlapi2/thing?id=174430&stats=1";
    const xmlBody = `<items><item id="174430"><name type="primary" value="Gloomhaven"/></item></items>`;
    const fetchSpy = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(xmlBody, {
        status: 200,
        headers: { "Content-Type": "text/xml; charset=utf-8" },
      })
    );

    const request = new Request(`${PROXY_BASE}/?url=${encodeURIComponent(targetUrl)}`, {
      method: "GET",
      headers: { Origin: ALLOWED_ORIGIN },
    });

    const response = await handleRequest(request, makeEnv(), fetchSpy);

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const [calledUrl, calledInit] = fetchSpy.mock.calls[0];
    expect(calledUrl).toBe(targetUrl);
    expect(calledInit?.headers).toEqual({
      Authorization: "Bearer secret-bgg-token",
      "User-Agent": "GeekRanker-BGG-Proxy/1.0",
    });

    expect(response.status).toBe(200);
    expect(await response.text()).toBe(xmlBody);
    expect(response.headers.get("Cache-Control")).toBe("public, max-age=3600");
    expect(response.headers.get("Access-Control-Allow-Origin")).toBe(ALLOWED_ORIGIN);
    expect(response.headers.get("Content-Type")).toBe("text/xml; charset=utf-8");
  });

  it("caches /xmlapi2/collection responses for 300s", async () => {
    const targetUrl = "https://www.boardgamegeek.com/xmlapi2/collection?username=alice&stats=1";
    const xmlBody = `<items totalitems="0"></items>`;
    const fetchSpy = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(xmlBody, { status: 200 })
    );

    const request = new Request(`${PROXY_BASE}/?url=${encodeURIComponent(targetUrl)}`, {
      method: "GET",
      headers: { Origin: "http://localhost:3000" },
    });

    const response = await handleRequest(request, makeEnv(), fetchSpy);

    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("public, max-age=300");
    expect(response.headers.get("Access-Control-Allow-Origin")).toBe("http://localhost:3000");
  });

  it("sets Cache-Control: no-store on HTTP 202 queued and <errors> payloads", async () => {
    const targetUrl = new URL("https://boardgamegeek.com/xmlapi2/collection?username=alice");

    expect(getCacheTtlSeconds(targetUrl, 202, "<message>Queued</message>")).toBe(0);
    expect(
      getCacheTtlSeconds(targetUrl, 200, "<message>Please try again later for access.</message>")
    ).toBe(0);
    expect(
      getCacheTtlSeconds(
        targetUrl,
        200,
        "<errors><error><message>Invalid username specified</message></error></errors>"
      )
    ).toBe(0);

    const fetch202 = vi.fn<typeof fetch>().mockResolvedValue(
      new Response("<message>Please try again later for access.</message>", { status: 202 })
    );
    const res202 = await handleRequest(
      new Request(`${PROXY_BASE}/?url=${encodeURIComponent(targetUrl.toString())}`),
      makeEnv(),
      fetch202
    );
    expect(res202.status).toBe(202);
    expect(res202.headers.get("Cache-Control")).toBe("no-store");

    const fetchErr = vi.fn<typeof fetch>().mockResolvedValue(
      new Response("<errors><error><message>Invalid username</message></error></errors>", {
        status: 200,
      })
    );
    const resErr = await handleRequest(
      new Request(`${PROXY_BASE}/?url=${encodeURIComponent(targetUrl.toString())}`),
      makeEnv(),
      fetchErr
    );
    expect(resErr.status).toBe(200);
    expect(resErr.headers.get("Cache-Control")).toBe("no-store");
    expect(resErr.headers.get("X-Cache")).toBe("BYPASS");
  });

  it("serves repeat /xmlapi2/thing and /xmlapi2/search requests from L1 memory cache across www/apex hosts with per-caller CORS headers", async () => {
    const xmlBody = `<items><item id="224517"><name type="primary" value="Brass: Birmingham"/></item></items>`;
    const fetchSpy = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(xmlBody, {
        status: 200,
        headers: { "Content-Type": "text/xml; charset=utf-8" },
      })
    );

    const first = await handleRequest(
      new Request(`${PROXY_BASE}/?url=${encodeURIComponent("https://boardgamegeek.com/xmlapi2/search?query=brass&type=boardgame")}`, {
        method: "GET",
        headers: { Origin: DEFAULT_ALLOWED_ORIGINS[0] },
      }),
      makeEnv(),
      fetchSpy
    );
    expect(first.status).toBe(200);
    expect(first.headers.get("X-Cache")).toBe("MISS");
    expect(first.headers.get("Access-Control-Allow-Origin")).toBe(DEFAULT_ALLOWED_ORIGINS[0]);

    const second = await handleRequest(
      new Request(`${PROXY_BASE}/?url=${encodeURIComponent("https://www.boardgamegeek.com/xmlapi2/search?query=brass&type=boardgame")}`, {
        method: "GET",
        headers: { Origin: "http://localhost:3000" },
      }),
      makeEnv(),
      fetchSpy
    );
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(second.status).toBe(200);
    expect(second.headers.get("X-Cache")).toBe("HIT-MEM");
    expect(second.headers.get("Access-Control-Allow-Origin")).toBe("http://localhost:3000");
    expect(await second.text()).toBe(xmlBody);
  });

  it("persists CORS-free responses in Cache API via ctx.waitUntil and serves HIT with caller Origin", async () => {
    const targetUrl = "https://boardgamegeek.com/xmlapi2/thing?id=174430&stats=1";
    const xmlBody = `<items><item id="174430"><name type="primary" value="Gloomhaven"/></item></items>`;
    const fetchSpy = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(xmlBody, {
        status: 200,
        headers: { "Content-Type": "text/xml; charset=utf-8" },
      })
    );
    const { cache, store } = makeMemoryCacheApi();
    const pending: Promise<unknown>[] = [];
    const ctx = { waitUntil: (p: Promise<unknown>) => pending.push(p) };

    const first = await handleRequest(
      new Request(`${PROXY_BASE}/?url=${encodeURIComponent(targetUrl)}`, {
        method: "GET",
        headers: { Origin: DEFAULT_ALLOWED_ORIGINS[0] },
      }),
      makeEnv(),
      fetchSpy,
      ctx,
      cache
    );
    expect(first.headers.get("X-Cache")).toBe("MISS");
    await Promise.all(pending);

    const stored = store.get(targetUrl);
    expect(stored).toBeDefined();
    expect(stored?.headers.get("Access-Control-Allow-Origin")).toBeNull();
    expect(stored?.headers.get("Cache-Control")).toBe("public, max-age=3600");

    // Simulate cold isolate (empty L1 memory cache)
    clearMemoryCache();
    const second = await handleRequest(
      new Request(`${PROXY_BASE}/?url=${encodeURIComponent(targetUrl)}`, {
        method: "GET",
        headers: { Origin: "http://localhost:3000" },
      }),
      makeEnv(),
      fetchSpy,
      ctx,
      cache
    );
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(second.headers.get("X-Cache")).toBe("HIT");
    expect(second.headers.get("Access-Control-Allow-Origin")).toBe("http://localhost:3000");
    expect(await second.text()).toBe(xmlBody);
  });
});
