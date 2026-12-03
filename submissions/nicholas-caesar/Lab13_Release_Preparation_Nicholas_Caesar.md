# Lab 13: Final Release Preparation

**Course:** CSCI-492-01 Senior Project II · **Project:** Flyerrr (`oanyamele/flyerrr`)
**Author:** Nicholas Caesar · **Date written:** December 2, 2026 · **Type:** individual

> Lines marked **[CHECK]** are my own judgment calls. Lines marked **[NEEDED]** are facts I still
> have to fill in after the release steps are done.

---

## 1. Deliverables

| Deliverable | Where | Status |
|---|---|---|
| Release candidate (tagged) | Tag `v1.0.0-rc.1` on `main`, with a GitHub release | [NEEDED] Not created yet. Planned after PR 88 and the docs PR merge (Section 4) |
| Final README | `README.md` in the repo | [NEEDED] Corrections listed in Section 5 go in one docs PR |
| User documentation | Section 6 below; also to be added to the repo as `docs/USER_GUIDE.md` | Draft written |
| Live app | https://flyerrr-staging.onrender.com | Up on December 2: page 200, `/api/health` returns `{"ok":true}`, running `main` at `f1e93de` |

---

## 2. Feature freeze: what is in the release

**In (merged on `main`, CI passing):**
- Accounts: sign-up (students only), sign-in, sign-out, server sessions; officers created by an admin script.
- Feed, Explore (search and categories), event details, saved events.
- Officers: publish, edit and delete events; invite co-editors; organizations and members; organization verification queue.
- Check-in: student shows a signed, single-use QR code (120-second expiry); officer enters it on **Check In**.
- Attendance History, Rewards & Perks (points), Resume Builder (real attendance), Attendance Reporting with CSV export.
- Loading, empty and error states on every screen.
- Offline demo mode (browser only) for demos and tests.

**Going in before the tag:** PR 88 (Lab 12: photos as cached links).

**Frozen out of this release:** GPS geofencing, device verification, recommendations, live polls,
payments, camera QR scanning, and the planned features listed in Lab 10, Section 5. Nothing new is
added after the tag except bug fixes.

---

## 3. Critical bugs and release blockers

| Item | Severity | Decision for the release |
|---|---|---|
| Open bugs on GitHub | — | **0 open issues** in the repository (checked December 2) |
| Two Playwright steps still `test.fixme` (RSVP → reminders; points/history after check-in) | Test gap, not a known bug | Ship. List as a known limitation; the unit and API tests cover points and history |
| Officers must **paste** the student's code; there is no camera scanner | UX limitation | Ship. Document it in the user guide |
| Security items from Lab 10 (missing CSP/frame headers, no limit on event creation, dependency audit) | Medium | [CHECK] Fix the headers before the tag, or list them as known issues |
| Hashed app files served with `no-store` (Lab 12, Section 8) | Performance | Ship. Fix after the release |
| CI and `.nvmrc` use Node 20, which reached end of life in April 2026; production (Dockerfile) already runs Node 22 | Maintenance | Bump CI and `.nvmrc` to 22 in the docs PR, so tests run on the version users get |

[CHECK] Confirm with the team that these are the right ship / don't-ship decisions.

---

## 4. Release steps

Each step that changes GitHub needs my approval first.

1. Merge PR 88 after a teammate's review. CI passes on `main`; Render redeploys staging.
2. Open a docs PR with the README fixes (Section 5), `docs/USER_GUIDE.md` (Section 6), the Node 22
   bump, and the one-line architecture diagram fix from Lab 7. Merge after CI.
3. Run the release checklist on staging:
   - [ ] Sign up as a new student; sign in; sign out.
   - [ ] Officer: publish an event with an uploaded photo; the photo shows in the feed.
   - [ ] Student: save the event; it appears in **Saved**.
   - [ ] Check-in: student shows the QR, officer enters it; both see the confirmation.
   - [ ] Attendance History, Rewards and Attendance Reporting show the check-in; CSV export downloads.
   - [ ] Works on a phone-sized screen (iPhone view).
