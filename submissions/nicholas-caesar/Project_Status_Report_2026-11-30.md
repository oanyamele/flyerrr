# Flyerrr: Project Status Report

**Date:** 2026-11-30 · **Repository:** `oanyamele/flyerrr` · **Prepared by:** Nicholas Caesar (`nadcaesar`)
**Sources:** GitHub issues and pull requests, the CI results, and a health check of the staging site, all taken on 2026-11-30.

## Summary
The backend is merged and running on staging: server sign-in, events, organizations, check-in, and the staging deployment itself. **21 of 30 board issues are closed.** Every one of the 9 open issues has at least one open PR that passes CI. The main bottleneck is review. None of Nick's 13 open PRs has a review yet, and the demo needs PRs 81 and 82 to merge first.

## 1. Issue board (30 issues, 21 closed, 9 open)

| Owner | Closed | Open |
|---|--:|--:|
| Brian Too (`Brian-Two`) | 9 | 0 |
| Ogechi Anyamele (`oanyamele`) | 6 | 1 (issue 30, shared) |
| Neayla Jones (`neaylasimone`) | 6 | 1 (issue 15) |
| Nicholas Caesar (`nadcaesar`) | 0 | 8 |

### Open issues and the PRs that cover them

| Issue | Sprint | Covered by | Status |
|---|---|---|---|
| 8: F4.3 `.nvmrc`, engines field, README | 0 | PR 57 | CI passing; not reviewed |
| 12: F5.2 Remove dead code | 0 | PR 54 | CI passing; not reviewed |
| 15: F1.4 Repository interface (Neayla) | 1 | PR 41 (merged) | Issue still open. Needs to be closed, or the remaining work stated |
| 16: F1.5 Server-side auth | 1 | PR 39 (plan), PR 58 (fixes) | CI passing; not reviewed |
| 20: F2.3 Live data for Reports, History, Rewards, Resume | 2 | PR 60 (Resume Builder), PR 82 (server attendance and points) | CI passing; not reviewed |
| 24: F3.4 E2E core loop | 3 | PR 61 | CI passing; needs updating for server check-in |
| 28: F5.4 Storage keys and versioning | 3 | PR 55 | CI passing |
| 30: F6.1 Loading, empty and error states | 3 | PR 46 | CI passing; will conflict once PR 82 merges |
| 32: F6.3 QR instead of simulated NFC | 3 | PR 59, PR 81 | CI passing |

Note: Nick's issues show 0 closed because none of his PRs have merged yet, not because the work is missing. Six of them (issues 8, 12, 16, 28, 30 and 32) were closed on 2026-11-19 without any commit, and were reopened on 2026-11-25.

## 2. Open pull requests (20)

**Nick (13):**
- PRs 39, 46, 54, 55, 57, 58, 59, 60, 61, 81 and 82 pass CI and merge cleanly with `main`. None has a review.
- PR 62 (Lab 2, EventDetail hooks) conflicts with `main`. Its fix was largely taken over by issue 7, which is already merged. **Proposed: close it as superseded.**

**Brian (7):** PRs 34, 35, 36, 37, 38, 42 and 45. These are mostly early course-deliverable and design PRs. PR 34 has conflicts, and the work in several of the others has since landed through other PRs. **Proposed: Brian reviews them and closes any that are superseded.**

**Ogechi (1):** PR 44, the CategoryFilter type-safety refactor.

## 3. Merged on `main` (`bd36466`, 2026-11-25; 31 PRs merged in total)
- **Brian:** strict TypeScript, form validation with react-hook-form and zod, and per-user saved events backed by PostgreSQL.
- **Neayla:** check-ins saved as attendance records, data-layer tests at 60% coverage or more, and lovable-tagger removed.
- **Ogechi:**
  - CI and a status badge, dependency-vulnerability fixes, and a working Playwright config;
  - a versioned migration runner, event edit and delete with invited editors, and organizations;
  - an OpenAPI contract with a test that keeps it in sync, and staging on Render with Supabase;
  - bison.howard.edu emails accepted;
  - server-issued, HMAC-signed, single-use check-in codes;
  - saved organization verification decisions, and route code splitting.

**Staging:** https://flyerrr-staging.onrender.com is up and `/api/health` returns `{"ok":true}`. It runs `main` as of 2026-11-25. The first request took about 23 seconds while the free-tier server woke up, so **open it a minute before filming the demo.**

## 4. User stories: what can be demoed

