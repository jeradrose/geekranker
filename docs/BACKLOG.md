# Geek Ranker — Product & Engineering Backlog

> **Priority Scale:** `P0` = Must fix/implement immediately · `P1` = High priority (next milestone) · `P2` = Medium priority (valuable improvement) · `P3` = Low priority (nice to have) · `P4` = Someday/maybe (fine if we never do it)
>
> **Complexity Scale:** `1` = Super easy (<1 hr, localized change) · `2` = Easy (a few hours, straightforward logic/UI) · `3` = Moderate (multi-component, state/URL/cache design) · `4` = Hard (architectural change, external API limits, or new infra) · `5` = Highly complex (backend/DB, multi-user sync, auth/abuse prevention)

---

## Executive Summary

Last audited at `master` commit `c32722e` (Dec 31, 2026).

Geek Ranker has moved to **React 18 / TypeScript / MUI v5 / Vite 6 / Vitest 5 / jsdom 31**, backed by a **Cloudflare Worker BGG auth proxy** (`bgg-proxy/`) and **Cloudflare Web Analytics** (`www.geekranker.com`).

- **Current health:** `25/25` Vitest suites (`201/201` tests) passing, `tsc --noEmit` clean, `npm audit` at **0 vulnerabilities**, and strict-mode console warning audit passing with 0 warnings/errors.
- **Progress against original backlog:** All `P0` and `P1` items are closed, **29 of 30 audited bugs** are fixed, and **27 items remain open** (`0` P0, `1` P1, `13` P2, `10` P3, `3` P4) including the Dec 31 follow-up roadmap additions.
- **Recommended Next Batches:**
  1. **Batch 1 — Reliability, Caching & Hook Cleanup:** `TECH-09` (shared `bgg-proxy` caching), `TECH-11` (Error Boundary), `TECH-14` (analytics `spa: false`), `BUG-24` / `TECH-12` (pure URL sync + immutable score/rank derivation).
  2. **Batch 2 — Data Unlock:** `TECH-04` (cache schema versioning) + `TECH-10` (`game-<id>` TTL + Refresh) → **`FEAT-08`** (Mechanics, Categories, Designers, Publishers, Min Age, BGG Rank).
  3. **Batch 3 — Search & Discovery Upgrade:** **`FEAT-16`** (Option 3 static rank-sorted search index; also unlocks `FEAT-15`).
- **Also shipped beyond the original backlog:** BGG game name/ID autocomplete with instant-add `By Game` UX, smart BGG URL/`[thing]` paste parsing with tab auto-switching, conditional Status Matching (`ANY`/`ALL`), mobile scroll/sticky-header/Android drawer polish, Dependabot/audit sweep, and runtime console warning cleanup.

---

## Open Items

### 1. Open Bugs (1)

| ID | Title | Priority | Complexity | Reporter | Source / Code Reference | Details & Impact |
| :--- | :--- | :---: | :---: | :--- | :--- | :--- |
| **BUG-24** | URL sync `useEffect` lacks explicit dependency array; two `useMemo` hooks mutate `allGames` objects in place | **P2** | 2 | `Antigravity` | `App.tsx` | **Partially resolved in `85e4c94`:** `window.addEventListener("resize")` now has `[]` deps and `history.replaceState` skips unchanged URLs. Still open: add explicit dependencies to the URL sync `useEffect` and replace in-place `useMemo` score/rank mutation with pure derived arrays. |

### 2. Open Feature Requests (8)

