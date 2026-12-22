# Geek Ranker — Next Steps & Execution Plan

This plan outlines how to safely revive Geek Ranker, lock in existing behavior with an automated test suite, systematically eliminate high-priority bugs using red-to-green regression tests, and ship high-impact features without breaking existing users.

All IDs below (`BUG-*`, `FEAT-*`, `UX-*`, `TECH-*`) correspond to [`docs/BACKLOG.md`](./BACKLOG.md).

---

## Guiding Strategy

1. **Migrate toolchain early, then test before touching logic:** `geekrankerweb` currently has zero real tests (only the failing CRA starter test in `src/App.test.tsx`). Because the app is only 10 source files with no custom webpack config, we migrate **CRA → Vite + Vitest (`TECH-06A`)** at the end of Phase 0 before writing tests—cutting test runs from ~30s to ~1–2s and avoiding a Jest→Vitest rewrite later. We defer **`xml2js` → native `DOMParser` (`TECH-06B`)** until Phase 4, after the XML test suite is green.
2. **Never hit live BGG in automated tests:** All BGG XML API responses (`thing`, `collection`, `thread`, `geeklist`, HTTP `202` queued retries, HTTP `429`/`401`, and `<errors>` payloads) will be served from deterministic local XML fixtures via mocked `fetch`.
3. **Red-to-Green for high-priority bugs:** For every **P0 and P1 bug**, we first write a failing regression test that reproduces the exact bug against the current codebase, verify it fails for the right reason, and then implement the fix to turn it green.
4. **Extract pure domain logic safely:** Once baseline UI and integration tests pass, we extract pure logic (`scoring`, `filtering`, `sorting`, `csv`, `urlState`) out of the 1,504-line `App.tsx`, making both fixes and new features fast and low-risk.

---

## Git & Review Workflow

To balance autonomous execution with easy commit-by-commit review, this repo follows these workflow guidelines (also enforced for future agent sessions via [`.agents/rules/git-workflow.md`](../.agents/rules/git-workflow.md)):

- **Branch-per-batch:** Keep `master` clean and deployable. Cut one branch per logical phase or batch (typically 4–8 atomic commits), e.g. `phase-0/docs-and-housekeeping`, `phase-1/baseline-tests`, `phase-2/p0-bug-fixes`, `phase-2/p1-bug-fixes`, `phase-3/extract-domain-modules`, or `feat/<slug>`. No automatic `git push`, merges into `master`, or `npm run deploy` without explicit confirmation.
- **Atomic commit compartmentalization:**
  - **One logical concern per commit:** One bug fix, one test module, or one cohesive feature slice per commit (~50–250 non-generated lines where practical).
  - **Never mix refactoring with behavior changes:** Pure refactors (such as extracting modules out of `App.tsx`) land in their own mechanical commit with passing tests before and after.
  - **Isolate noise:** Lockfile updates, docs, dead-file cleanup, and typo sweeps (`BUG-29`) stay in separate commits.
  - **Commit messages:** Imperative style with the Backlog ID when applicable (e.g., `Fix BUG-01: preserve loading state across BGG 202 retries`) plus a short body noting why and how it was verified.
  - **Green-commit gate:** Run `tsc --noEmit` and the test suite inside `geekrankerweb/` (e.g., `npm test -- --run` once on Vitest, or `npm test -- --watchAll=false` while on CRA) before every non-red commit.
- **Option A Red-to-Green bug fixes (Phase 2+):**
  1. First commit on the branch adds all failing regression tests for the batch (e.g., `Add failing regression tests for P0 bugs (BUG-01..BUG-06)`).
  2. **Pause for review** after the red-test commit before implementing fixes.
  3. Once approved, fix **one bug per commit** (`Fix BUG-XX: ...`), turning its tests green one commit at a time without pausing between individual fixes.
- **Review handoff:** At the end of each batch (and at the Option A red-test checkpoint), present a **Commit Manifest** (`SHA | Backlog ID | Summary | Verification`) for review before proceeding or merging. Also pause before opinionated product/API/URL/architecture decisions not yet settled in `docs/BACKLOG.md`, or if unexpected failures/scope changes come up.

