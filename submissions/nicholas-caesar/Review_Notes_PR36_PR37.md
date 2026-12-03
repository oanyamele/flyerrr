# Review notes: PR #37 (backend stack) and PR #36 (database schema)

**Status: not posted.** Claude posts these from your account only after you approve this exact text. Reword or drop anything you can't explain.

**How these were checked (2026-11-05):** both PRs are documents only, so there's nothing to run, and the SQL was not executed. Claims about our app were checked against the code, and backlog claims against `docs/backlog.csv`. Supabase claims were checked against supabase.com/docs. Neither PR had any comments or reviews at the time of checking.

**Not rechecked:** the Word doc listing F7 as "Geofence Validation" comes from an earlier read of that doc.

**Order:** #37 first, because #36 assumes its decisions.

**Verdict for both: Comment.** These are drafts with open questions, so this is neither an approval nor a request for changes.

---

# PR #37: `docs/adr/0001-backend-stack.md` (head `c4efdb7`)

## Overall comment

> I support Supabase as the direction. We have no server today, and this gets us a real database and auth without running our own API. Before I record approval, I have some questions below, because they affect #16 (auth) and F7. My draft ADR 0002 on `nc/f1.5-planning` proposed custom hashing and database sessions. If this ADR is accepted, I'll rewrite mine to build on Supabase Auth so the two don't conflict.
>
> **F7:** The backlog has F7 as "Dual Authentication Sign-In" (assigned to me), but this ADR doesn't mention a second factor. The Supabase docs show MFA with an authenticator app or phone, enforceable through RLS on the JWT's `aal` claim. Can we name that here as the plan for F7? Also, the Word doc lists F7 as "Geofence Validation." Does anyone know which is correct?
>
> **Status:** The decision deadline was "End of Week 2" and the status is still Proposed, with all approvals pending, but #33 is already closed and marked Done on the board. This PR says it closes #33 after team approval. Can we reopen #33 until approvals are recorded, and set a new decision date, since other work is waiting on this?

## Line comments

**Line 72, "Supabase Auth owns credentials and sessions":**
> Who owns moving auth to Supabase (step 5 of the delivery sequence)? Issue #16 is assigned to me and its title says "hashed passwords." If this is accepted, I'd update #16 so it covers Supabase Auth and removing the plaintext passwords and role picker. OK?

**Line 89, "JWT-backed sessions":**
> Can we state that permissions are read from `organization_memberships` by RLS, not from claims inside the JWT? Supabase access tokens stay valid until they expire, so a claim could outlive a removed leader. Reading the table means removal takes effect right away.

**Line 99, "Check-in signing secrets and raw authentication credentials never enter browser storage":**
> Do session tokens count as credentials here? The supabase-js docs say `persistSession` saves the session into local storage, where any XSS could read it. Supabase's sessions guide also says HTTP-only cookies aren't feasible for an app that uses client-side JavaScript, which ours does. So I think we'd be accepting tokens in browser storage. Can this line say that explicitly, and what we rely on instead (short token life, preventing XSS)?

**Line 52, the Supabase row of the options table:**
> Could we add the Realtime limit, since the live dashboard depends on it? The docs list 200 concurrent connections and 100 messages per second on Free. That seems fine for a class demo, but it belongs in the comparison.

**Line 132, "Free projects may pause after inactivity":**
> Supabase's pricing page says free projects pause after 1 week of inactivity. Can we add a step to wake the project before any demo or grading session? A paused backend during a presentation would look like the app is broken.

---

# PR #36: `docs/relational-schema.md` (head `a5a33f5`)

The doc assigns you **"Attendance and reporting workflow review,"** so the attendance items are squarely your job.

## Overall comment