| Story | On staging today | After PRs 81 and 82 merge |
|---|---|---|
| US-01, US-02, US-06 | Works | Works |
| US-04 Check-in | Works through the Tap In tab only | Also works from the event page's QR (PR 81) |
| US-05 | Partial: bookmarks only | Same |
| US-07 Attendance | Partial: one event's attendee list | An officer report across every event the officer manages (PR 82) |
| US-08 Verification | Works (needs 2 officer accounts) | Works |
| US-09 Export | CSV contains only this browser's data | CSV contains server data (PR 82) |
| Points, History, Rewards, Profile | 0 points in server mode; Profile shows placeholder numbers | Real points and totals (PR 82) |
| US-03 NFC | Not built: the team chose QR instead (PR 59) | Present this as a scope decision |

## 5. Work completed on 2026-11-30
- **PR 81: F6.3, the event-page QR uses server check-in codes** (`nc/f6.3-event-qr-server`).
  - In server mode, the event page's QR used to be made in the browser, and the server refused it. It now asks the server for the code, and shows the server's reason if it refuses.
  - Adds 2 tests, which failed on the old code. CI passing.
- **PR 82: F2.3, server attendance and points** (`nc/f2.3-server-attendance`).
  - Adds `GET /api/me/attendance` and `GET /api/attendance`. Points are the event's `checkInPoints`, otherwise 10, matching offline mode.
  - History, Rewards, Profile and Attendance Reports, including the CSV, read from the server in server mode. Profile's placeholder stats are replaced with real ones.
  - The OpenAPI contract is updated. Server tests are extended, and 5 screen tests are added, which failed on the old code. CI passing, including the server tests against Postgres.

## 6. Risks
1. **Merge timing.** PRs 81 and 82 need a reviewer, a merge and a staging redeploy before the demo. Fallback: demo check-in through the Tap In tab and leave out points.
2. **Officer accounts on staging** must be created with `api:officer`, which needs Ogechi or someone else with staging access. US-08 needs two officers.
3. **Planned conflict fixes.** PR 46 needs conflict resolution after PR 82 merges. After PR 55 merges, the tests that still use the old database key (`flyer_db_v1`) need updating.
4. **Review backlog.** 13 PRs are waiting on reviewers and branch protection requires an approval, so a review is needed for every merge.