---

## Phase 0: Housekeeping & Toolchain Setup (Do First)

- [x] **Owner backlog audit & repo hygiene prep:** Reviewed [`docs/BACKLOG.md`](./BACKLOG.md) and removed untracked `geekrankerweb/tiller.js`.
- [x] **Clean up repo hygiene (`TECH-05`):** Retire the unused legacy C# backend (`BggApi/`, `GeekRankerApi/`, `GeekRanker.sln`), old GCP deploy files (`deploy.ps1`, `geekrankerweb/app.yaml`, `geekrankerweb/dispatch.yaml`, `geekrankerweb/.gcloudignore`), Visual Studio project files (`geekrankerweb/geekrankerweb.esproj*`, `geekrankerweb/nuget.config`), dead `getApiUrl` helper in `Utilities.ts`, and `"proxy"` in `package.json`. (Nothing needs salvaging; all active logic is already in TypeScript and preserved in git history.)
- [x] **Migrate CRA → Vite + Vitest (`TECH-06A`):** Replace `react-scripts` with Vite + Vitest + React Testing Library, keeping `envPrefix: 'REACT_APP_'` and `build.outDir: 'build'` so `.env` and `gh-pages -d build` keep working identically.
- [x] **Test harness cleanup:** Replace the broken CRA boilerplate `src/App.test.tsx` (`"learn react"`) and configure `src/setupTests.ts` with clean helpers for resetting `localStorage`, `window.location`, `window.history.replaceState`, `navigator.clipboard`, and `URL.createObjectURL`.

---

## Phase 1: Baseline Test Suite + CI (Completed)

Build a fast, deterministic **Vitest + React Testing Library** suite covering everything Geek Ranker currently does. All tests in this phase **pass** against the baseline behavior (establishing our safety net).

### Test Layout (`geekrankerweb/src/__tests__/`)

1. [x] **`fixtures/bggXml.ts`**
   - Reusable XML builders for:
     - `thing` responses (base games, expansions, multi-player polls, missing/0-vote polls, `maxplaytime="0"`, `averageweight="0"`, titles with quotes/commas).
     - `collection` responses (owned, wishlisted, rated, unrated `N/A`, `wanttoplay`, multi-user collections, empty collection, `<errors><error><message>Invalid username specified</message></error></errors>`).
     - `thread` responses (with `[thing]` / boardgame links, duplicate mentions, 0 linked games).
     - `geeklist` responses (boardgames + non-boardgame items to ignore, empty GeekList).
     - HTTP `202` `"Please try again later for access."` queued response.

2. [x] **`Utilities.test.ts`** — Pure utility coverage
   - `getUsernamesFromString` (single, multiple, spaces, quoted usernames with spaces, punctuation separators, empty/null).
   - `getGameIdsFromString` & `getIdFromString` (spaces, commas, URLs, non-numeric noise, empty).
   - Query param getters (`getQueryParam`, `getStringQueryParam`, `getNumberQueryParam`, `getNumberArrayQueryParam`, `getBoolQueryParam` with `1/0/true/false/no/default`).
   - `updateRanks`, `getGameUserRating`, `getGamePlayerCountStats`, `getBggGameUrl`, `getSortLabel`, `getIsMobileView`, `getShowCondensedFooter`.

3. [x] **`BggApi.test.ts`** — API client & auth/proxy coverage
   - Request URL formation for `thing`, `collection`, `thread`, `geeklist`.
   - `REACT_APP_BGG_TOKEN` attaches `Authorization: Bearer <token>` when calling BGG directly.
   - `REACT_APP_BGG_PROXY_URL` rewrites URL to `?url=...` (or `&url=...`) and omits client-side `Authorization` header.
   - Retries on `"Please try again later for access."` (using `vi.useFakeTimers()` so tests run in milliseconds).

