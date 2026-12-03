# Lab 8: Mid-Semester Design Review

**Course:** CSCI-492-01 Senior Project II · **Project:** Flyerrr (`oanyamele/flyerrr`)
**Author:** Nicholas Caesar · **Date written:** December 2, 2026 · **Type:** slides outline (team project) and individual reflection

> Lines marked **[CHECK]** are my own judgment calls. I edit them before converting this to PDF.
> **Timing note:** this was written on December 2, 2026, after the mid-semester point. The slides
> describe the project as it stands on that date.

---

## Part 1: Design review slides (outline and content)

Live demo link: **https://flyerrr-staging.onrender.com**. Open it a minute before presenting: the
free hosting plan may take up to a minute to wake up.

### Slide 1: Title
- **Flyerrr**: campus events and verified attendance for Howard University
- Nicholas Caesar, Brian Too, Neayla Jones, Ogechi Anyamele · CSCI-492-01

### Slide 2: The problem
- Campus events are spread across flyers, Instagram and group chats, so students miss them.
- Organizations can't prove who attended, so attendance numbers for funding and reports are guesses.

### Slide 3: Who uses it
- **Students:** browse the feed, save events, check in, see their attendance history and points.
- **Organization officers:** publish and edit events, invite co-editors, check students in, export attendance.
- Officer accounts are created by an administrator script; nobody can sign themselves up as an officer.

### Slide 4: Live demo (the core loop)
1. A student signs in and browses the **Feed**, then saves an event.
2. On the event page the student taps **Show Check-In QR**.
3. The officer, on **Check In**, enters the student's code; the check-in is confirmed.
4. The student's **Attendance History** and points update; the officer's **Attendance Reporting** shows the new row.

Most of this loop is a Playwright browser test that runs in CI on every pull request
(`e2e/core-loop/core-loop.spec.ts`). Two steps are still marked `test.fixme` and don't run yet:
RSVP → reminders, and points/history updating after check-in.

### Slide 5: Architecture
- React 18 + Vite + TanStack Query in the browser.
- One Render web service runs the Express API and serves the built app (same origin, so cookies and the origin check just work).
- PostgreSQL (Supabase as managed Postgres).
- Diagram: the system overview from Lab 7, Section 5.1.

### Slide 6: Key design decisions
| Decision | Why |
|---|---|
| Server sessions in an HttpOnly cookie, stored hashed | Tokens can't be read by page scripts or reused from a database leak |
| Check-in codes signed with HMAC, 120-second expiry, single-use | A screenshot of someone's code can't be reused later or edited |
| Server split into routes, middleware and permissions (Lab 7, PR 84) | Each concern can be changed and tested on its own; the middleware order is explicit |
| Offline mode kept for demos and tests | Tests run without a database; the app still works without the server |

### Slide 7: Workflow and quality
- Every change: branch → pull request → CI (typecheck, lint, 143 unit tests, API tests on Postgres, browser tests) → merge → auto-deploy.
- `main` is protected: a pull request and the `verify` check are required.
- Testing AI-written code: tests are checked by deliberately breaking the code (Lab 9: 8 of 8 breaks caught).

### Slide 8: Security and ethics highlights (from Lab 10)
- Done: argon2 passwords, origin check on writes, sign-in rate limit, signed check-in codes.
- Next: browser security headers, rate limits on event creation and check-ins, dependency upgrades.
- Ethics: planned GPS and device checks must not become student tracking.

### Slide 9: What's next
- Lab 12: photos sent as cached links instead of inline (PR 88).
- Camera-based QR scanning for officers (today the officer enters the code).
- Privacy-by-design rules before building geofencing and recommendations.

### Slide 10: Questions we expect, with answers
| Question | Answer |
|---|---|
| "Can a student check in a friend who isn't there?" | Each code is tied to one student and one event, expires in 120 seconds and works once. The officer checks the student in person. A student holding a friend's phone is still possible; we chose not to track devices to stop it (see Lab 10). |
| "Why not Firebase/Supabase Auth?" | [CHECK] The team's reason, from the backend decision record (ADR 0002). |
| "What happens if the server restarts?" | Sessions and data are in Postgres and survive. The sign-in limiter's counters reset (known limitation, Lab 10 S3). |
| "How much of this did AI write?" | Most first drafts. Every change still went through CI and a human decision before merging; Lab 9 shows how we checked AI-written tests. |

---

## Part 2: Peer feedback reflection (individual)

### What feedback I received

**I did not receive formal peer or instructor feedback from a design review session.** I'm not
going to invent any. Instead, this reflection uses the feedback that did reach me during the
project, from the sources below. Each one is real and can be checked.

| Source | Feedback | What I changed |
|---|---|---|
| **CI on `main`** (December 1) | `main` failed after PR 59 and PR 81 were both merged: one renamed a button, the other's test clicked the old name | Fixed in PR 83. I now treat a green PR as "safe alone", not "safe combined", and check `main` after each merge |
| **Writing the limiter tests** (Lab 9) | The tests showed every student on staging would look like the same address behind Render's proxy, so 30 sign-ins could lock out a whole class | Fixed in PR 86 before the demo |
| **The Lab 5 team review** (November 1 report) | It recorded my assigned issues as 0 done, 2 in progress, 5 in backlog at that point | By December 2 all 8 of my assigned issues are closed (8, 12, 16, 20, 24, 28, 30, 32) |
| **My review of teammates' work** (`Review_Notes_PR36_PR37.md`) | Giving feedback on the schema and backend decision PRs | [CHECK] What reviewing their work taught me about my own |

[CHECK] Confirm on Canvas that a reflection without a formal feedback session is acceptable, or ask the instructor or a teammate for 2–3 comments on the slides above and add them here.

### Reflection

[CHECK] 1. Which piece of feedback above changed how I work the most, and why.

[CHECK] 2. One design decision I would defend if questioned, and one I'm less sure of.

[CHECK] 3. What I would ask reviewers to look at if we held the review again.