## 7. Next steps
| # | Action | Owner |
|--:|---|---|
| 1 | Review and merge PRs 82 and 81, then redeploy staging | Reviewer (team) |
| 2 | Review and merge in this order: 57 → 54 → 39 → 61 → 59 → 46 → 60 → 55 → 58 | Team; Nick fixes conflicts |
| 3 | Fix PR 46's conflicts after PR 82; update PR 61's E2E test for server check-in (issue 24) | Nick |
| 4 | Close issue 15 or list what's left in it | Neayla |
| 5 | Close superseded PRs (Brian's older PRs; PR 62) | Brian, Nick |
| 6 | Untick issue 16 on PR 39 and issue 12 on PR 54 in each PR's Development sidebar | Nick |
| 7 | Create officer accounts on staging for the demo | Ogechi |

---

# Part B: Traceability and technical review

## 8. Requirements traceability: Nick's issues

**Source:** `docs/RTM.md` on branch `codex/lab5-sprint-evidence` (PR 45). It is a Lab 5 snapshot from 2026-11-01, and the team's RTM workbook is the primary copy. Each issue maps to an `L5-REQ` requirement, the user stories (US-xx) and the RTM's product features (Fxx). Note that the RTM's product feature numbers (F6, F15, ...) and the board's workstream numbers (F1.5, F2.3, ...) are separate numbering schemes.

Every acceptance-criterion (AC) status below was checked on 2026-11-30 against the PR branches themselves, not taken from PR titles.
- **Met:** shown by the code or a test on that branch.
- **Partial:** met in one mode or for part of the scope.
- **Not met:** missing, or deliberately deferred.
- **Not verified:** could not be confirmed from the repository.

### 8.1 Issue 32: F6.3, replace the simulated NFC. L5-REQ-032 → US-03, US-04 (features F6, F9)
- **What:** PR 59 removes the "Simulate NFC Tap" button and the iPhone-reader wording, so QR is the only check-in path, documented in `docs/check-in.md`. PR 81 makes the event page's QR use server-issued codes in server mode.
- **How:**
  - The 2026-09-29 plan said to make this decision early. Real Web NFC runs only in Chrome on Android, so it couldn't support an iPhone demo, and the team chose QR-only.
  - PR 81 came from tracing why a QR shown on the event page failed on staging. It was made in the browser, and the server only accepts codes it signed itself.
- **AC status:**

  | AC | Status |
  |---|---|
  | AC-01 Decision made | Met: QR-only |
  | AC-02 QR is documented as the primary path; iPhone copy fixed | Met (PR 59) |
  | AC-03 NFC feature detection | Does not apply (NFC not built) |
  | AC-04 No UI claims a missing capability | Met: no NFC references remain in `src/` on the PR 59 branch |

### 8.2 Issue 20: F2.3, live data for Reports, History, Rewards and Resume. L5-REQ-020 → US-07, US-09 (F15, F20, F21)
- **What:**
  - PR 82 adds `GET /api/me/attendance` and `GET /api/attendance`. In server mode, History, Rewards, Profile, Attendance Reports and the CSV read from them.
  - PR 60 makes the Resume Builder save edits and build its campus-involvement list from real check-ins.
- **How:**
  - Waited on issue 19 (attendance saved, by Neayla) and issue 18 (server check-in codes, by Ogechi).
  - Then traced each screen to its data source. That showed the screens read the browser's store, and that the existing HTTP adapter in `src/repositories` calls `/attendance`, `/rsvps` and `/reminders`, which the server doesn't serve, so it quietly fell back to browser data.
  - Fixed this at the data layer (`src/data/repository.ts`), so every screen using it picks up server data.
  - The tests were written to fail against the old code first.
- **AC status:**

  | AC | Status |
  |---|---|
  | AC-01 All four screens read the API | Met in server mode: History, Rewards and Reports (PR 82); Resume (PR 60, using PR 82's data) |
  | AC-02 Points from real records | Met (PR 82): event's `checkInPoints`, else 10, matching offline mode |
  | AC-03 Badges from real attendance | Met through the code path: Rewards' badges use the same server stats. Badge results are not tested separately |
  | AC-04 Resume involvement from real attendance | Met (PR 60) |
  | AC-05 Resume edits persist across reload | Partial: saved in browser storage (PR 60), not on the server |
  | AC-06 CSV reflects live data | Met in server mode (PR 82) |
  | AC-07 Empty states for a new user | Met: empty states on History, Rewards and Reports, and the Reports one is tested |

### 8.3 Issue 16: F1.5, server-side authentication. L5-REQ-016 → US-03 to US-09 (F19)
- **What:**
  - PR 39: the plan, ADR 0002 and coordination notes.
  - Brian's PR 56 (merged): server sign-in with argon2 and HttpOnly cookies.
  - PR 58: closes the gaps in offline mode — hashed passwords, plaintext records migrated, officer self-signup blocked, and forged or edited sessions rejected.
- **How:** planned on 2026-09-29, before any server existed. Implemented once the team's API landed. The offline-mode gaps were found by reviewing the remaining client-side auth paths.
- **AC status:**

  | AC | Status |
  |---|---|
  | AC-01 Hashed server-side | Met: argon2 in `server/app.ts` |
  | AC-02 No credential in client storage | Partial: none in server mode. Offline mode keeps only a hash, never plaintext (test: "never writes a plaintext password to localStorage") |
  | AC-03 HttpOnly session cookie | Met |
  | AC-04 Role enforced server-side | Met: new accounts are always students, and officer actions are checked on the server |
  | AC-05 Editing localStorage can't grant officer | Met in tests: "rejects a student session whose role was edited to officer", "rejects a forged officer session" |
  | AC-06 Seed accounts migrated | Met: "migrates pre-F1.5 plaintext records" |

### 8.4 Issue 24: F3.4, end-to-end core-loop test. L5-REQ-024 → US-03, US-04, US-07 (F8, F9, F15, F21)
- **What:** PR 61 adds `e2e/core-loop/core-loop.spec.ts` and runs it in CI. An officer publishes an event in one browser window, and a new student in a second window signs up, signs in again and sees it.
- **How:**
  - Written after issue 10 fixed the Playwright setup.
  - The steps that depended on unfinished work were committed as `test.fixme` (skipped), each naming the issue that blocks it, so they were visible rather than faked.
- **AC status:**

  | AC | Status |
  |---|---|
  | AC-01 Student signs up, signs in, browses the feed | Met |
  | AC-02 RSVP appears in reminders | Not met (`fixme`): RSVPs and reminders are still stored only in the browser |
  | AC-03 Officer's event appears in the student feed | Met |
  | AC-04 Two-device check-in | Not met yet (`fixme`). Now unblocked: server check-in has merged |
  | AC-05 Points and history update | Not met yet (`fixme`). Unblocked by PR 82 |
  | AC-06 Runs in CI | Met |

  **Next:** turn the AC-04 and AC-05 `fixme` steps into real tests.

### 8.5 Issue 28: F5.4, storage keys and versioning. L5-REQ-028 (cross-cutting)
- **What:** PR 55 puts every browser storage key in one typed module, `src/lib/storage.ts` (`STORAGE_KEYS`), under the `flyerrr_*_v1` naming. `migrateLegacyKeys()` copies data from the old key names.
- **How:** the central storage module began as Nick's Lab 3 refactor. Following the plan's advice, it was moved earlier than its Sprint 3 slot, then finished as its own PR.
- **AC status:** AC-01 one prefix and convention, **met**. AC-02 versioned keys, **met**. AC-03 migration of old keys, **met**. AC-04 keys in one module, **met**.

### 8.6 Issue 30: F6.1, loading, empty and error states. L5-REQ-030 (cross-cutting)
- **What:** PR 46 adds these states to Attendance Reports, Explore, Index, Organization Verification Queue, Profile and Tap In. Earlier screens already had them on `main` (commit `fdac97b`).
- **How:**
  - This was the Lab 6 extension. Lovable generated the first version of the change.
  - Nick reviewed it and fixed the gaps he found (commit `2263d38`).
  - The page was later rebuilt on Neayla's repository layer to fit the team's architecture.
- **AC status:** AC-01 to AC-03 are **met on the screens that were changed**. No audit has confirmed that *every* screen is covered, so the "every screen" part is **not verified**. AC-04, a walkthrough as a new account, is **not verified**: it is a manual check, and no record of it exists.

### 8.7 Issue 12: F5.2, remove dead code. L5-REQ-012 (cross-cutting)
- **What:** PR 54 deletes 40 files (3,656 lines): the unreferenced components and the unused shadcn/ui components.
- **How:** done before teammates' large refactors, so they wouldn't have to resolve conflicts in files that were about to be deleted.
- **AC status:**

  | AC | Status |
  |---|---|
  | AC-01 Components deleted | Met |
  | AC-02 UI components deleted | Met |
  | AC-03 Radix packages removed | Not met, deliberately: removing them means regenerating `bun.lock`, so it was left for a follow-up. That is why the PR says "Refs" rather than "Closes" |
  | AC-04 Build passes and size recorded | Met: CSS 67.73 kB → 36.13 kB, JS unchanged at 693.16 kB, recorded in the PR |

### 8.8 Issue 8: F4.3, `.nvmrc`, engines field, README. L5-REQ-008 (cross-cutting)
- **What:** PR 57 adds `.nvmrc` (containing `20`) and `"engines": { "node": ">=20" }`, and rewrites the README. Its sections are: Prerequisites, Quick start, Shared backend mode, Scripts, Project layout, Data-layer code reading, More documentation, and Team.
- **How:** done late on purpose, so the README would describe the stack as it actually ended up.
- **AC status:** AC-01 to AC-03 **met**. AC-04, a teammate setting up from the README alone, is **not verified** until someone does it.

## 9. Architecture
```
Browser (React 18 + Vite, TanStack Query)
  │  fetch, credentials: include (HttpOnly session cookie)
  ▼
Express 5 API (server/app.ts) ── docs/openapi.json is the contract; a test keeps it in sync
  │  pg (parameterised SQL), versioned migrations (server/migrations/001–006)
  ▼
PostgreSQL (Supabase on staging; Render hosts the API)
```
- **Two modes**, chosen at build time with `VITE_DATA_BACKEND`. `http` is the shared backend used on staging. Anything else runs offline, storing data in the browser (localStorage) for demos without a server.
- **Data layers.**
  - `src/data/repository.ts`: async, and switches between server and browser.
  - `src/repositories/`: an interface with a browser adapter and an HTTP adapter. The HTTP adapter expects endpoints the server doesn't yet serve.
  - These two layers overlap, and that is known technical debt (§12).
- **Check-in flow:**
  1. The student's device asks for a code: `POST /events/:id/check-in-tokens`.
  2. The server signs a single-use code with HMAC. It expires 2 minutes after issue, and only a digest of it is stored.
  3. The student shows the code as a QR.
  4. The officer's device submits it: `POST /events/:id/check-ins`.
  5. The server checks the signature, the event, the expiry (by the database's clock) and single use, then writes `api_attendance`.
  6. History, Rewards, Profile and Reports read that attendance back (PR 82).

## 10. Key decisions and trade-offs
| Decision | Why | Trade-off accepted |
|---|---|---|
| QR instead of NFC (issue 32) | Web NFC works only in Chrome on Android, and the demo devices include iPhones | No tap-to-check-in. There's no camera scanning yet either: the code is copied and pasted |
| Server-signed, single-use, 2-minute codes (issue 18) | A code can't be forged, replayed, or shared as a screenshot; the officer's device checks it | The student's device must be online to get a code |
| Points worked out when read, not stored (PR 82) | One rule in one place, the same in both modes; changing it later needs no data fix | A little more SQL work on each read |
| argon2 hashing and HttpOnly cookies (PR 56) | Industry-standard password hashing; page scripts can't read the session | Needs the same domain or CORS set up correctly |
| Offline mode kept (PR 58 hardens it) | Demos without a server; protects against staging outages | Two code paths to maintain and test |
| Fix at the data layer, not per page (PR 82) | Every screen using the shared functions is fixed at once, including the Resume Builder in PR 60 | The overlap between the two data layers is still unresolved |

## 11. Quality evidence
- **CI on every PR** (`.github/workflows/ci.yml`):
  - install, typecheck, lint, front-end tests (Vitest, with a ≥60% line-coverage gate on `src/data`);
  - database migrations against Postgres 16, API integration tests, and browser tests (Playwright);
  - the build and a bundle-size report;
  - a separate dependency-audit job.
- **Test counts on `main`:** 74 front-end tests (79 with PR 82). Server suites: API integration 8, check-in 6, client 4, migrations 5, OpenAPI contract 3, pool config 3.
- **Tests checked against the old code (PRs 81 and 82):** the new tests were run against the code before the fix and failed there, then passed with the fix. So they detect the bug, rather than passing no matter what.
- **Branch protection** on `main` requires a passing CI run and one approving review.
- **API contract:** `server/openapi.test.ts` fails if any route in `server/app.ts` is missing from `docs/openapi.json`, or documented there without being served.

## 12. Known limitations and technical debt
1. RSVPs and reminders are stored only in the browser, even in server mode. That's why the E2E RSVP step is `fixme` and why US-05 is partial.
2. There is no camera-based QR scanning; the officer pastes the code.
3. Two data layers overlap: `src/data` and `src/repositories`. The HTTP adapter in `src/repositories` calls endpoints that don't exist.
4. Resume Builder data is saved in the browser, not on the server.
5. The Radix packages are still in `package.json` (issue 12, AC-03).
6. Staging runs on free tiers: the first request after the server has been idle takes about 20–25 seconds.
7. 13 PRs are waiting for review, and every merge needs an approval.

## 13. How AI tools were used and checked
| Tool | Used for | How the output was checked |
|---|---|---|
| Claude Code | Sprint plan (2026-09-29); implementation and conflict resolution for PRs 54–61 and 81–82; this report | Each change reviewed and approved before commit; tests made to fail first; CI; claims here checked against the branches |
| Lovable | First draft of F6.1's states (PR 46, Lab 6) | Reviewed by hand; gaps fixed in commit `2263d38` |
| Cursor | Lab 3 refactor work | Lab 3 report |
| GitHub Copilot Chat | Searching every branch for existing planning documents (Lab 4 appendix) | Results checked against the repository |
| Google Gemini | Summarizing course instructions from Canvas | Compared with the Canvas pages |

## 14. Nick's contribution timeline
| Date | Work | Evidence |
|---|---|---|
| 2026-09-29 | F1.5 auth plan, ADR 0002, backlog sequencing | PR 39 (`bd54447`) |
| 2026-11-03 | Central storage module; dead-code removal | `4cba242`, PR 54 |
| 2026-11-05 | F6.1 states (Lab 6) | PR 46 |
| 2026-11-16 | Versioned storage keys and migration | PR 55 |
| 2026-11-19 | README and Node version; auth gaps; QR-only; Resume Builder; E2E core loop | PRs 57, 58, 59, 60, 61 |
| 2026-11-25 to 26 | Merged `main` into PRs 59, 57, 55, 46 and 58 and resolved conflicts with the new server check-in, without force-pushing | merge commits `580dbb2`, `1ae0459`, `36db294`, `531eea4`, `26ad3f3`, `7e8b4b9` |
| 2026-11-30 | Event-page QR on server codes; server attendance and points | PRs 81, 82 |