4. [x] **`GrApi.test.ts`** — Aggregation, XML-to-model mapping, and caching
   - `getRankings` merging games from usernames, game IDs, thread links, and GeekList items (deduping IDs, preserving `threadSequence` and `geekListSequence`).
   - `bggGameToGrGame` player count score calculation (`Best = 1.0`, `Recommended = 0.75`, `Not Recommended = 0.0`, filtering out `>= 90%` Not Recommended or 0 votes).
   - `bggCollectionToUserStats` mapping `own`, `wishlist`, numeric rating vs `"N/A"`.
   - `localStorage` caching: cache hit avoids network call; cache miss fetches in batches of 20 and writes `game-<id>`, `user-<name>`, and `game-expirations`.

5. [x] **`GameRanker.test.tsx`** — Presentation, bars, sorting headers, pagination, responsive modes
   - Horizontal table mode: column headers, sorting click callbacks, GR Index orange/inactive meeple toggles, rank `#N` display, playtime `min - max` vs single value, `BarPlus` indicator for `> 240` min.
   - Vertical (mobile single-column) mode rendering.
   - Pagination slicing (`startGame - endGame (of N)`) and per-page selector.

6. [x] **`App.integration.test.tsx`** — End-to-end UI workflows (with mocked BGG fetch)
   - Initial empty state & intro cards for all 5 tabs (`By Username`, `By Thread`, `By GeekList`, `By Game ID`, `Advanced`) + tips toggle.
   - Loading a single user, multiple users, a GeekList, a Thread, and Game IDs (both via UI input and via URL query params on mount).
   - Filtering: Owned / Wishlisted / Rated, Base Games / Expansions, `GameIdFilter` (`all` / `only-selected` / `hide-selected`).
   - Scoring: toggling each GR Index factor (User Rating, Avg Player Rating, Geek Rating, Player Count, Ideal Weight, Ideal Time, Ideal Year) updates GR Index and ranks.
   - Sorting by Game, GR Index, Average Rating, Geek Rating, Player Count, Weight, Time, Year, Thread #, GeekList #.
   - URL synchronization (`history.replaceState`) on state changes, and `[thing]` / Link / CSV export triggers.

7. [x] **GitHub Actions CI (`TECH-07`)**
   - Added `.github/workflows/ci.yml` running `npm ci`, `tsc --noEmit`, `npm test -- --run`, and `npm run build` on every push and PR (keeping GitHub Pages deploys manual via `npm run deploy` for now).

**Exit Criteria for Phase 1:** Met — baseline suite and GitHub Actions CI are green.

---

## Phase 2: Failing Regression Tests & Fixes for P0 & P1 Bugs (Completed — Option A: Red → Pause → Green)

Each bug-fix batch follows **Option A**:
1. Add one standalone commit containing all failing regression tests for the batch (e.g., `src/__tests__/BugRegressions.test.tsx` or colocated tests) and verify every new test fails for the right reason.
2. **Pause for review** of the failing regression tests before writing any fixes.
3. After approval, fix **one bug per commit** (`Fix BUG-XX: ...`), turning the suite green one fix at a time.

### Batch A — P0 Critical Bugs (Must Fix First)