| ID | Title | Priority | Complexity | Reporter | Recommendation / Notes |
| :--- | :--- | :---: | :---: | :--- | :--- |
| **FEAT-07** | Customizable Player Count vote weighting (e.g., equal weight for "Best" and "Recommended", or user-adjustable slider) | **P2** | 2 | `@Roygbiiv` | **Worth considering.** Currently hardcoded to Best = `1.0`, Recommended = `0.75`, Not Recommended = `0.0` (`GrApi.ts`). Adding a simple mode toggle in Settings (e.g., `"Prefer Best (100/75)"` vs `"Best = Recommended (100/100)"` or a slider for Recommended weight) is very clean because `bestPercent` and `recommendedPercent` are already stored on `PlayerCountStats`. Requires calculating scores dynamically rather than only at cache time. |
| **FEAT-08** | Support additional BGG metadata: Mechanics, Categories/Genres, Designers, Publishers, Min Age, BGG Rank | **P2** | 3 | `@jader201` | **High value, moderate complexity.** BGG's `thing` XML already returns `<link>` entries (`boardgamecategory`, `boardgamemechanic`, `boardgamefamily`, `boardgamedesigner`, `boardgameartist`, `boardgamepublisher`) and `minage`—no extra API calls needed. Existing cached `game-<id>` entries lack these fields, so pair with `TECH-04` cache schema versioning plus multi-select filter UI and compact display chips/columns. |
| **FEAT-11** | Improved multi-username input (chip/tag input or comma separation instead of space + quotes) | **P2** | 2 | `@Team Pixie`, `@Le Yann` | **Worth considering.** Quotes workaround (`"Team Pixie"`) works but isn't discoverable. Replacing the raw text field with an MUI chip/tag input (or supporting comma-separated usernames + clear helper text) eliminates username-with-spaces friction permanently. |
| **FEAT-12** | In-app Help / Formula Guide explaining GR Index & Settings | **P2** | 2 | `@cicerunner`, `@ZeekLTK` | **Worth considering.** Breakdown poppers (`UX-03`) and the Game Detail Drawer (`UX-10`) already explain individual scores, but a clean `?` Help modal/drawer explaining GR Index math, Ideal Weight/Time/Year curves, and Settings options is still open. |
| **FEAT-13** | Game Night Voting (share a filtered shortlist and let friends vote on what to play) | **P3** | 5 | `@jader201`, `@pancakesown`, `@PrinceHamlet` | **Ambitious flagship feature.** Lets a host load combined collections, narrow down to a shortlist, create a shareable "Game Night Poll" link, and let friends vote (Ranked Choice / Approval / Top-3) in real time without accounts. Requires lightweight backend + storage (e.g., Cloudflare Workers + D1/KV), expiration/cleanup, and basic anti-spam. |
| **FEAT-14** | Revisit Ideal Time scoring formula (log/ratio curve option & handling `min` vs `max` playtime) | **P3** | 2 | `@Team Pixie`, `@jader201` | **Worth auditing.** Current ratio formula `min(ideal, max) / max(ideal, max)` scores a 30–60 min game as `0.5` for ideal time `30`, even though `30` is within its playtime range. Consider scoring `1.0` when `idealTime` falls inside `[minPlayTime, maxPlayTime]` or using midpoint. |
| **FEAT-15** | Load BGG Top N games (e.g., Top 100 / Top 500 by GeekScore) without creating a GeekList | **P4** | 4 | `@Roygbiiv` | **Low priority / high friction.** BGG's XML API2 has no endpoint for "Top N overall games" (only `hot` top 50 trending). Supporting Top 500 would require scraping or a periodically synced static JSON snapshot (note: pairs naturally with `FEAT-16`!). |
| **FEAT-16** | Option 3: Static rank-sorted search index for `By Game` autocomplete | **P2** | 3 | `Antigravity` | **High leverage.** `GameSearchProvider` and `bggRank` are already wired in `domain/gameSearch.ts`. Plugging in a compact gzipped static JSON index of ranked BGG games (refreshed periodically via GitHub Actions) makes autocomplete instant (`0ms`), immune to BGG `429`s, and rank-sorted — falling back to live `/xmlapi2/search` only for obscure/brand-new releases. Doubles as the data foundation for `FEAT-15`. |

### 3. Open UX & Product Ideas (6)