> Strong design overall. Composite keys for saves and follows, nonce handling, and the rule against fabricating seed relationships are all good. `event_saves` fits what I need for F4, and `system_role` not being client-selected fixes the sign-up privilege problem. I checked the schema against what the app does today and found gaps below, mainly around attendance reports and features with no table yet.
>
> **Missing tables (please confirm whether these are in scope):**
> - **Per-event reminders:** the app stores them in `flyer_reminders_v1`; the schema has only a global `notifications_enabled`. US-05 and F10 also need device push tokens.
> - **Resume Builder:** `gpa`, `minor`, `university`, `experience`, `skills`. Only `major` and `graduation_year` exist. This blocks my #20.
> - **Perks/rewards:** `points_awarded` covers earning, but is there anything for redeeming?
>
> **Geofence:** If F7 turns out to be geofencing rather than dual authentication, events have only a text `location`, so checks would need coordinates and a radius.
>
> **Status:** All four approvals are still pending, but #13 is already closed and marked Done on the board, and this PR says it closes #13 after team approval. Can we reopen #13 until approvals are recorded?

## Line comments: needed for attendance reports and current features

**Line 284, "Active organization leaders may manage events and reports":**
> Reports need more detail here. Today's `AttendanceRecord` includes `attendeeName` and `attendeeEmail`, but email lives only in `AUTH_USERS`, not `profiles`, and this outline doesn't say what a leader may read about an attendee. How does F20's CSV export get names and emails? Options: an Edge Function that returns only attendees of the leader's own events, or a scoped RLS policy. Either way, let's write it down, including what a leader may see about students.

**Line 203, "Attendee, like, and follower counts are computed from related rows":**
> There's no likes table, so like counts can't be computed. `EventCard` has a heart button and seed events have `likes`. Do we add `event_likes` or drop likes from the product?

**Line 327, migration step 5 ("tags to their normalized destinations"):**
> `events` has no tags column or table, so tags have nowhere to go. `EventDetail` displays them today. Should we add an `event_tags` table or a `text[]` column?

**Line 336, migration step 8 ("The five records in `attendanceStore.ts`"):**
> My PR #46 stops seeding those five records for new databases, so if it merges, this step needs rewording, since the records would no longer be in the source. Browsers that already hold them keep them until their app data is cleared.

## Line comments: questions

**Line 199, `published_at`:**
> Can we spell out what happens after publishing? "Has been published" could mean the date stays when an event is later `cancelled` or `archived`, or it could be read as only while the status is `published`. I'd suggest "required once published and kept afterwards," so we don't lose when it went live. This matters for F14-03 (cancellations and unpublishing), which is mine.

**Line 175, `system_role`:**
> The code uses `student` and `org_officer` (`authService.ts`, and the role picker on Login). Can we document the mapping: officer becomes `student` plus an active leader membership? Also, how does someone become `admin`, and who activates a `pending` membership?

**Line 188, "derived from the newest valid decision":**
> F14 and the public read rule both need "is this org approved?" on every feed load. The doc promises supporting indexes on foreign keys, but finding the newest decision also needs ordering. Can we name an index on `(organization_id, decided_at DESC)` or a view for this? F14-01 is mine, so I'd like to agree on it.

**Line 197, `category`:**
> The schema adds `other`, but `EventCategory` in `mockEvents.ts` has only five values. Fine with me, since F02-01 (taxonomy) is mine, but I'd need to add it to the filters. Confirm it's intended?

**Line 153, `method` (also applies to `check_in_nonces.channel` on line 141):**
> Other text columns list allowed values but these don't. Can we list them (`qr`, `nfc`, `manual`?) and add a CHECK that `recorded_by` is required for manual check-ins? Reports will group by method.

**Line 196, `capacity`:**
> Is capacity a hard limit on RSVPs or only used for alerts (F16)? If it's a hard limit, two students can take the last spot at once unless it's enforced in a transaction.

**Line 275, foreign keys:**
> The doc doesn't specify delete behaviour. If a student deletes their account, what happens to their attendance rows, given reports and audit depend on them?

**Line 4, schema owner:**
> The backlog lists F21-01 under NJ, but this doc names Brian as schema owner. Worth correcting whichever is out of date.

---

# When you record approval

Both docs say approval must be explicit and recorded per person, and silence doesn't count. Once your questions are answered, comment "Approved, nadcaesar, [date]" and ask Brian to update your row in the table, since the file is on his branch.