| Bug ID | Failing Regression Test to Write First | Fix Summary |
| :--- | :--- | :--- |
| **BUG-01** | Mock `collection` / `geeklist` returning HTTP 202 (`"Please try again later for access."`) once, then HTTP 200. Assert loading indicator stays visible and `"Load Games"` stays disabled throughout the retry. | Pass functional state updater (`setApiState(prev => ({ ...prev, ... }))`) so `isRequestPending: true` never wipes `currentlyLoading`. |
| **BUG-02** | Mock `collection` returning HTTP 200 `<errors><error><message>Invalid username specified</message></error></errors>`. Assert no unhandled rejection, loading spinner stops, `"Load Games"` re-enables, and error snackbar is shown. | Guard `response?.items?.item` in `BggApi.ts`, fix missing `>= 0` on `.indexOf("not found")`, parse `<errors>` XML cleanly, and wrap `getApiData` in `try/catch/finally` to always clear `currentlyLoading`. |
| **BUG-03** | Load a user with games rated `8`, `6`, and unrated (`undefined`). Sort by `user-rating` and `user-<name>`. Assert order is `8 → 6 → unrated` (not `unrated → 8 → 6`). | Replace `|| 10` fallback with `|| 0` (or `-1`) in `getGamesSortedByUserRatings` and `sort === 'user-rating'`. |
| **BUG-04** | Load `jader201` on `By Username`, switch to `By Game ID` and load `174430`. Assert `JADER201` column is NOT shown, `GR Index` is populated (non-zero), and `getBggCollection` / `getBggThread` from inactive tabs are NOT re-fetched. | Scope `getApiData` arguments, displayed user columns, and `scoreUserRating` to the active tab (only combining all inputs on `advanced`). |
| **BUG-05** | Seed `localStorage` with an expired `user-alice` entry (`cacheDate` > 24h ago), mock fresh BGG fetch for `alice`. Assert `getRankings` returns exactly 1 `UserStats` per game (no duplicates) and `getGameUserRating` returns Alice's fresh rating. | Only load non-expired cached user stats into `userStats`, replacing expired entries cleanly before pushing re-fetched stats. |
| **BUG-06** | Render `<App />` and query Settings, Copy Link, Download CSV, and `[thing]` controls via `getByRole('button', { name: ... })`. Assert all are keyboard-focusable buttons accessible in the a11y tree. | Wrap Settings, Link, Download, and `[thing]` icons in MUI `<IconButton aria-label="...">` / `<Button>`. |

### Batch B — P1 High-Priority Bugs

| Bug ID | Failing Regression Test to Write First | Fix Summary |
| :--- | :--- | :--- |
| **BUG-07** | Export CSV with: (a) a game containing quotes in its title, (b) an unrated user cell, (c) multi-user averaged rating (`8.5`), and (d) custom sort order. Assert column count matches header on every row, quotes are RFC-4180 escaped, `8.5` stays in one cell, and row order matches `getSortedGames()`. | Build CSV columns without `.filter(v => v)` dropping `""`, wrap `avgUserRating` in an array before spreading, escape `"` as `""`, sort via `getSortedGames()`, and clean up object URL + anchor element. |
| **BUG-08** | Render 25 games at 25/page (and 50 games at 25/page → filter down to 10 games while on page 2). Assert pagination count is `1` (no empty Page 2 / `"26 - 25"`) and `page` resets/clamps whenever filtered game count shrinks. | Use `Math.max(1, Math.ceil(len / gamesPerPage))` and clamp `page` when filtered games length changes. |
| **BUG-09** | Request 20 (or 40) uncached game IDs via `getGames`. Assert `getBggGames` is called exactly `1` (or `2`) times and NEVER called with `[]`. | Use `Math.ceil(missingGameIds.length / gamesPerPage)` (and guard `if (gameIdsToLoad.length === 0) continue`). |
| **BUG-10** | Load URL `?u=alice&iw=2.5`. Assert Ideal Weight initializes to `2.5` (not `2`) and URL preserves `iw=2.5`. | Change `parseInt(param)` to `parseFloat(param)` in `getNumberQueryParam`. |
| **BUG-11** | On `By Username`, toggle Geek Rating on and User Rating off. Assert URL query params include `sgr=1` and `sur=0`. | Allow column visibility and scoring params in `getShouldIncludeQueryParam` on all tabs where those settings are editable. |
| **BUG-12** | Mock `localStorage.setItem` throwing `QuotaExceededError` (both with `gameExpirations` having 1 item at index 0, and with `gameExpirations` empty). Assert index `0` is evicted and empty expirations terminates gracefully without stack overflow. | Fix `index >= 0` check, bail out safely when nothing left to evict, update `accessDate` on reads, and parse dates before comparing. |
| **BUG-13** | Feed `bggGameToGrGame`, thread parser, and geeklist parser XML missing `poll.results`, `statistics`, `yearpublished`, empty `articles`, and empty `geeklist.item`. Assert graceful defaults with zero crashes. | Add optional chaining and safe defaults throughout `GrApi.ts` and fix XML array types (`thumbnail?.[0]`, `subject?.[0]`, `title?.[0]`). |
| **BUG-14** | Mock HTTP 401, HTTP 500, and network error from `fetch`. Assert distinct, accurate error messages (not `"too many requests"`) and verify retry stops immediately at `maxRetries` without an extra fetch. | Return/throw immediately on `tries >= maxRetries` and track structured error types (`rateLimit`, `unauthorized`, `notFound`, `network`). |
| **BUG-15** | Update `usernames` state (including usernames with spaces). Assert `gameIdsInput` is untouched and `usernamesInput` stays properly formatted. | Fix `setGameIdsInput` typo to `setUsernamesInput` (preserving quotes around usernames with spaces). |

