# Lab 6: F6.1 loading, empty and error states (Lovable extension)

Refs #30. Opened by Nick Caesar on Ogechi Anyamele's behalf (#30 is assigned to Ogechi).

## Summary

**Feature selected:** F6.1, "Add empty, loading, and error states across all screens" (issue #30).

**Why it suits Lovable:** it is mostly repeated UI work across many screens, which Lovable generates quickly from a shared set of components. It also adds real value: screens assumed seed data always exists, so a new user saw invented attendance, points and events.

**Who did what:**

| Part | Done by | Where |
|---|---|---|
| Run 1: shared components, data layer, 5 screens | **Lovable** in the team's `flyerr` project | Already on `main`: `75a818c` |
| Run 2: Home, Attendance Reporting, Profile, Explore | **Lovable** in `Remix of flyerr` | Commit 1 of this PR: `846543f` |
| Review of Lovable's output, fixes, tests, this report | **Claude Code** (AI-native IDE), with Nick's decisions | Commit 2 of this PR: `2263d38` |
| Decisions, and passing Lovable's output to Claude Code | **Nick Caesar** | This PR |
| Human review | **Team** | See Team review below |

**Lovable credits:** run 1 stopped partway when credits ran out. Nick then remixed the project and ran the rest from his own workspace. The remix is not connected to this repository, so its code was copied in. Nick gave Claude Code Lovable's output, and Claude Code checked it against the project's history and code through the Lovable connector.

## Lovable prompts

**Run 1 (16:04 UTC, 2026-11-05):** an uploaded file, `Lab_6_Feature_Extension_-_F6.1_Flyerrr_Empty_pasted.md`. Lovable's history shows only the file name, so its text is not reproduced here.

**Run 2 (21:43 UTC):** provided by Ogechi and sent by Nick. The Lab 6 assignment text was pasted after it. Line breaks added here:

> Continue implementing backlog issue F6.1: "Add empty, loading, and error states across all screens" in the Flyerrr project. You previously implemented reusable loading, empty, and error state components and updated some screens. Continue from the existing code. Do not restart, redesign, or overwrite completed work.
>
> Remaining work: Home events feed: add a loading skeleton, a retryable error state and an empty state saying "No events available yet." Ensure retry actually reloads the data. Attendance Reporting for club officers: add loading, empty, and error states. Show a clear message when no attendance records are available. Preserve existing officer permissions and report functionality. Profile statistics: remove hardcoded values such as 23 events and 450 points. Use actual data from the existing data layer. Display zero correctly for a newly created account. Do not invent or mock attendance or point values. Clubs you follow: add loading, empty, and error states. Provide a useful call to action when the user follows no clubs. Explore clubs: add loading, empty, and error states. Ensure the screen handles no available clubs gracefully.
>
> Technical requirements: Reuse the shared state components and existing data-loading architecture. Preserve the current UI style, routing, authentication, role permissions, and functionality. Do not add artificial loading delays. Do not use mock data or fake attendance records. Make retry buttons perform a real retry. Distinguish empty results from data-fetching errors. Do not make unrelated changes. Do not claim that attendance persistence works if the underlying system does not persist attendance records.
>
> Verification: Run the available TypeScript checks, linting, unit tests and the production build. Fix any errors introduced by your changes. Walk through the screens as a newly created account, verifying zero-data states.
>
> Final report: Provide a detailed Before/After summary. Do not mark the task fully complete unless the work and verification support that conclusion.

**Follow-up (22:16 UTC):** Nick pasted Lovable's run 1 output and asked it to implement what was unfinished. Lovable added the "You haven't followed any clubs yet." message (`14039c9`). It then offered to save attendance, Nick answered "Yes", and it added `c296105`, which is **not** in this PR.

## What Lovable changed

### Run 1, already on `main`

These commits went directly to `main` without a PR, so this is their first documented review. To see them: `git diff cf6a1ec 75a818c` (10 files, +478 / -149).

| File | Before | After |
|---|---|---|
| `components/states/DataStates.tsx` | Did not exist | Shared `EmptyState`, `ErrorState` and 3 skeleton components |
| `hooks/useAsyncData.ts` | Did not exist | Hook for loading, success and error, with a real `retry` |
| `data/repository.ts` | Did not exist | Async read layer. Unreadable storage becomes an error rather than "no data" |
| `pages/Saved.tsx` | Filtered `mockEvents` directly | `fetchSavedEvents`, with all three states |
| `pages/AttendanceHistory.tsx` | 5 hardcoded events for every user | The account's own records, with all three states |
| `pages/RewardsPerks.tsx` | Hardcoded 450 points and earned badges | Calculated from records and follows, with all three states |
| `pages/EventReminders.tsx` | Read events directly, no loading or error state | `fetchReminderEvents`, with all three states |
| `components/WeeklyDigest.tsx` | 3 hardcoded events | The account's reminder events, with all three states |
| `package.json`, `bun.lock` | | Added `@lovable.dev/vite-plugin-dev-server-bridge` and `vite-plugin-hmr-gate` |

### Run 2, commit `846543f`

Source: `f23f741` and `14039c9` in `Remix of flyerr`. 5 files, +293 / -115.

| File | Before | After |
|---|---|---|
| `pages/Index.tsx` | Read storage directly, one "No events found" message | Skeleton, retryable error, "No events available yet.", and a Following message with an "Explore organizations" button |
| `pages/AttendanceReports.tsx` | Always showed the hardcoded seed array | Reads the data layer, with loading, error and empty states |
| `pages/Profile.tsx` | Hardcoded 23 events, 450 points, 8 orgs, 5-week streak | Calculated values. "Streak" became "Weeks Active" |
| `pages/Explore.tsx` | Read `mockEvents` and `mockOrgs` directly | Reads the data layer, with loading, error, empty and "No results found" states |
| `test/repository.test.ts` | Did not exist | 5 tests: real retry and zero stats |

## Review of Lovable's output

**Kept:** the shared components, hook, data layer, and all four screens from run 2.

**Problems found by the review:**

| Problem | What happened to it |
|---|---|
| Lovable's report marked "No mock data or fake attendance records" as done, but 5 fake records were still seeded and shown to officers | **Fixed** |
| Lovable's report said officer-only route protection was preserved, but `/attendance-reports` has no role check. A new student reached it by URL in this review | **Report left out.** The gap remains (see Known limitations) |
| No "Clubs you follow" list, only the feed's Following filter | **Fixed** |
| Attendance Reporting showed zero totals and an export button while loading and after an error | **Fixed** |
| The empty report said check-ins "will appear here", though nothing saves them | **Fixed** |
| An empty category said "No events available yet." even when other categories had events | **Fixed** |
| Explore showed a blank page if a search ran during an error | **Fixed** |
| No empty states on Tap In or the Verification Queue | **Fixed** |
| `c296105` lets a student earn real points for any event by pressing "Simulate NFC Tap", and it is outside F6.1 | **Left out** |
| `roadmap.md` marks F6.1 complete | **Left out** |
| Run 1 went to `main` without a PR, and added 2 dev dependencies that `vite.config.ts` and `src` don't use | **Not changed.** Left until we confirm whether Lovable needs them |
| `repository.ts` has its own copy of the `flyer_db_v1` key and calls `localStorage` directly | **Not changed.** It will trip the lint rule in `nc/storage-module` (Lab 3) once both merge |

## What commit 2 changes (`2263d38`)

This commit is Claude Code's, not Lovable's. 8 files, +332 / -99.

| File | Change |
|---|---|
| `data/appDatabase.ts`, `data/attendanceStore.ts` | New databases start with no attendance. The 5 fake records are gone |
| `pages/AttendanceReports.tsx` | Totals show only after a successful load, and export only when records exist. Honest empty text |
| `pages/Explore.tsx` | New Clubs You Follow list with a "Browse events" action. Loading and error states also show during a search |
| `pages/Index.tsx` | Separate message for an empty category |
| `pages/TapIn.tsx` | "No events to check in to" empty state. The QR button hides when there are no events |
| `pages/OrganizationVerificationQueue.tsx` | "No verification requests" empty state, and an optional prop so it can be tested |
| `test/dataStates.test.tsx` | New: 24 tests |

## Decisions made by a person (Nick)

- Bring Lovable's code in through a branch and a PR, instead of pushing to `main`.
- Include only F6.1 work, leaving out the attendance-saving edit.
- Keep Lovable's version as the base and limit the fixes to the gaps above.
- Stop seeding fake attendance. The cost is that the report stays empty in demos until attendance is really saved.
- Hold the merge until a teammate has reviewed this PR.

## Acceptance criteria (issue #30)

| Criterion | Status | Notes |
|---|---|---|
| Every list screen has a designed empty state | **Met** | Some can't appear in normal use because the app restores seed events, and the Verification Queue is a hardcoded list. These are proven by tests |
| Every async screen has a loading skeleton | **Partial** | EventDetail, Tap In and the Verification Queue read data synchronously and don't use it |
| Every async screen has an error state with retry | **Partial** | Same gap as above |
| Verified by walking the app as a freshly created account | **Met, with one exception** | Saved still shows 2 seed events for a new account |

This PR says `Refs #30` rather than `Closes #30` because two criteria are only partly met.

## Verification

Run on Node 25.6.0. CI on this PR runs the same checks on Node 20, so see its result below.

| Check | Before Lovable (`cf6a1ec`) | After run 1 (`75a818c`) | Lovable run 2 only (`846543f`) | This PR (`2263d38`) |
|---|---|---|---|---|
| `tsc -p tsconfig.app.json --noEmit` | not recorded here | 0 errors | 0 errors | 0 errors |
| `eslint .` | 16 problems (5 errors, 11 warnings) | 15 problems (5 errors, 10 warnings) | 15 problems | 15 problems, none in changed files |
| `vitest run`* | 7/7 | 7/7 | 12/12 | **36/36** |
| `vite build` | JS 547.20 kB, CSS 67.84 kB | JS 554.88 kB, CSS 68.14 kB | JS 558.08 kB, CSS 68.13 kB | JS 557.93 kB, CSS 68.13 kB |

\* Run with `NODE_OPTIONS=--no-experimental-webstorage`, because Node 25's built-in `localStorage` conflicts with the test setup (risk R-12).

**Running-app checks, performed by Claude Code in a browser against the dev server and reported to Nick:**

- **New student, through the real sign-up form:**
  - Profile showed 0, 0, 0 and "0 wk".
  - Following showed "You haven't followed any clubs yet." with its button.
  - Following a club added it to Explore's list and made the Profile count 1.
- **New officer, through the real sign-up form:**
  - The database started with 0 attendance records, and the report was empty with no export button.
  - With one temporary record, later removed, the totals, event summary and export button appeared. The export itself was not clicked.
- **Real retry:** storage was deliberately corrupted on Home, Explore, Profile and Attendance Reporting. Each showed its error and recovered on Retry after repair. Explore was also retried while still broken, and stayed on the error.
- **Route sweep, as the officer only:** all 14 routes plus a 404 rendered content, and the only console error was the expected 404 log. The sweep did not compare pages to a baseline.

## Known limitations

- **Attendance is not saved.** A successful check-in only marks its QR token as used, so every account stays at 0 events and 0 points, and the report stays empty. Lovable's `c296105` is a starting point, but its free-points problem must be fixed first.
- **Check-in text is misleading.** Tap In says "Attendance confirmed" and "marked present", but nothing is recorded. Not changed here.
- **The report has no role check.** Only the Profile menu hides Attendance Reporting, so a student can open it by URL. This was already the case.
- **Seed data remains.** The app restores the 10 seed events, `saved` is shared by all accounts, and the Verification Queue is a hardcoded list.
- **Some data isn't per account.** Follows are stored per browser, and a new student's profile still shows "Computer Science - Class of '27."
- **Old browser data.** Browsers that already hold the 5 fake records keep them until their app data is cleared.
- **Clubs have no table of their own.** They come from loaded events, so Explore's "no clubs" case appears as "No events available yet." Lovable's "No organizations to show yet." message can't currently appear.
- **Skeletons were not seen on screen,** because storage reads finish almost instantly. Only the Home skeleton is covered, by a test.
- **Possible conflicts.** PRs #38, #41 and #42 touch some of these screens and already have conflicts with `main`.

## After merging

Merging should bring this work into the team's `flyerr` Lovable project, because GitHub commits already appear in its history. Future Lovable work should happen there, not in the remix, so the two don't drift apart.

## Team review

- [ ] Reviewed the diff
- [ ] Ran the app and walked through it as a new account
- [ ] Viewed the new screens on a phone and in dark mode
- [ ] Confirmed CI passed on this PR

🤖 Generated with [Claude Code](https://claude.com/claude-code)
