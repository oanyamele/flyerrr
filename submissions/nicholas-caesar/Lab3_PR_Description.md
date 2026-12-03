# Lab 3: Centralize browser storage in a typed module

Nicholas Caesar · Flyerrr / campus-pulse · Branch `nc/storage-module` · Refs #28

## 1. Refactor Rationale

**Code smell:** browser-storage logic was duplicated, with no clear API boundary. On `main` there were 12 direct `localStorage` calls across 5 files, key names were defined in 5 places, and each file handled errors its own way. Two of those differences were real risks:

- `FollowContext` called `JSON.parse` with no error handling. One corrupted value blanked the whole app at startup (reproduced, see Verification).
- `ThemeContext` cast the saved value to `Theme` without checking it.

**Principles applied:** DRY, Abstraction, and Separation of Concerns. React contexts and data stores should say what they want saved, not how the browser stores it.

**Old vs. new structure:**

| File | Before | After |
|---|---|---|
| `src/lib/storage.ts` | did not exist | **New, 62 lines:** the one list of 7 keys, plus typed `readJson`, `readString`, `writeJson`, `writeString`, `removeItem` |
| `src/data/checkInStore.ts` | Own `safeRead` / `safeWrite`, 3 key constants | Uses the module (28 lines removed, 11 added) |
| `src/services/authService.ts` | Own parse and validate logic | Uses the module (14 removed, 6 added). `loadSession` is now one expression |
| `src/contexts/FollowContext.tsx` | Unprotected `JSON.parse` | Uses the module, with an `isStringArray` check |
| `src/contexts/ThemeContext.tsx` | Unchecked cast | Uses the module; only `"dark"` selects dark mode |
| `src/data/appDatabase.ts` | Own key constant | Key comes from the module; storage calls intentionally unchanged |
| `eslint.config.js` | No rule | Direct `localStorage` is now a lint error outside the module |
| `src/test/storage.test.ts` | did not exist | **New:** 8 tests |

**Result:** direct `localStorage` calls outside the module went from 12 to 3, and the key list went from 5 places to 1.

**Deliberately out of scope:**

- **Key names are unchanged.** Renaming without a migration would log users out and lose their data. Renaming, schema versioning, and migration are a follow-up PR that will close #28.
- **`appDatabase.ts` keeps its storage calls** and is exempt from the lint rule, because Brian's open `lab/introduce-repository-seam` branch is restructuring that file.

**Behaviour changes (bad data only):** corrupted follows no longer crash the app, an unrecognized theme value now falls back to light, and a blocked storage read returns the fallback instead of throwing. With valid data, behaviour is unchanged.

## 2. AI Usage Summary (VIBE Log)

**Tool:** Claude Code (Anthropic), used instead of Cursor. It wrote the code and ran the checks in this PR.

**My prompts, as I sent them:**

- *Choosing the target:* "Lab 3 it would make sense to keep the storage module cause one of the issues that I have is to adust the storage module."
- *Approach for #28:* "I guess the approach to the issue would be to test after setting up a system that checks if One prefix and one convention across all keys. Then another test to see that All keys carry a schema version and the Keys are centralized in one constants module. Then implement a test for Migration handles data written under the old keys"
- *Scope:* "split to reduce risk"
- *Handing over the implementation:* "wE DONT NEED TO use Cursor so whatever you give me is fine"

**Human decisions (mine):**

- Chose this target because it is groundwork for my assigned issue #28.
- Identified migration as the requirement for renaming keys safely.
- Split #28 into this structural PR and a later rename, version, and migrate PR to reduce regression risk.

**Problems caught while the AI worked (found by the AI during its own checks, recorded for transparency):**

| What could have gone wrong | What was done instead |
|---|---|
| Treating every value as JSON. The theme is saved as plain text, so `JSON.parse("dark")` would throw and silently reset dark mode to light | Separate `readString` / `writeString`, with a test that the value is saved without quotes |
| Having writes swallow errors, as a "safe" helper often does. The QR error message on `nc/vibe-eventdetail` depends on writes throwing | Writes still throw. Confirmed by forcing a save failure and seeing the error message |
| Migrating `appDatabase.ts` fully, which would collide with a teammate's open branch | Moved only its key, and exempted the file in the lint rule |
| A displayed QR token that didn't match the saved one was first assumed to be the known VIBE bug. A guess is not evidence | Ran the same test on an untouched copy of `main`: identical result (0/8 on both), so not a regression. With the VIBE fix applied: 8/8 |

## 3. Verification

The goal was feature parity, so the same steps were run on an untouched copy of `main` and on this branch. Full log: `docs/storage-module/verification-log.txt`.

**Manual tests in the running app:**

- [x] Data saved by the old code loads in the new code: all 7 keys kept, no values changed, still logged in, following, RSVP'd, and in dark mode
- [x] Follow and unfollow save correctly
- [x] RSVP and cancel save correctly
- [x] Theme toggle saves and applies; the value is still plain text
- [x] Sign Out clears only the auth key and returns to `/login`
- [x] Corrupted data: **old code gives a blank page, new code loads normally**
- [x] Tested together with the VIBE fix: no shared files, QR token stable, save-failure message appears

**Automated checks:**

| Check | `main` | This branch |
|---|---|---|
| `vitest run` | 7/7 | **15/15** (8 new tests) |
| `eslint .` | 16 problems (5 errors) | 16 problems (5 errors), none new |
| `tsc --noEmit` | not run | 0 errors |
| `vite build` | not run | Succeeds; only the existing >500 kB chunk warning (risk R-16) |
| Lint rule | none | Fires on both `localStorage` and `window.localStorage` |

**Known limits:**

- Tests ran on Node 25 with `NODE_OPTIONS=--no-experimental-webstorage`, because Node 25's built-in `localStorage` conflicts with the test setup (risk R-12). They have not yet run on Node 20, which is what CI uses.
- The 16 lint problems already exist on `main`; 2 of the errors are fixed by the separate VIBE PR.
