# Lab 10: Security & Ethics Risk Assessment

**Course:** CSCI-492-01 Senior Project II · **Project:** Flyerrr (`oanyamele/flyerrr`)
**Author:** Nicholas Caesar · **Date written:** December 2, 2026 · **Type:** individual

> Lines marked **[CHECK]** are my own judgment calls. I edit them before converting this to PDF.

---

## 1. Scope and method

**What was assessed** (as of `main` at `f1e93de`, December 2, 2026):
- the Express API in `server/`: middleware, routes, sessions, permissions and the check-in code signing;
- the live staging deployment (`https://flyerrr-staging.onrender.com`): the response headers it actually sends;
- dependencies, with `npm audit`;
- the CI workflow and the repository's branch rules on GitHub.

**How:** I read the security-relevant code with Claude Code, then checked each claim against the
running system: staging's headers with `curl -I`, the branch ruleset through the GitHub API, and the
audit with `npm audit --json`. Every finding below cites the file or command it came from.

**What is not built.** Several features in our project vision do not exist in the code yet: GPS
geofencing, device/IMEI verification, event recommendations, live polls and payments. Section 5
assesses their **ethical design risks before they are built**. They are not counted as
vulnerabilities in the running app.

---

## 2. What is already done well

| Control | Where |
|---|---|
| Passwords hashed with **argon2**; a failed sign-in for an unknown email still runs a hash, so timing doesn't reveal which emails have accounts | `server/routes/auth.ts`, `server/app.ts:39` |
| Session tokens are 32 random bytes, stored only as a **SHA-256 digest**; cookie is `HttpOnly`, `SameSite=Lax`, and `Secure` in production | `server/middleware/session.ts` |
| Every write must come from the app's own origin (cross-site request forgery defence) | `server/middleware/security.ts` |
| Identity always comes from the server session, never from the request body or `localStorage` | `server/middleware/session.ts:34` |
| All SQL is parameterised; all input is validated with Zod | `server/routes/*.ts`, `server/validation.ts` |
| New accounts are always students. Officers are created with a server-side script, so nobody can sign themselves up as an officer | `server/routes/auth.ts:21`, `server/createOfficer.ts` |
| Check-in codes are **HMAC-signed**, expire after 120 seconds, are single-use and are bound to one student and one event | `server/checkIn.ts`, `server/routes/checkIns.ts` |
| Production refuses to start without HTTPS or a check-in secret; the database connection uses verified TLS | `server/index.ts:9-12`, `server/poolConfig.ts` |
| Sign-in limiter: 30 attempts per email and 300 per address per 15 minutes, tested and checked by deliberately breaking it (Lab 9) | `server/middleware/authThrottle.ts` |
| `main` is protected by the "Protect main" ruleset: pull request required, `verify` CI check required, no force-push or deletion | GitHub ruleset `28038140` |

---

## 3. Security findings

Severity is my estimate for a campus app at staging scale: **High** = likely and damaging,
**Medium** = realistic but limited, **Low** = unlikely or minor.

| # | Finding | Evidence | Severity | Mitigation |
|---|---|---|---|---|
| S1 | **No rate limit on event creation, check-in codes or check-ins.** Only sign-in and sign-up are limited. A signed-in account can call `POST /api/events`, `/check-in-tokens` or `/check-ins` as fast as it likes. | `server/app.ts:47` mounts the limiter on `/api/auth` only | Medium | A per-user limit on these three routes, for example 20 events per hour and 60 check-in calls per minute. |
| S2 | **12 MB request bodies, with photos stored inline in the database.** An officer account can store about 11 MB of base64 per event, with no limit on how many events. That fills the free-tier database. Lab 12 (PR 88) stops the *lists* from sending photos inline, but the storage cost remains. | `server/app.ts:45` (`limit: "12mb"`), `server/validation.ts:7` (`max(11_000_000)`) | Medium | Resize photos in the browser before upload; lower the limit to about 2 MB; move photos to object storage; cap events per organization per day. |
| S3 | **The sign-in limiter lives in one process's memory.** It resets on every restart or deploy, and would not be shared if staging ran two instances. Once it is tracking 10,000 keys it refuses **everyone**, so a flood of junk sign-ins can lock all students out for up to 15 minutes. | `server/middleware/authThrottle.ts:13,23` | Medium | Store the counters in PostgreSQL or Redis, and rate-limit by address before the 10,000-key cap is reached. |
| S4 | **Missing browser security headers.** Staging sends `no-store` and `nosniff`, but **no Content-Security-Policy, no X-Frame-Options/`frame-ancestors`, and no HSTS**. Without a frame policy, another site can load Flyerrr invisibly in a frame and trick an officer into clicking (clickjacking). Without a CSP, any future cross-site scripting bug would have no second line of defence. | `curl -I https://flyerrr-staging.onrender.com/` on December 2, 2026 | Medium | Add `Content-Security-Policy` (including `frame-ancestors 'none'`), `Strict-Transport-Security` and `Referrer-Policy` to the static-file and API responses. |
| S5 | **Vulnerable dependencies, hidden by a green CI check.** `npm audit` reports 21 issues: 4 critical, 2 high and 15 moderate. Six are in production dependencies: 1 critical (`cross-spawn`, transitive), 1 high (`react-router`, transitive) and 4 moderate. The CI "dependency audit" job shows as passed because the audit step has `continue-on-error: true`. | `npm audit --json`; `.github/workflows/ci.yml` (audit job) | Medium | Upgrade `react-router-dom` and the `vite`/`vitest` toolchain; then remove `continue-on-error`, as the workflow's own comment intends. |
| S6 | **Long sessions, with no way to end them elsewhere.** Sessions last 7 days. There is no "sign out of all devices", no password change and no password reset. A session on a shared lab computer stays valid for a week unless the user signs out there. | `server/middleware/session.ts:6`; the route list has no password or session-management routes | Low–Medium | Shorter idle timeout (for example 24 hours, renewed on use); "sign out everywhere"; a password change that deletes the user's other sessions. |
| S7 | **One person can merge their own code.** The ruleset requires a pull request and CI, but **0 approving reviews**. Issue 11 (F4.2) asked for at least 1 review and was closed, but that box is not met. I merged several of my own PRs before the demo with CI as the only check. | GitHub API: `rules/branches/main` → `required_approving_review_count: 0` | Low–Medium (process) | Require 1 approving review; reopen or update issue 11. |
| S8 | **Offline demo mode keeps accounts in the browser.** In offline mode, user records (with PBKDF2 password hashes, 100,000 iterations) are in `localStorage`, readable by any script running on the page. | `src/data/appDatabase.ts:59-70` | Low | Keep offline mode for demos and tests only. Staging and any release must build with `VITE_DATA_BACKEND=http`, as staging does today. |

