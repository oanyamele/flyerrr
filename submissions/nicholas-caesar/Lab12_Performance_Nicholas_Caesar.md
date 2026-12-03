# Lab 12: Performance & UX Optimization

**Course:** CSCI-492-01 Senior Project II · **Project:** Flyerrr (`oanyamele/flyerrr`)
**Author:** Nicholas Caesar · **Date written:** December 2, 2026 · **Type:** individual

> Lines marked **[CHECK]** are my own judgment calls. Lines marked **[NEEDED]** are facts I still
> have to fill in. I edit both before converting this to PDF.

---

## 1. Deliverables

| Deliverable | Where |
|---|---|
| Supporting pull request | [PR 88: Send uploaded event photos as cached links instead of inline in every list](https://github.com/oanyamele/flyerrr/pull/88) [NEEDED: state at submission: draft / merged] |
| Benchmark, "before" | Commit `390cee9`, CI run `46942716595` |
| Benchmark, "after" | Commit `bed51ff`, CI run `46960016665` |
| Performance report | This document |

---

## 2. Finding the bottleneck

Organization officers can upload a flyer photo when they publish an event. The app stored the
photo as a **base64 data URL** (text, up to 11 MB) inside the event's row in PostgreSQL
(`api_events.payload`).

Both list endpoints, `GET /api/events` (the feed) and `GET /api/bookmarks` (saved events), build
each event from that row, so **every photo travelled inline in every list response**:
- every time the feed loaded, the full text of every uploaded photo was sent, even for events
  far below the visible screen;
- the browser couldn't cache any photo, because each one was part of a JSON response sent with
  `Cache-Control: no-store`;
- the large text also travelled from PostgreSQL to Node on every request.

The seeded demo events weren't affected, because their images are ordinary files (`/flyers/*.png`).
The problem only appears once officers upload real photos, which is exactly what happens after launch.

---

## 3. How it was measured

Measuring first, before writing any fix, was the plan's first step. Commit 1 added only a benchmark
to `server/api.test.ts`, so CI could produce "before" numbers from unchanged code:
- it creates **10 events, each with a 1 MB photo**, and saves them;
- it then makes **5 requests each** to `/api/events` and `/api/bookmarks`;
- it reports the response size in bytes and the median time, as `lab12 GET /api/...` lines in the CI log.

It runs in CI against a real PostgreSQL 16 database on GitHub's machines, so before and after
were measured the same way.

---

## 4. Results

| Endpoint | Before: bytes | Before: median | After: bytes | After: median |
|---|---|---|---|---|
| `GET /api/events` | **10,494,649** | **102.3 ms** | [NEEDED] | [NEEDED] |
| `GET /api/bookmarks` | **10,491,671** | **98.9 ms** | [NEEDED] | [NEEDED] |

Source: the `lab12` lines in the `verify` job logs of CI runs `46942716595` (before) and
`46960016665` (after).

**What is already proven by the after run:** the fix commit adds the assertion that both lists
are **under 100,000 bytes**, and CI run `46960016665` passed. So each list shrank by at least
**99%**, from about 10.5 MB to under 0.1 MB.

[NEEDED] The exact "after" bytes and medians from the after run's log, and the percentage change.

---

## 5. The fix (commit `bed51ff`)

| Change | File |
|---|---|
| In SQL, an uploaded photo is replaced with a short link, `/api/events/<id>/image?v=<12-character hash>`. Images that are already URLs pass through unchanged. The swap happens in the database query, so the large text no longer travels from PostgreSQL to Node either | `server/queries.ts` |
| A new route, `GET /api/events/:id/image`, decodes the stored photo and sends the bytes with the right type (PNG, JPEG or WebP only) | `server/routes/events.ts` |
| The image response may be cached by the browser for a year (`Cache-Control: private, max-age=31536000, immutable`). This is safe because the `?v=` hash changes whenever the photo changes. `private` keeps it out of shared caches, since it still needs a signed-in session | `server/routes/events.ts` |
| Editing an event without changing its photo sends the link back; the server keeps the stored photo instead of replacing it with a link to itself | `server/routes/events.ts` |
| **UX:** list images load lazily (`loading="lazy" decoding="async"`), so photos below the screen aren't downloaded until the student scrolls to them | `EventCard.tsx`, `Explore.tsx`, `Saved.tsx` |
| The new route is documented, which the OpenAPI contract test requires | `docs/openapi.json` |

---

## 6. Tests

| Test | What it proves |
|---|---|
| Benchmark assertion: both lists under 100,000 bytes | The lists no longer carry photos inline. This would fail on the old code |
| The feed, a single event and the saved list all return the same link | No list was missed |
| The link returns the original bytes, the right type, the cache header and `nosniff` | The photo still displays and is cacheable |
| Signed out → 401; unknown event → 404; an event whose image is a URL → 404; malformed id → 400 | The new route doesn't leak photos or crash on bad input |
| Editing with the link keeps the stored photo; a new photo changes the link | Editing works, and browsers fetch the new photo instead of a stale cached one |

**Results:**
- **Locally** (Node 22, December 2): lint 0 errors, typecheck clean, Vitest **143 of 143** passed.
- **CI** (run `46960016665`): all jobs passed, including the API tests on PostgreSQL and the Playwright browser tests.

**Not yet done:** checking the new tests by deliberately breaking the code, the method from Lab 9.
For example: remove the `- 'image'` from the SQL, remove the cache header, or remove the edit
check. These tests need PostgreSQL, which my machine doesn't have, so this has to run in CI.

[NEEDED] Mutation check results, if done before submission. Otherwise leave this as stated.

---

## 7. Use of AI

Claude Code found the bottleneck by tracing which query both list routes share (`eventSelect`). It
proposed the two-commit plan (benchmark first, fix second), and wrote the fix and the tests. I
approved the plan before any code was written, and approved the commit message before it was
committed.

[CHECK] What I changed or questioned in the AI's suggestion, in my own words. For example, why the
cache is `private` and not `public`, or why the swap is done in SQL rather than in JavaScript.

---

## 8. Further optimizations found but not done

1. **The app's own JavaScript isn't cached.** Staging sends `Cache-Control: no-store` on *every*
   response, including the hashed bundle files (checked December 2: `/assets/index-BXhiHvRy.js`
   returns `no-store`). Those file names change whenever their contents do, so they could be
   cached for a year, like the photos. Today every visit re-downloads the whole app. The fix is to
   apply `no-store` only to `/api` responses and send `immutable` caching for `/assets/*`.
2. **Pagination.** `GET /api/events` still returns every event. With hundreds of events, the feed
   should load them a page at a time.
3. **Photo size.** Photos are still stored at up to 11 MB each. Resizing in the browser before
   upload, and moving photos to object storage, would cut storage and first-load time.

[CHECK] Which of these I'd do next, and why.
