# Lab 7: Architecture Refactoring Sprint

**Course:** CSCI-492-01 Senior Project II · **Project:** Flyerrr (`oanyamele/flyerrr`)
**Author:** Nicholas Caesar · **Date written:** December 2, 2026 · **Type:** individual

> Lines marked **[CHECK]** are my own judgment calls. I edit them before converting this to PDF.

---

## 1. Deliverables

| Deliverable | Where |
|---|---|
| Architecture refactor pull request | [PR 84: Split server/app.ts into route, middleware and permission modules](https://github.com/oanyamele/flyerrr/pull/84), merged December 2, 2026 (merge commit `6e6f7c6`) |
| Updated architecture diagram (Mermaid) | Section 5 below. The same diagrams are in the repo: [docs/architecture.md, Section 0](https://github.com/oanyamele/flyerrr/blob/main/docs/architecture.md#0-current-architecture-december-2026) |
| CI evidence | PR 84's last CI run `46777262708` (passed); `main` after the merge, run `46777602366` (passed) |

---

## 2. The code smell: one file held the whole API

`server/app.ts` had grown to **652 lines**. A single function, `createApi`, contained:
- all **32 routes** (auth, events, organizations, check-ins, bookmarks);
- all three middleware: security headers and the cross-origin write check, the sign-in limiter, and the session check;
- every permission rule (who may edit an event, manage an organization, see attendance);
- the Zod validation schemas, the database transaction helper and the error handler.

This is a "god file": many unrelated responsibilities in one place, all tightly coupled through
shared local variables.

**Why it mattered in practice:**
- **Every server change touched the same file.** PR 86 (the sign-in limiter fix) and this
  refactor both edited `app.ts` at the same time, and the two had to be merged by hand.
- **Nothing could be tested on its own.** To test one rule, such as the sign-in limiter, you had to
  start the whole API with a PostgreSQL database. My laptop had no Postgres, so those tests only ran in CI.
- **Security depends on middleware order** (headers → limiter → public routes → sign-in check →
  feature routes), and that order was buried among 600 lines of route handlers.

---

## 3. The refactor

The behaviour is unchanged. Each concern moved into its own module. Line counts are as of `main` today:

| File | Lines | Holds |
|---|---|---|
| `server/app.ts` | 652 → **60** | Builds the shared context; registers middleware and routes **in order** |
| `server/routes/auth.ts` | 42 | health, session, register, login, logout |
| `server/routes/events.ts` | 103 | events and invited editors |
| `server/routes/organizations.ts` | 173 | organizations, members, verification |
| `server/routes/checkIns.ts` | 119 | check-in codes, check-ins, attendance lists |
| `server/routes/bookmarks.ts` | 24 | saved events |
| `server/middleware/security.ts` | 14 | no-store and nosniff headers, cross-origin write check |
| `server/middleware/authThrottle.ts` | 34 | sign-in and sign-up attempt limiter |
| `server/middleware/session.ts` | 44 | session cookie, `issueSession`, `requireUser` |
| `server/permissions.ts` | 75 | `eventAccess`, `organizationRole`, `requireOfficer` and related rules |
| `server/validation.ts` | 27 | Zod schemas, event field mapping |
| `server/queries.ts` | 11 | SQL fragments shared by more than one module |
| `server/errors.ts` | 23 | `Rejected`, the JSON error handler |
| `server/context.ts` | 41 | `ApiContext`, `User`, `transaction`, `digest` |

**Design choices (recorded in PR 84):**
- **Each route module exports `register…Routes(app, context, …)` and keeps full paths**, such as
  `app.get("/api/events", …)`, instead of Express sub-routers. URLs and registration order stay
  exactly as before, so nothing a client calls could change.
- **`app.ts` now only states the middleware order**, with a comment explaining that the order is
  part of the security model.
- **`createApi(pool, options)` kept its signature**, so the server entry point, the API tests and
  the browser-test setup didn't change.
- **Code was moved, not rewritten.** Handler bodies, SQL and comments moved as-is. That made the
  change reviewable and kept the risk low.

---

## 4. How I checked nothing broke

| Check | Result |
|---|---|
| The 32 served method + path pairs, compared by script before and after | Identical |
| Every line of the old `app.ts` appears in the new files (except `import`, `export` and wiring lines) | Confirmed |
| `server/api.test.ts`, the full API test against PostgreSQL, **left unchanged** and run in CI | Passed (run `46777262708`) |
| OpenAPI contract test (fails if a served route is undocumented, or a documented route is not served) | 3/3. It now reads `server/routes/*.ts` |
| Unit tests, lint | 85/85, clean |
| `main` after the merge | CI passed (run `46777602366`) |

When PR 86 changed the limiter inside the *old* `app.ts`, I **merged** `main` into the refactor
branch instead of rebasing, so the pushed branch was never rewritten. I then re-ran the route
comparison and the line-for-line check against the new `main`.

---

## 5. Updated architecture diagrams

### 5.1 System overview

```mermaid
graph LR
    subgraph BROWSER["Browser: React 18 + Vite + TanStack Query"]
        PAGES["Pages (src/pages)<br/>Feed · Explore · EventDetail · TapIn<br/>CreateEvent · Reports · History · Profile"]
        DATA["Data access<br/>src/data/repository.ts<br/>src/repositories/ (useRepositories)<br/>src/services/*Api.ts"]
        LOCAL["localStorage<br/>offline mode only"]
        PAGES --> DATA
        DATA -. "offline mode" .-> LOCAL
    end

    subgraph RENDER["Render web service (Docker)"]
        INDEX["server/index.ts<br/>env checks · migrations · listen"]
        APP["server/app.ts<br/>createApi: middleware order"]
        subgraph ROUTES["server/routes/"]
            R1["auth.ts"]
            R2["events.ts"]
            R3["organizations.ts"]
            R4["checkIns.ts"]
            R5["bookmarks.ts"]
        end
        SHARED["permissions.ts · validation.ts<br/>queries.ts · errors.ts · context.ts<br/>checkIn.ts (signed codes)"]
        STATIC["server/client.ts<br/>serves the built web app"]
        INDEX --> APP --> ROUTES --> SHARED
        INDEX --> STATIC
    end

    PG[("PostgreSQL on Supabase<br/>api_users · api_sessions<br/>api_events · api_event_editors · api_event_saves<br/>api_organizations · api_organization_members<br/>api_org_verification_decisions<br/>api_check_in_nonces · api_attendance")]

    DATA -- "fetch /api/*<br/>HttpOnly session cookie" --> APP
    ROUTES -- "pg pool, parameterised SQL" --> PG
```

### 5.2 How a request moves through the API (the middleware order `app.ts` now states)

```mermaid
flowchart TD
    REQ["HTTP request to /api/*"] --> JSON["express.json (12 MB limit)"]
    JSON --> SEC["middleware/security.ts<br/>no-store · nosniff<br/>writes must come from APP_ORIGIN, else 403"]
    SEC --> THR{"POST /api/auth/login<br/>or /register?"}
    THR -- yes --> LIM["middleware/authThrottle.ts<br/>300 tries per address, 30 per email,<br/>per 15 min, else 429"]
    THR -- no --> PUB
    LIM --> PUB{"Public route?<br/>/api/health, /api/auth/*"}
    PUB -- yes --> AUTH["routes/auth.ts"]
    PUB -- no --> REQU["middleware/session.ts requireUser<br/>cookie → api_sessions → user, else 401"]
    REQU --> FEAT["routes/events · organizations · checkIns · bookmarks"]
    FEAT --> PERM["permissions.ts<br/>eventAccess · organizationRole · requireOfficer<br/>per event / per organization, else 403"]
    PERM --> DB[("PostgreSQL")]
    FEAT -. "unknown path" .-> NF["404 Endpoint not found"]
    FEAT -. "thrown error" .-> ERR["errors.ts errorHandler<br/>Zod → 400 · too large → 413 · unique → 409 · else 500"]
```

**Note:** the copy of diagram 5.2 in `docs/architecture.md` still says "30 tries per IP and per
email". That was written before PR 86 raised the per-address limit to 300. The diagram above is
correct. The one-line fix to the repo copy is planned for the Lab 13 documentation pass.

---

## 6. What the refactor made possible

- **Lab 9:** 16 middleware unit tests (`server/middleware.test.ts`) that run with no server and no
  database in about 0.3 seconds. They were only possible because the limiter and origin check
  became standalone functions.
- **Lab 12:** the image-caching change touched only `routes/events.ts` and `queries.ts`. Before the
  split it would have been another edit in the middle of the 652-line file.

---

## 7. Use of AI

Claude Code (in the terminal) proposed the module boundaries, moved the code and wrote the
route-comparison check. The decisions recorded above were made before the code was accepted:
keeping full paths instead of sub-routers, moving code verbatim instead of rewriting it, and merging
instead of rebasing.

[CHECK] One example, in my words, of a suggestion from the AI that I changed or rejected, and why.

---

## 8. Remaining structural debt

From `docs/architecture.md` Section 0.4:
1. **Two client data layers.** `src/data/repository.ts` and `src/repositories/` both fetch from the
   API, and `httpRepository.ts` still falls back to `localStorage` for RSVP, reminder and attendance
   routes the server does not serve.
2. **Images stored inline** as base64 inside `api_events.payload`. Lab 12 (PR 88) stops the
   lists from sending them inline; moving them to object storage remains future work.
3. **The sign-in limiter is per process.** It resets on restart and isn't shared between instances
   (see Lab 10).

[CHECK] 2 to 3 sentences on what I learned about refactoring with an AI assistant, and which debt item I'd tackle next.
