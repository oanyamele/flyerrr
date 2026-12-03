# Lab 9: Testing AI-Generated Code

**Course:** CSCI-492-01 Senior Project II · **Project:** Flyerrr (`oanyamele/flyerrr`)
**Author:** Nicholas Caesar · **Date written:** December 1, 2026 · **Type:** individual

> Lines marked **[CHECK]** are my own judgment calls. I edit them before converting this to PDF.

---

## 1. Deliverables

| Deliverable | Where |
|---|---|
| Test-focused pull request | [PR 85: Test the sign-in limiter, origin check and API error paths](https://github.com/oanyamele/flyerrr/pull/85), merged |
| Test Coverage Report | Section 4 below, taken from PR 85's CI run `46778022904` |
| Related: bug found while writing the tests | [PR 86: Keep a shared address from locking a class out of sign-in](https://github.com/oanyamele/flyerrr/pull/86), merged |
| Related: integration failure the test suite caught | [PR 83: Fix main after the QR-only button rename](https://github.com/oanyamele/flyerrr/pull/83), merged |
| Refactor that made the unit tests possible | [PR 84: Lab 7 server split](https://github.com/oanyamele/flyerrr/pull/84), merged |

---

## 2. Finding what was actually untested

I used Claude Code to list every test and every error status the API tests already assert, before
writing anything new. The point was not to add tests where coverage was already strong.

**Already strong, so no new tests:**
- **Check-in** (`server/api.test.ts`): forged codes, wrong event, reused codes, duplicate check-ins, expired codes, codes the server never issued, codes replaced by a newer one, non-officers validating, signed-out requests.
- **Permissions:** about 60 assertions on who may edit or delete events, invite editors, manage members, and review organizations.

**Real gaps:**

| Gap | Why it mattered |
|---|---|
| The sign-in/sign-up limiter had **no test at all** | It is the main defense against password guessing. Nothing checked the 429, `Retry-After`, the per-email limit or the 15-minute window. |
| Error paths: unknown `/api` path, invalid JSON, oversized body | These go through the shared error handler, and none were checked. |
| The cross-origin write check was tested on one route with one bad origin | A missing `Origin` header and look-alike origins were never tested. |
| Coverage measured only `src/data` | CI reported **99.7%**, but services, the `src/repositories` layer and the whole server were not counted. The number overstated how much was tested. |

[CHECK] Which gap I thought was most important, and why.

---

## 3. What was added (PR 85)

### 3.1 Middleware unit tests: `server/middleware.test.ts` (16 tests)

These run with **no Express, no server and no database**, in about 0.3 seconds, and they also run on a laptop without Postgres. That's only possible because Lab 7 (PR 84) turned the middleware into standalone functions.

- **Sign-in limiter:**
  - 30 guesses at one account, then 429 with `Retry-After: 900`;
  - the per-email limit holds across rotating IP addresses;
  - email letter case doesn't matter;
  - a class of 300 sharing one address isn't blocked, and attempt 301 is;
  - a lower per-address limit can be passed in;
  - sign-ups count toward the same limits;
  - logout, session checks and GET requests are never counted;
  - the window resets at exactly 15 minutes (mocked clock);
  - everyone is refused once 10,000 keys are being tracked, so a flood can't exhaust memory;
  - each app gets its own counters;
  - a body with no email doesn't crash it.
- **Origin check:**
  - no-store and nosniff headers on every response;
  - reads are allowed from any origin;
  - writes are allowed only from the app's own origin;
  - writes are refused from another origin, a look-alike (`flyerrr.example.evil.example`), plain `http`, a trailing slash, `null`, or with no `Origin` header at all.

### 3.2 API test through the real server and Postgres: `server/api.test.ts`

- An unknown path returns **404** when signed in and **401** when signed out, so a signed-out caller can't probe which paths exist.
- Invalid JSON returns **400**, and a 13 MB body returns **413**.
- 30 wrong guesses at one account, then the **correct password is still refused (429)**, because the limiter runs before the password check.
- The test restarts the server before and after itself. The existing suite already made about 29 sign-in calls from one address, close to the old limit, so without the restart this test could have broken unrelated tests.

### 3.3 Coverage scope: `vitest.config.ts` and `package.json`

- Coverage now also measures `src/services` and `src/repositories`. The 60% gate still applies only to `src/data`, so CI doesn't start failing on code that was never measured before.
- `test:api` now prints a server coverage table.

---

## 4. Test Coverage Report

Sources: CI on `main` before this lab (run `46773550643`), and PR 85's CI (run `46778022904`).

### 4.1 Client code (Vitest, V8 coverage)

| Folder | Before | After |
|---|---|---|
| **What the gate measured** | `src/data` only: **99.72%** of lines | `src/data`, `src/services`, `src/repositories`: **98.22%** of lines (1051 of 1070) |
| `src/data` | 99.72% lines, 97.52% branches | unchanged (no new client tests in this folder) |
| `src/services` | not measured | **100%** lines, 93.47% branches |
| `src/repositories` | not measured | **93.00%** lines, 89.18% branches |

**Weakest client files (now visible):**

| File | Lines | Uncovered |
|---|---|---|
| `src/repositories/RepositoryProvider.tsx` | 73.07% | 22–28 |
| `src/repositories/config.ts` | 71.42% | 9–10 |
| `src/repositories/openRepositories.ts` | 80.95% | 16, 23–25 |
| `src/data/bookmarks.ts` | 92.59% | 11–12 |

### 4.2 Server (Node test runner, `--experimental-test-coverage`)

| File | Lines | Branches |
|---|---|---|
| **All server files** | **93.48%** | 91.31% |
| `server/routes/events.ts` | 100% | 82.69% |
| `server/middleware/session.ts` | 97.73% | 94.44% |
| `server/routes/auth.ts` | 90.48% | 92.31% |
| `server/routes/organizations.ts` | 82.08% | 89.29% |
| `server/routes/checkIns.ts` | 81.51% | 87.88% |
| `server/database.ts` | 72.62% | 100% |
| `server/permissions.ts` | 65.33% (see caveat) | 100% |

**Caveat: the server numbers are indicative, not exact.** CI runs Node 20, and its built-in coverage reports lines through `tsx`'s TypeScript transform. Some "uncovered" lines are clearly executed. For example, `permissions.ts` lines 19–22 are the default-organization path, which the organization tests do run. The middleware files are marked uncovered only on their import and comment lines. I'm reporting the server table as a guide to where to look, not as a precise score. The client numbers come from Vitest and are reliable.

### 4.3 Remaining gaps, for a future sprint

1. `server/routes/checkIns.ts` lines 92–100 and 109–119 (the two attendance list routes): their uncovered branches need a test.
2. `server/routes/organizations.ts` lines 79–88 (part of the verification code).
3. `server/database.ts` lines 44–57 and 75–84: migration error handling.
4. `src/repositories/RepositoryProvider.tsx`: the provider's fallback branch.

---

## 5. Using AI to write tests, and checking that they test something

Claude Code drafted the tests. A passing test proves nothing unless it would fail on broken code, so I checked every test that way: **I deliberately broke the middleware in 8 ways**, one at a time, and confirmed each break made at least one test fail. Each file was restored after each check.

| Deliberate break | Tests that failed |
|---|---|
| Allow one extra attempt (`>=` → `>`) | 8 |
| Per-email limit removed | 7 |
| Per-address limit back to 30 (the demo lockout, see section 6) | 2 |
| Email letter case not normalised | 1 |
| Window never quite expires | 1 |
| Default per-address limit wrong | 1 |
| Origin check uses `startsWith` instead of an exact match | 1 |
| DELETE treated as a safe read | 1 |

**All 8 breaks were caught.**

**Where I changed the AI's work instead of accepting it:**
- **The first draft of the 429 API test was wrong after the limits changed.** It made 30 failed sign-ins with *different* emails from one address. Once PR 86 raised the per-address limit to 300, that no longer tripped the limiter. I rewrote it as 30 wrong guesses at *one* account, followed by the correct password being refused. That's a stronger test, and PR 86's own tests don't cover it.
- **The AI's first fix for the proxy problem guessed "1 proxy hop" for Render.** I checked before accepting it. Render doesn't document its proxy count; a community report says 3, and a wrong number lets clients fake their address. So the fix doesn't guess: the per-address limit is looser and the per-email limit stays strict.
- **An automatic merge silently dropped a closing `});`** between two tests. Lint caught it before anything was pushed.

[CHECK] One sentence on how I'd judge AI-written tests in the future.

---

## 6. What the tests found

1. **A demo-blocking bug (fixed in PR 86).**
   - **What:** while writing the limiter tests, I noticed Express was never told it runs behind Render's proxy. On staging, every student would look like the same address, and the old limit of 30 per address would have locked the whole site out after about 30 sign-ins in 15 minutes, for example a class signing up together at the demo.
   - **Fix:** per-address limit raised to 300, per-email limit kept at 30, and an opt-in `TRUST_PROXY_HOPS` setting that is off by default.
   - **Tested by:** three new API tests, all passing in CI.
2. **An integration failure (fixed in PR 83).**
   - **What:** after I merged my PRs for the demo, `main`'s CI failed. PR 59 renamed a button ("Show QR Backup Check-In" → "Show Check-In QR"), and a test added by PR 81 still clicked the old name. Each PR passed CI alone; only the combination failed.
   - **How it was handled:** CI caught it on the merge. I confirmed the app logic was intact, and fixed the one line of test.
   - **Lesson:** run CI on `main` after every merge, not only on each PR.
3. **The existing suite was close to its own limit.** It already made about 29 sign-in calls from one address. One more test could have started failing for unrelated reasons, so the new test restarts the server around itself.

---

## 7. Reflection

[CHECK] 3 to 5 sentences in my own words: what I learned about testing AI-generated code, what surprised me (for example, coverage reporting 99.7% while measuring one folder), and what I'd do differently.
