---
trigger: always_on
description: Git branching, atomic commit compartmentalization, Option A Red-to-Green bug fix workflow, and review checkpoint rules for Geek Ranker.
---

# Geek Ranker — Git & Review Workflow

These rules govern how changes are branched, committed, tested, and handed off for review so `master` stays clean and deployable while agents can work smoothly in logical batches.

## 1. Branch-per-Batch

- **Keep `master` clean and deployable.** Never commit WIP or multi-item work directly to `master`.
- **Cut one focused branch per logical phase or batch** (typically 4–8 atomic commits), using clear prefixes:
  - `phase-0/docs-and-housekeeping`
  - `phase-0/vite-migration`
  - `phase-1/baseline-tests`
  - `phase-2/p0-bug-fixes`
  - `phase-2/p1-bug-fixes`
  - `phase-3/extract-domain-modules`
  - `feat/<slug>`
- Never run `git push`, merge into `master`, or run `npm run deploy` without explicit user confirmation.

## 2. Atomic Commit Compartmentalization

- **One logical concern per commit:** One bug fix, one test module, or one cohesive feature slice per commit (~50–250 non-generated lines where practical) so any commit can be reviewed quickly or cleanly reverted.
- **Never mix refactoring with behavior changes:** Pure refactors (e.g., extracting modules out of `App.tsx`) get their own mechanical commit with zero logic changes and passing tests before and after.
- **Isolate noise:** Keep lockfile bumps (`package-lock.json`), documentation edits, dead-file cleanup, and typo sweeps (`BUG-29`) in separate commits so logic diffs stay focused.
- **Commit message format:** Match the repository's imperative style and include the Backlog ID when applicable, with a concise body explaining *why* and how it was verified:
  ```text
  Fix BUG-01: preserve loading state across BGG 202 retries

  - Use functional setApiState updates in fetchFromBgg so isRequestPending
    no longer clears currentlyLoading via a stale closure.
  - Verified: BggApi.test.ts and BugRegressions.test.tsx pass.
  ```
- **Verify before every green commit:** Run `tsc --noEmit` and the test suite inside `geekrankerweb/` (e.g., `npm test -- --run` once on Vitest, or `npm test -- --watchAll=false` while on CRA) before committing non-red commits.

## 3. Option A Red-to-Green Bug Fix Workflow (Phase 2+)

Bug-fix batches follow **Option A**:

1. **Red checkpoint commit:** The first commit on the bug-fix branch adds all failing regression tests for that batch (e.g., `Add failing regression tests for P0 bugs (BUG-01..BUG-06)`). Confirm the new tests fail for the expected reasons.
2. **Pause for review:** Stop after the red-test commit and present the tests + Commit Manifest so the user can review test coverage before any fix code is written.
3. **One fix per commit:** After approval, implement **one bug fix per commit** (`Fix BUG-XX: ...`), turning that bug's tests green one commit at a time without pausing between individual fixes.

## 4. Autonomy vs. Stop Checkpoints

- **Keep going** through all agreed commits inside the current batch/branch without stopping after every individual commit.
- **Stop and present a Commit Manifest** (`SHA | Backlog ID | Summary | Verification`) at:
  1. The **red-test checkpoint** in Option A (before implementing fixes).
  2. The **end of a branch/batch** for commit-by-commit review and merge approval.
  3. **Before opinionated product, API, URL, or architecture decisions** not already settled in `docs/BACKLOG.md` (e.g., GR Index formula changes, breaking query params, deleting legacy C# folders, adding dependencies/infra).
  4. **Unexpected test failures or scope creep** that deviate from the agreed batch.
