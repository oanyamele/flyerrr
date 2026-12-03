SPRINT REPORT: Nick Caesar (nadcaesar)
Date: November 12, 2026
Project: Flyerrr (github.com/oanyamele/flyerrr)
Board: https://github.com/users/oanyamele/projects/1

Scope: the 7 issues assigned to me on the project board, plus one teammate issue I worked on. Sources: git commits, branches, pull requests and the board, checked on Nov 12. "Local only" means the work is committed on my computer but not pushed to GitHub yet, so teammates can't see it.

------------------------------------------------------------
CURRENT BACKLOG ITEMS
------------------------------------------------------------

F5.2: Remove dead code (issue #12, Sprint 0, P2, 1 pt). Board: Backlog
  F5.2.1 Delete unreferenced components: DONE, local only
    Commit 0d64d9b (Nov 3) on branch nc/remove-dead-code deletes 43 files (about 3,800 lines): EventDetailModal, FilterBar, NavLink, use-mobile and 39 unused shadcn/ui files, found by tracing imports from src/main.tsx and the tests.
  F5.2.2 Verify nothing broke: DONE, local only
    Lint problems went from 16 to 11, tests stayed at 7/7, all 15 pages render the same as student and officer, and the CSS bundle shrank from 67.84 kB to 35.88 kB (JS unchanged).
  F5.2.3 Remove unused @radix-ui packages: NOT STARTED
    Held back on purpose, because changing the lockfile would collide with Brian's open PR #35 (package manager).
  F5.2.4 Update branch to current main and open PR: IN PROGRESS (Nov 12)
    Updated to current main (75a818c), local only. skeleton.tsx is kept because main's shared loading states now use it, so 42 files are deleted instead of 43. Re-verified: lint went from 15 problems to 10, tests 7/7, JS unchanged, CSS 68.14 kB to 36.33 kB. The PR is not opened yet.

F5.4: Unify localStorage key naming and add schema versioning (issue #28, Sprint 3, P2, 2 pts). Board: In Progress
  F5.4.1 Centralize keys in one constants module: DONE, local only
    Commit 8b2bf53 (Nov 3) on branch nc/storage-module adds src/lib/storage.ts, with one list of all 7 keys and typed, error-safe read and write helpers. FollowContext, ThemeContext, checkInStore and authService now use it. A lint rule blocks new direct localStorage calls. There are 68 lines of new tests and a verification log.
  F5.4.2 One prefix and naming convention for all keys: NOT STARTED
  F5.4.3 Schema version on every key: NOT STARTED
  F5.4.4 Migrate data saved under the old key names: NOT STARTED
    The key names were left unchanged deliberately, because renaming them without a migration would log users out or lose saved data.

F1.5: Move authentication server-side with hashed passwords (issue #16, Sprint 1, P0, 5 pts). Board: In Progress
  F1.5.1 Plan and decision record: DONE, waiting for review
    PR #39 (Sept 29) adds the server-auth plan, ADR 0002 (authentication), coordination notes and backlog sequencing (864 lines, docs only). It has 0 reviews.
  F1.5.2 Choose backend approach: BLOCKED
    Brian's ADR (PR #37) proposes Supabase Auth, which conflicts with my ADR 0002. I have drafted review comments supporting Supabase, but haven't posted them. If Supabase is accepted, I'll rewrite ADR 0002 and update #16 to match.
  F1.5.3 to F1.5.6 Hashing, sessions, server-side role checks, seed account reset: NOT STARTED
    Blocked by #14 (backend, assigned to Ogechi, in Backlog) and the decision in F1.5.2.

------------------------------------------------------------
RECENT BACKLOG ITEMS COMPLETED
------------------------------------------------------------

None of my 7 assigned issues is fully complete yet. Completed pieces this cycle:
- F5.2.1 and F5.2.2 (dead code removed and verified), Nov 3, local only
- F5.4.1 (storage module), Nov 3, local only
- F1.5.1 (auth planning docs), PR #39

Teammate issue I worked on: F6.1, add empty, loading and error states (issue #30, assigned to Ogechi, done on her behalf for Lab 6)
- Brought in Lovable's F6.1 changes (commit 846543f) and fixed the gaps I found reviewing them (commit 2263d38). Those fixes stopped seeding 5 fake attendance records, fixed the Attendance Reporting states, added a Clubs You Follow list and search states on Explore, and added empty states to Home, Verification Queue and Tap In. I also added 24 tests.
- PR #46: CI passes and all 36 tests pass. Open, waiting for a teammate's review.

Reviews:
- PR #36 (relational schema) and PR #37 (backend stack): I checked both against the code and Supabase's docs and drafted review comments. Not yet posted.

------------------------------------------------------------
NEXT BACKLOG ITEMS
------------------------------------------------------------

1. F5.2.4: rebase nc/remove-dead-code onto main and open the PR for #12 (this week).
2. F4.3: add .nvmrc, the engines field and a real README (issue #8, Sprint 0, P1, 1 pt). Waiting on the team to confirm npm or Bun.
   F4.3.1 .nvmrc and engines field; F4.3.2 README covering setup, scripts and architecture; F4.3.3 a teammate follows the README from a clean clone.
3. F5.4.2 to F5.4.4: finish key naming, versions and migration on nc/storage-module, then open the PR for #28.
4. F6.3: replace the simulated NFC button (issue #32, Sprint 3, P2, 2 pts). Waiting on the team to decide whether to remove it or build real NFC.
   F6.3.1 team decision; F6.3.2 remove the simulation or add real NFC with a QR fallback; F6.3.3 fix the "Hold your iPhone" wording.
5. F2.3: rewire Reports, History, Rewards and Resume Builder to live data (issue #20, Sprint 2, P0, 5 pts). Depends on #19 (attendance saving, Neayla).
   F2.3.1 Reports and History read saved attendance; F2.3.2 points and badges computed from records; F2.3.3 Resume Builder edits persist; F2.3.4 CSV export and new-user empty states.
6. F1.5.2 onward: start Supabase Auth if the team approves PR #37 and a project is created.
7. F3.4: end-to-end test from login to check-in to points (issue #24, Sprint 3, P1, 5 pts). Depends on #16, #18, #19, #20 and #10 (Playwright). I'll start with the parts that work today.

Blockers and asks:
- Supabase decision (PR #37), which blocks #16 and #24.
- npm or Bun: #9 is marked Done, but main still has bun.lock, bun.lockb and package-lock.json. This blocks #8 and F5.2.3.
- NFC decision, which blocks #32.
- #19 timeline, which blocks part of #20.
- Reviews needed on PR #46 and PR #39.

Board corrections needed:
- #12 shows Backlog, but its work is mostly done. It should move to In Progress.
- #16 and #28 show In Progress. That's correct, but only the planning (#16) and the first step (#28) are done.