| ID | Title | Priority | Complexity | Reporter | Details & Rationale |
| :--- | :--- | :---: | :---: | :--- | :--- |
| **UX-05** | Custom GR Index Factor Weights (sliders instead of binary on/off) | **P2** | 3 | `Antigravity` (inspired by `@rcbricey`) | `@rcbricey` noted that enabling Average/Geek Rating skewed personal results too much toward BGG popularity. Letting users weight factors (e.g., User Rating `2x`, Player Count `2x`, Avg Rating `0.5x`) turns GR Index into a true personalized ranking engine. |
| **UX-06** | "Game Night Presets" (1-click scenarios like *2p Weeknight*, *4p Heavy Euro*, *6p Party*, *Solo*) | **P2** | 2 | `Antigravity` | One-click preset chips (plus saved custom user presets in `localStorage`) so users don't have to reconfigure 6 sliders/toggles every game night. |
| **UX-07** | Smart "Random Picker" / "Pick for Me" from Top N filtered results | **P3** | 1 | `Antigravity` (inspired by `@PrinceHamlet`) | Lightweight weighted randomizer ("Spin from top 10") to break decision paralysis instantly. |
| **UX-11** | Dark Mode | **P3** | 2 | `Antigravity` | Optional dark mode theme toggle *(sticky `Game` column split out to `UX-14`).* |
| **UX-12** | Saved Lists / Bookmarks & "Load BGG Hotness" quick button | **P4** | 2 | `Antigravity` | Let users bookmark favorite GeekLists/threads/groups locally, and add a 1-click "BGG Hot 50" loader (using BGG's official `/xmlapi2/hot?type=boardgame` endpoint). |
| **UX-14** | Sticky `Game` column on horizontal scroll | **P2** | 2 | `Antigravity` | Split out from `UX-11`. Pin the `Game` column (`position: sticky; left: 0`) when scrolling wide tables horizontally — high everyday payoff on mobile (~64% of visits) and multi-user desktop tables. |

### 4. Open Tech Debt & Infrastructure (12)

| ID | Title | Priority | Complexity | Reporter | Details & Rationale |
| :--- | :--- | :---: | :---: | :--- | :--- |
| **TECH-04** | Add cache schema versioning & fix `localStorage` cache management (or move to IndexedDB) | **P2** | 2 | `Antigravity` | Needed for `FEAT-08` (new BGG fields) and to eliminate `localStorage` 5MB quota pressure on large collections like `@nightcrawler555`'s 4,000-game wishlist. |
| **TECH-08** | Optimize large-list rendering performance (200–1,000+ rows) | **P3** | 2 | `@jader201`, `Antigravity` | **Partially improved in `85e4c94`** (memoized filtering/sorting + removed status-toggle flash). Still open: plain HTML/CSS classes inside table rows instead of per-bar `styled-components`, and `useTransition` for Settings toggles. Only adopt virtualization (`@tanstack/react-virtual`) if production builds still lag at 200+ rows. |
| **TECH-09** | Shared edge caching (`caches.default`) + bounded L1 isolate cache in `bgg-proxy` | **P1** | 2 | `Antigravity` | Right now `bgg-proxy` only sets browser `Cache-Control` headers; `workers.dev` does not share an edge cache across users. Add a bounded L1 memory cache (works immediately on `workers.dev`) plus `caches.default` persistence (activates cleanly on custom domains / compatible zones) for `/xmlapi2/thing` and `/xmlapi2/search` to reduce cold latency and BGG `429` risk. |
| **TECH-10** | `game-<id>` cache TTL (14–30 days) + manual Refresh action | **P2** | 2 | `Antigravity` | User collections expire after 24h, but individual `game-<id>` entries never expire unless evicted or cleared. Adding a 14–30 day TTL (plus a refresh action) prevents newer games' ratings, weights, and player-count polls from going stale silently. Pairs with `TECH-04`. |
| **TECH-11** | React Error Boundary with recovery UI | **P2** | 1 | `Antigravity` | Prevent unexpected render/state errors from white-screening the app by wrapping `<App />` in an Error Boundary offering **Reload** and **Clear cache & reload**. |
| **TECH-12** | Follow-up modularization of `App.tsx` (1,899 lines) & `GameRanker.tsx` (1,137 lines) | **P2** | 3 | `Antigravity` | Extract pure URL state helpers (`urlState.ts`), a game loader hook, and table row/header subcomponents before larger features like `FEAT-08` and `UX-05`. Pairs with `BUG-24`. |
| **TECH-13** | Bundle code-splitting (lazy drawers + Vite `manualChunks`) | **P3** | 1 | `Antigravity` | Production JS is `606.58 kB` (`194.52 kB` gzip), above Vite's `500 kB` chunk warning. Lazy-load `SettingsDrawer` and `GameDetailDrawer` and split `@mui` vendor chunks for faster initial mobile loads. |
| **TECH-14** | Disable SPA pageview inflation (`"spa": false`) in Cloudflare Web Analytics | **P3** | 1 | `Antigravity` | Prevent `history.replaceState` filter/sort URL syncs from inflating Page Views in Cloudflare Web Analytics (`290` of `430` recent views were in-app transitions). |
| **TECH-15** | Playwright E2E smoke tests (desktop + 390px mobile) | **P3** | 3 | `Antigravity` | Add real-browser smoke tests covering sticky headers, Android drawer scroll, autocomplete taps, and remove/undo flows that jsdom cannot verify. |
| **TECH-16** | Custom domain for `bgg-proxy` (`api.geekranker.com`) | **P3** | 1 | `Antigravity` | Cleaner logs and unlocks standard Cloudflare zone edge caching & rules. |
| **TECH-17** | Repo & test hygiene: prune stale branches and quiet test `act(...)` warnings | **P3** | 1 | `Antigravity` | Delete stale local branches (`experimental-updates`, `feat/improve-paste-ux`) and wrap async test triggers cleanly so real warnings stand out. |
| **TECH-18** | Optional GitHub Actions auto-deploy to `gh-pages` | **P4** | 1 | `Antigravity` | Automate GitHub Pages deploys on push to `master` instead of running `npm run deploy` locally. |

---

## Open Summary Counts by Priority

- **P0 (Must Fix / Implement):** 0 open
- **P1 (High Priority):** 1 open (`TECH-09`)
- **P2 (Medium Priority):** 13 open (`BUG-24`, `FEAT-07`, `FEAT-08`, `FEAT-11`, `FEAT-12`, `FEAT-16`, `UX-05`, `UX-06`, `UX-14`, `TECH-04`, `TECH-10`, `TECH-11`, `TECH-12`)
- **P3 (Low Priority):** 10 open (`FEAT-13`, `FEAT-14`, `UX-07`, `UX-11`, `TECH-08`, `TECH-13`, `TECH-14`, `TECH-15`, `TECH-16`, `TECH-17`)
- **P4 (Someday / Maybe):** 3 open (`FEAT-15`, `UX-12`, `TECH-18`)

---

## Closed Items (Completed & Shipped)

### Closed Bugs (29)

| ID | Priority | Title | Commit(s) |
| :--- | :---: | :--- | :--- |
| **BUG-01** | P0 | Loading indicator vanishes & intro screen reappears during BGG HTTP 202 retries | `0889c0e`, `5666509` |
| **BUG-02** | P0 | Nonexistent BGG username crashes with unhandled `TypeError` & freezes UI | `001b304`, `6327d6f` |
| **BUG-03** | P0 | Unrated games sort as `10` when sorting by User Rating or Individual User Rating | `34de16a` |
| **BUG-04** | P0 | Previous tab's inputs/columns leak across tabs, zeroing GR Index & duplicating BGG requests | `fef3597` |
| **BUG-05** | P0 | Expired user cache duplicates `UserStats` entries, breaking user ratings | `82950cf` |
| **BUG-06** | P0 | Toolbar icons (`Settings`, `Link`, `Download`, `[thing]`) inaccessible without `<button>` | `fdbbd66` |
| **BUG-07** | P1 | CSV export corrupts rows (empty cells, spread avg rating, sort order, quote escaping, cleanup) | `6227390` |
| **BUG-08** | P1 | Off-by-one pagination phantom last page & missing page clamp on shrink | `a200afb` |
| **BUG-09** | P1 | Off-by-one batching in `getGames` fires empty `thing?id=` call on multiples of 20 | `9335eee` |
| **BUG-10** | P1 | `Ideal Weight` half-steps truncate to integers in shared URLs | `34ad5a9` |
| **BUG-11** | P1 | Non-advanced tabs strip user-configured column/scoring query params from shared URLs | `7fd62f8` |
| **BUG-12** | P1 | `setLocalStorageSafely` infinite recursion on full quota & skipped index `0` eviction | `0892e2c` |
| **BUG-13** | P1 | BGG XML parsing crashes on missing optional fields (`poll`, `result`, `statistics`, etc.) | `96f3e92`, `6327d6f` |
| **BUG-14** | P1 | All BGG errors falsely report `"too many requests"` & retry cap runs one extra fetch | `91ab147` |
| **BUG-15** | P1 | `useEffect([usernames])` overwrote `gameIdsInput` instead of syncing `usernamesInput` | `366fcde` |
| **BUG-16** | P2 | `includeRated` over-fetched unrated non-owned/non-wishlisted collection items | `a0f8a42` |
| **BUG-17** | P2 | Game links had `target="_balnk"` typo and lacked `rel="noopener noreferrer"` | `49cbdc7` |
| **BUG-18** | P2 | URL paste parser failed on `www.` / slash-less URLs; stale mid-load races | `49cbdc7`, `fdf800d`, `8b96b0f`, `86c33a0` |
| **BUG-19** | P2 | Malformed playtime (`30 - 0`) and inflated Ideal Weight scores for unweighted games | `49cbdc7` |
| **BUG-20** | P2 | Sorting by individual user failed for hyphenated usernames | `49cbdc7` |
| **BUG-21** | P2 | `getAvgUserRatings` denominator / empty-array reduce risk | `fef3597`, `11139ed` |
| **BUG-22** | P2 | `Game ID` toggle switch in Advanced tab wiped table & triggered full reload | `49cbdc7` |
| **BUG-23** | P2 | `GeekList` tab ignored `gameIdFilter` bypass | `49cbdc7` |
| **BUG-25** | P2 | Vertical view Game ID label, `showYear` width, and Settings Sort dropdown options | `c494b1d` |
| **BUG-26** | P2 | `multiline` enabled on single-line inputs & missing `id`/`name` attributes | `c494b1d` |
| **BUG-27** | P3 | `[thing]` copy ignored active sort order; `clearCache` could show negative item count | `c494b1d` |
| **BUG-28** | P3 | `updateRanks` in-place sort, non-tied ranks, and $O(n^2)$ scaling | `c494b1d` |
| **BUG-29** | P3 | Typos & copy-paste errors across intro cards, tips, meta description, and CSS | `561c850` |
| **BUG-30** | P3 | Zero-game thread / GeekList silently fell back to intro card | `c494b1d` |

### Closed Feature Requests (8)

| ID | Priority | Title | Commit(s) |
| :--- | :---: | :--- | :--- |
| **FEAT-01** | P0 | Auto-hide / auto-exclude User Rating when <10% of loaded games are rated | `85a449a` |
| **FEAT-02** | P1 | Average GR Index component scores (arithmetic mean instead of product) | `a96e23a` |
| **FEAT-03** | P1 | Remember last username(s) in `localStorage` and pre-populate on revisit | `0a45f73`, `9e754c0` |
| **FEAT-04** | P1 | BGG collection status filters & compact `Status` / `Plays` columns | `a0f8a42`, `650b53c` |
| **FEAT-05** | P1 | Cross-reference / Intersect lists (`Match ANY` vs `Match ALL`) | `79605c0`, `650b53c` |
| **FEAT-06** | P2 | Allow hiding and restoring specific games on any list (with Undo snackbar) | `53854da`, `3a9a7fe` |
| **FEAT-09** | P2 | Year, Weight, and Playtime Min/Max range filters + toolbar chips + input sanitization | `110ac9d`, `aba29a9`, `83a5580` |
| **FEAT-10** | P2 | Privacy-friendly usage analytics (Cloudflare Web Analytics beacon) | `e1d2559` |

### Closed UX Items (8)

| ID | Priority | Title | Commit(s) |
| :--- | :---: | :--- | :--- |
| **UX-01** | P1 | Clickable 1–10 player count chips & independent scoring toggles | `ce11406` |
| **UX-02** | P1 | Ascending / Descending column sort toggle | `521b37b` |
| **UX-03** | P2 | GR Index breakdown interactive hover/tap popper table | `2a4c794`, `981b4b5`, `6071a98`, `4388659` |
| **UX-04** | P2 | Quick title search bar above table (punctuation/accent/token-gap tolerant) | `c8d52ed`, `bc7bf60`, `1b9d66d` |
| **UX-08** | P2 | "Owned By" / "Wanted By" & Plays breakdown poppers + drawer user names | `de80d94`, `4388659` |
| **UX-09** | P1 | BGG queued status text, progress indicator, and Cancel button (`AbortController`) | `87eeb29`, `9b6312e` |
| **UX-10** | P2 | Game Detail slide-over drawer with GR Index breakdown & stacked player-count polls | `2a4c794`, `3a9a7fe`, `de80d94` |
| **UX-13** | P2 | "All" toggle in Settings drawer header to reveal Advanced settings on any tab | `9ea05cc`, `bc7bf60`, `6071a98` |

### Closed Tech Debt & Infrastructure (7)

| ID | Priority | Title | Commit(s) |
| :--- | :---: | :--- | :--- |
| **TECH-01** | P0 | Comprehensive Vitest + React Testing Library baseline & regression suite | `b76a884`, `b93faac`, `4901545`, `2f5397e`, `dc062c9`, `61f80a4`, `187a689`, `826cf4f` |
| **TECH-02** | P1 | Cloudflare Worker BGG auth proxy (`bgg-proxy/`) + LAN dev proxy route | `c3e5b63`, `8a5b89d` |
| **TECH-03** | P1 | Initial modular extraction (`filtering`, `scoring`, `sorting`, `csv`, `LoadingOverlay`, `IntroCards`, `SettingsDrawer`) | `a48c412`, `11139ed`, `1211067`, `79ab13a`, `82eb6e3`, `fc7a9ea` |
| **TECH-05** | P1 | Repo hygiene: retired legacy C# backend, GCP deploy, and VS project files | `a8e0f3e` |
| **TECH-06A** | P1 | Migrated build & test toolchain from Create React App to Vite + Vitest | `e523968`, `4c7f49a`, `98696b0` |
| **TECH-06B** | P2 | Replaced `xml2js` + Node polyfills with native browser `DOMParser` | `e6370a0`, `303ba6d` |
| **TECH-07** | P1 | GitHub Actions CI workflow (`tsc --noEmit`, tests, build) | `03613cc` |

### Shipped Beyond Original Backlog

| Feature / Improvement | Commit(s) |
| :--- | :--- |
| BGG Game Name & ID Autocomplete + instant-add `By Game` UX + direct row `×` remove (with back-to-back-safe Undo) | `03cb5c9` |
| Smart BGG paste parser (`[thing]`, URLs, IDs) & cross-tab URL auto-switching | `8b96b0f`, `86c33a0` |
| Conditional Status Matching (`ANY` / `ALL` when 2+ collection statuses enabled) | `650b53c` |
| Mobile scroll/zoom/sticky-header polish, keyboard-aware footer, condensed per-page footer & Android Drawer scroll fix | `443bb85`, `61f7252`, `81860c5`, `20df140`, `2862d50`, `e72c0ce`, `069ebea`, `613e1ab`, `6696a6b` |
| Dependency vulnerability sweep (`npm audit`: 0 vulnerabilities; Vitest 5 / jsdom 31) | `9060a56` |
| Runtime console warning audit (`StrictMode` test), invalid `?tab`/`gamesPerPage` guards & manifest cleanup | `c32722e` |