*(Additional loading resilience fixes shipped alongside Batch B: `BUG-18` `AbortSignal` cancellation for superseded/StrictMode loads, safe `localStorage` JSON parsing + shape validation, and centered indeterminate loading spinner. Quick P2/P3 bug sweep can follow in Phase 4: `BUG-17`, `BUG-19`–`BUG-30`, especially `target="_blank"`, `www.` paste regex, `30 - 0` playtime display, hyphenated usernames, missing `useEffect` deps, and intro card typos.)*

---

## Phase 3: High-Impact Feature & UX Release (Completed — `TECH-02` Pending Deploy)

Shipped the highest-leverage architecture, scoring, filtering, and loading UX improvements:

1. [x] **Extract pure domain modules (`TECH-03`)**
   - Split `App.tsx` (1,629 → 957 lines) into focused modules:
     - `src/domain/scoring.ts` (GR Index, player count score, weight/time/year scoring)
     - `src/domain/filtering.ts` & `src/domain/sorting.ts`
     - `src/domain/csv.ts`
     - `src/components/SettingsDrawer.tsx`, `src/components/IntroCards.tsx`, `src/components/LoadingOverlay.tsx`
2. [x] **Fix out-of-the-box GR Index UX (`FEAT-01` + `FEAT-02`)**
   - **Auto-exclude unrated user ratings (`FEAT-01`):** Detects when `<10%` of loaded games are rated and auto-hides/excludes User Rating (with snackbar notice and `sur`/`scur` overrides).
   - **Average GR Index scores (`FEAT-02`):** Switched GR Index aggregation from product (`score *= ...`) to arithmetic mean (`Scoring.test.ts`).
3. [x] **Remember username(s) (`FEAT-03`)**
   - Persists last loaded username(s) in `localStorage` (`savedUsernames`) and pre-populates the input on return visits **without auto-loading**. Preserved across `Clear Cache`.
4. [x] **Community crowd-pleasers & loading UX (`FEAT-04`, `FEAT-05`, `UX-01`, `UX-02`, `UX-09`)**
   - **Want to Play & Collection Status columns (`FEAT-04`)** — compact `Status` badge & `Plays` columns plus separate filters for all payload statuses (`Owned`, `Want to Play`, `Wishlisted`, `Rated`, `Want to Buy`, `Preordered`, `For Trade`, `Want in Trade`, `Prev. Owned`). Also resolved `BUG-16`.
   - **Match ANY / Match ALL intersection mode (`FEAT-05`)** — combined single `List Matching` setting supporting both multi-user and cross-source intersection, plus empty-filter card.
   - **Ascending/Descending sort toggle (`UX-02`)** (`sd` query param) and **clickable `1p`–`10p` player-count chips & independent header meeple toggles (`UX-01`)** (`scpcs` query param, legacy `pc=2+4` compatible).
   - **Better large-list progress UX & cancel button (`UX-09`)** — `"Queued at BGG — waiting for response (attempt X/10)..."` status subtitle and `AbortController` cancel button.
5. [x] **Secure BGG Auth Proxy (`TECH-02`) — *code complete; deploy pending user `wrangler` run***
   - Added Cloudflare Worker in `bgg-proxy/` (`src/index.ts`, `wrangler.toml`, `README.md`), `geekrankerweb/.env.example`, and 15 Vitest unit tests (`BggProxyWorker.test.ts`). Deploy with `wrangler login`, `wrangler secret put BGG_TOKEN`, and `wrangler deploy`, then point `REACT_APP_BGG_PROXY_URL` to the Worker URL.
   - **Live browser QA pass:** Desktop (`1280×900`) and mobile (`375×812`) pass executed against `http://localhost:3000/`.

