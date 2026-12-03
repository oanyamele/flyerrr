# Lab 4, Part 1: Raw Agent Output

| | |
|---|---|
| Student | Nicholas Caesar (nadcaesar), completed individually |
| Date run | November 24, 2026 (late; Lab 4 was due October 29) |
| Agent | Claude Code (Anthropic), model Claude Opus 5.5, used as the planning agent |
| Repository | github.com/oanyamele/flyerrr, `main` at commit `3a69cc1` |
| Mode | Planning only. The agent read files and made no code changes. |

## Prompt given to the agent (verbatim)

> You are my software engineering planning agent. Do not change any code in this task.
>
> Task: Analyze the repository context and plan the next sprint for this application, focusing on login and account security.
>
> Planning loop:
> 1. Inspect the relevant files: @src, @package.json, @docs/backlog.csv, @docs (including any ADRs). README.md is an empty stub, so do not rely on it.
> 2. Create a sprint plan with:
>    - a one-sentence sprint goal
>    - backlog candidates, each decomposed into small tasks numbered like F7.1, F7.1.1, F7.1.2, and mapped to existing backlog IDs where they exist
>    - estimates for each task
>    - risks and dependencies (including that there is no backend yet, and that the Supabase backend decision is still pending)
> 3. Propose one small first improvement and describe how it would be tested, but do not implement it.
> 4. Summarize the plan.
> 5. Wait for my feedback before continuing.

---

## Agent output (unedited below this line)

### 0. Corrections to the prompt's assumptions

I inspected `main` at `3a69cc1` before planning. Two assumptions in the prompt are out of date, so I planned against the actual code:

- **There is a backend.** `server/` is an Express + PostgreSQL API (merged in PR 56). It hashes passwords with argon2 (`server/app.ts:3`), stores sessions in `api_sessions` behind an HttpOnly `flyerrr_session` cookie (`server/app.ts:8,65`), and always creates new accounts as students (`server/app.ts:86`). Supabase was not built, so the "Supabase decision pending" risk no longer applies.
- **README.md is no longer empty.** It is short and points to `docs/bookmarks-backend.md`, which documents how to run the API.

The app still has two modes: offline (browser `localStorage`, the default) and HTTP (the API). Most of the remaining login risk is in offline mode and in how the two modes are switched.

### 1. Sprint goal

Make sign-in trustworthy in both modes, so that only the server can grant the officer role, the offline demo mode can't be used to fake an officer, and every abuse case is covered by an automated test.

### 2. Backlog candidates

Estimates are story points (1 = a few hours, 5 = most of a week for one person).

**F7.1 Close the offline-mode account gaps.** Maps to issue #16 (F1.5) and backlog F07-02. Total 6 pts.

| Task | What and where | Est. |
|---|---|---:|
| F7.1.1 | Remove the Student/Officer picker from sign-up. `Login.tsx:45` passes the picked `role` into `createUser`, so anyone can create an officer account offline. Sign-up should always create a student. | 1 |
| F7.1.2 | Stop storing plain-text passwords. `AppUser.password` (`appDatabase.ts:9`) and both seed accounts (`appDatabase.ts:63,73`) store the password as typed. Hash with PBKDF2 via Web Crypto, and upgrade old accounts on their next sign-in. | 2 |
| F7.1.3 | Reject forged sessions. `loadSession()` (`authService.ts`) accepts any well-formed JSON in `flyerrr_auth`, so editing localStorage to `role: "org_officer"` grants officer screens. Check the saved session against a real account. | 1 |
| F7.1.4 | Remove `login(role, name)` from `AuthContext.tsx:54`, which can sign in as any role without credentials. | 1 |
| F7.1.5 | Update `src/repositories/repositories.test.ts` ("rejects a mismatched role"), which assumes the role comes from the picker. | 1 |

Note: an open pull request (PR 58) already contains F7.1.1–F7.1.4. If so, this candidate becomes "review, rebase and merge PR 58" (about 2 pts) instead of new work.

**F7.2 One switch for offline vs. server mode.** Maps to backlog F19-02 (enforce authorization on every server operation). Total 3 pts.

| Task | What and where | Est. |
|---|---|---:|
| F7.2.1 | Main has two switches: `VITE_DATA_BACKEND` (`src/services/httpApi.ts:1`, used by sign-in) and `VITE_REPOSITORY` (`src/repositories/config.ts:5`, used by the repository layer). Setting only one gives a half-online app, where you sign in offline but read data from the API, or the reverse. Replace both with one flag. | 2 |
| F7.2.2 | Document the flag in the README and `docs/bookmarks-backend.md`, and add a test that both layers read the same value. | 1 |

