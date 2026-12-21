# Geek Ranker BGG Auth Proxy (Cloudflare Worker)

A lightweight Cloudflare Worker (`TECH-02`) that keeps the BoardGameGeek Bearer token off the static GitHub Pages frontend bundle. It validates target URLs against BGG XML API endpoints, enforces origin CORS checks, injects `Authorization: Bearer <BGG_TOKEN>`, and applies short cache headers to successful non-queued responses.

## Contract

```text
GET https://<worker-subdomain>.workers.dev/?url=<encodeURIComponent(bggXmlUrl)>
```

- **Allowed origins:** `ALLOWED_ORIGINS` (comma-separated) in `wrangler.toml` — defaults to `https://www.geekranker.com`, `https://geekranker.com`, and `http://localhost:3000`.
- **Allowed target URLs:** HTTPS only on `boardgamegeek.com` or `www.boardgamegeek.com`, restricted to `/xmlapi2/` and `/xmlapi/` paths (no custom ports or credentials).
- **Caching:**
  - `200 OK` on `/xmlapi2/thing*` → `Cache-Control: public, max-age=3600`
  - `200 OK` on other allowed BGG endpoints → `Cache-Control: public, max-age=300`
  - Non-200 responses (including HTTP `202` queued), `"Please try again later for access."`, or `<errors>` payloads → `Cache-Control: no-store`

## Setup & Deployment

1. Authenticate with Cloudflare using Wrangler:

   ```bash
   npx wrangler login
   ```

2. From this directory (`bgg-proxy/`), store your BGG Bearer token as an encrypted Worker secret:

   ```bash
   cd bgg-proxy
   npx wrangler secret put BGG_TOKEN
   ```

3. Deploy the Worker:

   ```bash
   npx wrangler deploy
   ```

4. Copy the deployed Worker URL (e.g. `https://geekranker-bgg-proxy.<your-subdomain>.workers.dev`) and configure the frontend environment:

   - For local development, set `REACT_APP_BGG_PROXY_URL` in `geekrankerweb/.env` and remove `REACT_APP_BGG_TOKEN` from client builds:

     ```env
     REACT_APP_BGG_PROXY_URL=https://geekranker-bgg-proxy.<your-subdomain>.workers.dev
     ```

   - For production builds / deploys (`npm run deploy`), provide `REACT_APP_BGG_PROXY_URL` in your build environment (never ship `REACT_APP_BGG_TOKEN` in a public bundle).

## Local Development

```bash
cd bgg-proxy
npx wrangler dev
```