---

## Phase 4: XML Cleanup, Analytics & Deeper BGG Features (P2)

- [x] **XML Parser Cleanup (`TECH-06B`):** Replaced `xml2js` (+ Node polyfills `buffer`, `timers`, `vite-plugin-node-polyfills`) with native browser `DOMParser` (`src/xmlParser.ts`, `XmlParser.test.ts`).
- [x] **P2/P3 Bug Sweep (`BUG-17`–`BUG-20`, `BUG-22`–`BUG-23`, `BUG-25`–`BUG-30`):** Fixed `target="_blank"`, `www.` paste regex, `30 - 0` playtime/unweighted scoring, hyphenated username sorting, vertical `ID` label, dynamic Sort dropdown options, single-line inputs, sorted `[thing]` export, tied $O(n \log n)$ `updateRanks`, empty thread/GeekList state, and intro/CSS typos.
- [x] **Power-User UX (`UX-13`, `UX-04`, `FEAT-06`, `UX-03`, `UX-10`):** Added `All` settings toggle in Settings header, quick title search (`"Find game..."`), hide/restore games (`?hide=` + `UNDO` snackbar), GR Index hover/tap breakdown popper, Game Detail slide-over drawer with 100% stacked poll bars, and isolated horizontal table scroll (`Phase4Batch2.test.tsx`).
- [x] **Year / Weight / Playtime Range Filters (`FEAT-09`):** Added Min/Max range inputs in Settings drawer across all tabs, URL sync (`wmin`/`wmax`/`tmin`/`tmax`/`ymin`/`ymax`), removable toolbar chips, and empty-filter clear button (`Filtering.test.ts`, `Phase4Batch3.test.tsx`).
- [x] **Privacy-Friendly Analytics (`FEAT-10`):** Added optional cookie-less Cloudflare Web Analytics beacon (`src/analytics.ts`, `REACT_APP_CF_ANALYTICS_TOKEN`) enabled only in production builds on non-local hostnames (`Analytics.test.ts`).
- [ ] **Deferred Post-Deploy (Phase 4 Backlog):**
  - `FEAT-08` + `TECH-04` — BGG mechanics/categories/designers + cache schema versioning (defer until `TECH-02` proxy caching is live).
  - `UX-05`, `UX-06`, `UX-08` — custom GR Index factor weight sliders, Game Night presets, and Owned By / Wanted By row badges.
  - `FEAT-07`, `FEAT-11`, `FEAT-12` — custom Best/Rec player-count vote weighting, chip/tag username input, and in-app Help guide.

---

## Phase 5: Ambitious Features (Backend-Enabled — P3+)

- **Game Night Voting (`FEAT-13`):**
  - **Recommended low/zero-cost architecture:** Extend the Phase 3 **Cloudflare Worker** with **Cloudflare D1 (SQLite)** or **Cloudflare KV** (or **Supabase** free tier) — fits a backend-savvy maintainer cleanly with ~$0/mo operating cost and no BGG ToS monetization conflicts.
  - **MVP Flow:**
    1. Host filters/ranks their group's collections in Geek Ranker and clicks **"Create Game Night Vote"** (selects top N or hand-picked shortlist).
    2. Backend creates an immutable poll snapshot (short URL like `geekranker.com/vote/abc123`, expires after 14 days).
    3. Friends open the link on mobile (no login required), see game thumbnails, player-count fit, playtime, weight, and cast votes (Approval / Top-3 / Ranked Choice).
    4. Live results view highlights the winner(s) for game night!

---

## Recommended Immediate Next Action

Review and merge `phase-4/range-filters-and-analytics`, then deploy the **`bgg-proxy` Cloudflare Worker (`TECH-02`)**, optionally configure **`REACT_APP_CF_ANALYTICS_TOKEN` (`FEAT-10`)**, push local `master`, and publish GitHub Pages (`npm run deploy`). Use real post-deploy usage and feedback to prioritize deferred Phase 4 items (`FEAT-08`+`TECH-04`, `UX-05`, `UX-06`, `UX-08`) and Phase 5 (`FEAT-13`).