[CHECK] Do I agree with these severity ratings? Change any I would rate differently, and say why.

---

## 4. Data and privacy risks

1. **Attendance lists show names and emails.** Event owners, invited editors and organization
   leaders can list every attendee's name and email (`GET /api/events/:id/attendance`,
   `GET /api/attendance`). That is needed for the officer's job, but an invited editor sees it too.
   *Mitigation:* show emails only to organization leaders; log who exports attendance.
2. **Attendance history is kept forever, and students can't delete it.** There is no account
   deletion route and no retention period. Over four years this becomes a detailed record of where
   each student went. *Mitigation:* a retention period (for example, delete raw check-ins after one
   academic year and keep only totals); account deletion; a student data export.
3. **Function creep.** Attendance collected for "points" could later be used for class attendance,
   discipline or scholarship decisions without students having agreed to that. If the university
   ever uses it officially, it may count as an education record under FERPA. *Mitigation:* state
   the purpose in the app; require a new opt-in before any new use.

---

## 5. Ethical and AI risks in the planned features

These are **design risks for features that are not built yet**. Assessing them now is cheaper than
fixing them after launch.

| Planned feature | Risk | Proposed mitigation |
|---|---|---|
| **GPS geofencing** for check-in (point-in-polygon venue check) | Location tracking of students. Even a "check-in only" location feature tends to grow into continuous tracking. Location history reveals religious, medical and political activity. | Check location **once, at the moment of check-in, on the device**. Send the server only "inside / not inside", never coordinates. No background location. Make it optional per event, with QR as the fallback. |
| **Device IMEI / hardware verification** against "buddy-punching" | IMEI is a permanent identifier that follows a person across apps and owners. Modern iOS and Android **don't let ordinary apps read it at all**, so this would also not work technically. | Use a random per-install ID or a passkey bound to the account, which can be reset by the user. Accept that some buddy-punching is cheaper to tolerate than to prevent with tracking. |
| **Personalised event recommendations** | **Popularity feedback loops:** big organizations get shown more, get more attendance and get shown more again, while new and small organizations disappear. **Sensitive inference:** attending events of religious, LGBTQ+, cultural or political groups reveals protected traits. **Filter bubbles:** students only see what they already like. | Never use sensitive categories as signals; give every student a "why am I seeing this?" note and an opt-out; reserve feed slots for new or small organizations; review recommendations by organization size each semester. |
| **Points and rewards** for attendance | Pressure to attend for points; an incentive to fake check-ins. | Keep points cosmetic, not tied to grades or money. |
| **"Attended only" photo recaps** | Photos of students shared without their consent, and exclusion used as a social pressure tool ("FOMO"). | Consent before a student's face is posted; a way to request removal. |

**AI-generated code is itself a risk.** Much of Flyerrr was written with AI tools (Lovable for the
original app, then Cursor, Codex and Claude Code). AI writes security code that *looks* right. In
Lab 9 the AI's first fix for the proxy lockout guessed "1 proxy hop" for Render. That number is
undocumented, and a wrong guess would have let any client fake its address. The mitigations
we actually use:
- tests that are checked by deliberately breaking the code (8 of 8 breaks caught in Lab 9);
- CI required on `main`;
- a human decision on every merge.

What is still missing is a second human reviewer (S7).

---

## 6. Prioritised mitigation plan

| Priority | Action | Fixes | Effort |
|---|---|---|---|
| 1 | Add CSP, `frame-ancestors`, HSTS and Referrer-Policy headers | S4 | Small |
| 2 | Per-user rate limits on event creation and check-ins | S1 | Small |
| 3 | Upgrade vulnerable dependencies; make the CI audit fail again | S5 | Medium |
| 4 | Require 1 approving review on `main` | S7 | Very small (repo owner setting) |
| 5 | Photo size limit + browser-side resize; object storage later | S2 | Medium |
| 6 | Shared (database-backed) sign-in limiter | S3 | Medium |
| 7 | Session idle timeout, "sign out everywhere", password change | S6 | Medium |
| 8 | Retention period, account deletion, data export | Section 4 | Medium |
| — | Privacy-by-design rules for geofencing, device ID and recommendations | Section 5 | Before those features are built |

[CHECK] Which of these I would do first if I had one more week, and who on the team should own each.

---

## 7. Reflection

[CHECK] 3 to 5 sentences in my own words: which risk surprised me most, what I think about tracking students for attendance, and how this changes how I'd design the planned GPS and recommendation features.
