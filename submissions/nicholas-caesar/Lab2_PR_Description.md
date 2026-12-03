# Fix conditional hooks and QR token churn in EventDetail (R-07)

### 🛡️ VIBE Report

**AI tool used:** Claude Code (Anthropic) as the AI coding assistant for this refactor.

**1. Target Selected:** `src/pages/EventDetail.tsx` — Module 1 inventory item **R-07, "React hooks called conditionally — crash risk."**
It is low-risk because the change is confined to one page component: no schema, auth, routing, or shared data-layer code is modified. Input and output are well defined (a route `id` in; the event page, or "Event not found", out). ESLint flagged it with 2 of the repo's 5 errors (`react-hooks/rules-of-hooks`, lines 39 and 44), because two `useEffect` calls ran after an early `return`.

**2. The Verification Event:**
The standard fix for this lint error, which the AI presented first, moves both effects above the early return and keeps the original dependency arrays:

> ```tsx
> useEffect(() => { ... }, [auth.userId, event]);
> useEffect(() => { ...refresh QR token... }, [qrOpen, auth.userId, event]);
> ```

That makes ESLint pass, so it looks finished. While reviewing it with the AI, we flagged a concern: `listEventRecords()` (`src/data/appDatabase.ts:259`) re-parses `localStorage` with `JSON.parse` on every call, so `event` is a **new object every render**. React compares dependencies by reference, so both effects would re-run on every render. While the QR dialog is open, each new token updates state, which re-renders the page and creates another new `event`, so the effect keeps re-running and re-issuing the token instead of waiting 20 seconds.

**My intervention:** I did not accept either version, the generic fix or the AI's proposed correction, on the strength of the lint output or the AI's reasoning. Before any code changed, I required the suspected bug to be **reproduced in the running app**. It was real, and already live on `main`: 7 different tokens in 7 once-a-second samples, with the countdown frozen at "20s" (`docs/vibe-eventdetail/before-log.txt`). A later, faster sample found 8 different tokens in 2 seconds, and the displayed token never matched the saved one. Only then did I approve the fix, and I required the same measurement afterwards to prove it (`after-log.txt`). Lint passing is not the same as the feature working; the generic fix would have hidden this bug behind a clean lint report.

**Final implementation (accepted after the runtime check):** effects depend on the stable string id, not the object:
```tsx
const eventId = event?.id;
useEffect(() => { ... }, [auth.userId, eventId]);
useEffect(() => { ...refresh QR token... }, [qrOpen, auth.userId, eventId]);
```

**Improve (defensiveness and type safety added):**
- `try/catch` around token generation. `localStorage.setItem` can throw (storage full or blocked) and `btoa` throws on non-Latin-1 input; the dialog now shows an accessible error (`role="alert"`) instead of a blank or stale code.
- `getAttendancePercent()` guards against `capacity` being 0, negative, or non-finite (previously possible `NaN%` / `Infinity%`) and clamps the result to 0–100.
- `useParams<{ id: string }>()` is typed explicitly.
- The magic number is replaced with `QR_REFRESH_MS`, and the unused `tick` value / `void tick;` workaround is removed (`const [, setTick]`).

**3. Trust Boundary Established:**
- The page no longer violates the Rules of Hooks, so a route change from a valid event to an invalid id can't throw "Rendered fewer hooks than expected."
- The backup QR code now behaves as the UI promises (one token per 20 s), which also stops it constantly rewriting the token store in `localStorage`.
- Failures in token generation are surfaced to the user instead of silently producing a broken code.
- ESLint across the repo goes from **16 problems (5 errors) to 14 problems (3 errors)**, with no new warnings. The change touches one file.

**4. Evidence of Execution:**
- `docs/vibe-eventdetail/before-log.txt`: a different token at every sample, countdown frozen.
- `docs/vibe-eventdetail/after-log.txt`: one token held for 20 s with the countdown going 20 → 1, then exactly one refresh; valid → invalid → valid navigation renders correctly with no console errors.
- `npx eslint src/pages/EventDetail.tsx` → 0 problems; `npx tsc -p tsconfig.app.json --noEmit` → 0 errors; `npx vite build` succeeds. Its only warning, the >500 kB chunk, is pre-existing risk R-16 and not introduced here.
- The fix was rebased onto `main` after PR #40 and re-tested. Its one conflict, in the QR dialog, was resolved by keeping both changes: the new error message and the `CheckInQr` component. The `before-log.txt` run was taken on `0e9b6b6`; PR #40 did not change the hook code it measures.
- `npx vitest run` → 7/7 pass with `NODE_OPTIONS=--no-experimental-webstorage`. Without that flag, the 6 `authService` tests fail on Node 25 because its built-in `localStorage` shadows jsdom's. That is an environment issue (risk R-12), not caused by this change.