**F7.3 Server authentication hardening.** Maps to backlog F07-02 and F07-04. Total 7 pts.

| Task | What and where | Est. |
|---|---|---:|
| F7.3.1 | Test the login rate limiter. `server/app.ts:33–49` allows 30 attempts per IP or email every 15 minutes, but `server/api.test.ts` has no test that a request is ever refused (no 429 assertion). | 1 |
| F7.3.2 | Revoke sessions when an account's role changes. `server/createOfficer.ts` can promote a user to officer, but their existing 7-day sessions (`SESSION_SECONDS`, `app.ts:9`) are not touched. Delete that user's sessions on any role change. | 2 |
| F7.3.3 | Add "sign out of all devices" (`DELETE FROM api_sessions WHERE user_id = $1`), plus a test. | 2 |
| F7.3.4 | Write abuse-case tests: wrong password, unknown email (same generic error and similar timing; `app.ts:98` already uses a dummy hash), expired session, cross-origin write (the origin check at `app.ts:24`), and a student calling the officer-only publish endpoint (`app.ts:131`). | 2 |

**F7.4 Plan the second factor (design only this sprint).** Maps to backlog F07-01 and F07-03. Total 3 pts.

| Task | What and where | Est. |
|---|---|---:|
| F7.4.1 | Write a short design record for the second factor: which kind (TOTP authenticator app vs. emailed code), enrollment, recovery codes, and what happens if a phone is lost. `src/components/ui/input-otp.tsx` already exists for the code-entry UI. | 2 |
| F7.4.2 | Decide whether officers must use the second factor and students may opt in, and record the decision in the backlog. | 1 |

Implementing the second factor (F07-03, 5 pts) and password reset are deliberately left for the following sprint. Both need an email provider or an authenticator flow that this repository doesn't have yet.

**Sprint size:** 19 pts if PR 58 still has to be written from scratch, or about 15 pts if PR 58 only needs to be reviewed and merged.

### 3. Risks and dependencies

| Risk or dependency | Impact | Mitigation |
|---|---|---|
| Offline mode has no server, so it can never be a true security boundary. Anyone can edit the whole local database in DevTools. | F7.1 reduces the risk but can't remove it. | Treat offline mode as a demo only, say so in the README, and use HTTP mode for the real demo. |
| The two mode switches (F7.2) | Confusing bugs during demos, and tests passing in one mode only | Do F7.2.1 early in the sprint. |
| Open PRs touch the same files: PR 55 renames storage keys, PR 58 changes auth, and Neayla's tests reference the old key names. | Merge conflicts and broken tests | Agree on a merge order before the sprint: PR 55, then PR 58, then F7.2. |
| The rate limiter keeps attempts in memory (`app.ts:31–32`). | It resets on restart and isn't shared if the API runs on more than one server. | Acceptable for the course demo. Note it as a known limit, or move it to a database table later. |
| Second-factor delivery needs an outside service (email or SMS) or an authenticator app. | Could block F07-03. | This sprint is design-only (F7.4), so the decision doesn't block anything. |
| The browser tests need PostgreSQL, which they only get in CI. | Test failures show up late. | Run the server tests in CI on every PR (already configured). Locally, use a Docker PostgreSQL when possible. |

### 4. Proposed first improvement (not implemented)

**F7.3.1: a test proving the login rate limiter works.** It's the smallest task, it changes no app behavior, and it turns a security claim into checked evidence.

- **Change:** add one test in `server/api.test.ts`. It sends 30 failed logins for the same email, then a 31st.
- **Expected:** the first 30 return `401 Invalid email or password.`, and the 31st returns `429` with a `Retry-After: 900` header. A correct password for that email is also refused while the block lasts.
- **How it's verified:** `npm run test:api` passes in CI against PostgreSQL. As a negative check, temporarily raising the limit to 1,000 should make the new test fail, which proves it actually tests the limiter.

### 5. Summary

The biggest login risks today are in the offline mode: officers can sign up for themselves, passwords are stored in plain text, and sessions can be forged in localStorage. The second risk is having two separate switches between offline and server mode. The server side is already in good shape (argon2, HttpOnly cookie sessions, server-side roles, an origin check), but some of that is unproven by tests, and roles aren't re-checked when they change. This sprint closes the offline gaps (F7.1), unifies the mode switch (F7.2), adds the missing server tests and session revocation (F7.3), and designs, without building, the second factor (F7.4). It totals 15–19 points, depending on whether PR 58 can simply be merged.

I'll wait for your feedback before going further: what to keep, cut, reorder or reassign.