4. Tag the release: `git tag -a v1.0.0-rc.1 -m "Flyerrr release candidate 1"` on the `main` merge
   commit, push the tag, and publish a GitHub release with the notes in Section 7.
5. Record the tag's commit and the CI run here: [NEEDED].

---

## 5. README corrections (current README checked December 2)

| Current README says | Should say | Why |
|---|---|---|
| No link to the live app | Add `https://flyerrr-staging.onrender.com` near the top, with the wake-up note | Graders and users need the link |
| Node "20 or later (see `.nvmrc`)" | Node 22 | Node 20 is end of life; production runs 22 |
| Storage keys `flyer_db_v1`, `flyer_rsvp_v1`, `flyer_reminders_v1`, `flyer_checkin_tokens_v1` | `flyerrr_db_v1`, `flyerrr_rsvps_v1`, `flyerrr_reminders_v1`, `flyerrr_checkin_tokens_v1` | Renamed in PR 55 (`src/lib/storage.ts`) |
| "Architecture baseline: the original audit… its 'no backend' sections are historical" | "Architecture: Section 0 is the current design (December 2026)" | `docs/architecture.md` now has a current section |
| Offline QR "A token lasts 20 seconds" | Keep, and add: in server mode codes are signed and last 120 seconds | Both are true; only one is documented |
| `NODE_OPTIONS=--no-experimental-webstorage` "on Node 25 or later" | "on Node 22 or later" | [CHECK] Confirm: on Node 22 the flag is accepted and the suite passes with it |
| No user documentation | Link to `docs/USER_GUIDE.md` | Lab 13 deliverable |

---

## 6. User guide (draft for `docs/USER_GUIDE.md`)

### Getting started
1. Open **https://flyerrr-staging.onrender.com** on your phone or computer. If it takes a while the
   first time, wait up to a minute: the free server is waking up.
2. Tap **Sign up** and create an account with your email. Every new account is a student account.
   Officer accounts are set up by the Flyerrr team.

### For students

| To… | Do this |
|---|---|
| Find events | **Feed** shows upcoming events. **Explore** lets you search and filter by category |
| See details | Tap an event for the time, place and organizer |
| Save an event | Tap the bookmark on the event. Saved events are listed under **Saved** |
| Check in at an event | Open the event and tap **Show Check-In QR**. Show the code to an officer. It works once and expires after 2 minutes; tap again for a new one |
| See where you've been | **Profile → My Attendance History** |
| See your points | **Profile → Rewards & Perks** |
| Build a resume section from your events | **Profile → Resume Builder** |

### For organization officers

| To… | Do this |
|---|---|
| Publish an event | Tap **Create** (the center button), fill in the form, add a flyer image, and publish |
| Edit or delete an event | Open your event and use its edit options. You can also invite co-editors |
| Check students in | Tap **Check In**, choose the event, then enter the code from the student's QR in **Scanned QR payload** and tap the button to confirm. The list of checked-in students updates |
| See and export attendance | **Profile → Attendance Reporting**, then export as CSV |
| Review organization verification | **Profile → Organization Verification Queue** |

### Privacy
- Your password is stored only as a secure hash.
- Officers of an event can see the names and emails of students who checked in to it.

### Known limitations in this release
- Officers enter the student's code; there is no camera scanner yet.
- The first visit after a quiet period can take up to a minute.

[CHECK] Walk through each row on staging and correct any button names that differ.

---

## 7. Release notes (draft for the GitHub release)

> **Flyerrr v1.0.0-rc.1**: first release candidate.
> Campus event discovery and verified attendance for Howard University: a feed and explore view,
> saved events, signed single-use QR check-in, attendance history, points, resume builder, and
> officer tools for publishing events and exporting attendance. Runs as one Docker service on
> Render with PostgreSQL. Known limitations: see `docs/USER_GUIDE.md`.

[CHECK] 2 to 3 sentences on what "production-ready" means for our project, and what we decided not to ship.
