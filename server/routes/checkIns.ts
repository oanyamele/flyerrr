import { randomUUID } from "node:crypto";
import type { Express } from "express";
import { z } from "zod";
import { CHECK_IN_TTL_SECONDS, readCheckInToken, signCheckInToken } from "../checkIn";
import { digest, type ApiContext, type User } from "../context";
import { Rejected } from "../errors";
import type { Permissions } from "../permissions";
import { idSchema } from "../validation";

// Points a check-in earns when its event does not set checkInPoints. Matches pointsForEvent in src/data/appDatabase.ts.
const DEFAULT_CHECK_IN_POINTS = 10;

// Check-in. A signed-in person asks for a short-lived code for an event, and shows it as a
// QR code. An officer who manages the event submits it from their own device. The code is
// signed with a secret only the server holds, expires 2 minutes after the server issues it,
// and works once. Expiry and single use are decided by the database, not by any device clock.
export const registerCheckInRoutes = (app: Express, { pool, transaction, checkInSecret }: ApiContext, { eventAccess }: Permissions) => {
  app.post("/api/events/:id/check-in-tokens", async (req, res) => {
    const user: User = res.locals.user;
    const id = idSchema.parse(req.params.id);
    if (!(await pool.query("SELECT 1 FROM api_events WHERE id = $1", [id])).rowCount) return void res.status(404).json({ error: "Event not found." });
    const nonce = randomUUID();
    const expiresAt = Number((await pool.query<{ expires: string }>("SELECT floor(extract(epoch FROM now()))::bigint + $1 AS expires", [CHECK_IN_TTL_SECONDS])).rows[0].expires);
    const token = signCheckInToken(checkInSecret, { nonce, eventId: id, userId: user.id, expiresAt });
    // One live code per person and event: asking again replaces the previous one. Old unused codes are cleaned up here.
    await pool.query("DELETE FROM api_check_in_nonces WHERE consumed_at IS NULL AND ((event_id = $1 AND user_id = $2) OR expires_at < now() - interval '1 day')", [id, user.id]);
    await pool.query("INSERT INTO api_check_in_nonces(id,event_id,user_id,token_digest,expires_at) VALUES ($1,$2,$3,$4,to_timestamp($5))", [nonce, id, user.id, digest(token), expiresAt]);
    res.status(201).json({ token, expiresAt: new Date(expiresAt * 1000).toISOString() });
  });
  app.post("/api/events/:id/check-ins", async (req, res) => {
    const user: User = res.locals.user;
    const id = idSchema.parse(req.params.id);
    const access = await eventAccess(id, user.id);
    if (!access) return void res.status(404).json({ error: "Event not found." });
    if (!access.canEdit) return void res.status(403).json({ error: "Only the event's owner, an invited editor or a leader of its organization can check people in." });
    const { token } = z.object({ token: z.string().min(1).max(600) }).parse(req.body ?? {});
    const read = readCheckInToken(checkInSecret, token);
    if (!read.ok) return void res.status(400).json({ error: "This is not a valid check-in code.", code: "invalid" });
    const { claims } = read;
    if (claims.eventId !== id) return void res.status(400).json({ error: "This code is for a different event.", code: "wrong_event" });
    if (claims.expiresAt * 1000 <= Date.now()) return void res.status(410).json({ error: "This code has expired. Ask the student to refresh it.", code: "expired" });
    try {
      const checkedInAt = await transaction(async db => {
        const consumed = await db.query<{ user_id: string }>(
          `UPDATE api_check_in_nonces SET consumed_at = now(), consumed_by = $3
           WHERE id = $1 AND token_digest = $2 AND event_id = $4 AND consumed_at IS NULL AND expires_at > now() RETURNING user_id`,
          [claims.nonce, digest(token), user.id, id],
        );
        if (!consumed.rowCount || consumed.rows[0].user_id !== claims.userId) {
          const known = (await db.query<{ consumed_at: Date | null }>("SELECT consumed_at FROM api_check_in_nonces WHERE id = $1 AND token_digest = $2", [claims.nonce, digest(token)])).rows[0];
          if (known?.consumed_at) {
            const earlier = (await db.query<{ checked_in_at: Date }>("SELECT checked_in_at FROM api_attendance WHERE nonce_id = $1", [claims.nonce])).rows[0];
            throw new Rejected(409, { error: "This code was already used.", code: "already_used", checkedInAt: earlier?.checked_in_at });
          }
          throw new Rejected(410, { error: "This code is no longer valid. Ask the student to refresh it.", code: "expired" });
        }
        const inserted = await db.query<{ checked_in_at: Date }>(
          `INSERT INTO api_attendance(id,event_id,user_id,nonce_id,checked_in_by) VALUES ($1,$2,$3,$4,$5)
           ON CONFLICT (event_id, user_id) DO NOTHING RETURNING checked_in_at`,
          [randomUUID(), id, claims.userId, claims.nonce, user.id],
        );
        if (!inserted.rowCount) {
          const earlier = (await db.query<{ checked_in_at: Date }>("SELECT checked_in_at FROM api_attendance WHERE event_id = $1 AND user_id = $2", [id, claims.userId])).rows[0];
          throw new Rejected(409, { error: "This person is already checked in.", code: "already_checked_in", checkedInAt: earlier?.checked_in_at });
        }
        return inserted.rows[0].checked_in_at;
      });
      const attendee = (await pool.query<{ userId: string; name: string; email: string }>(`SELECT id AS "userId", name, email FROM api_users WHERE id = $1`, [claims.userId])).rows[0];
      res.status(201).json({ attendee, checkedInAt });
    } catch (error) {
      if (error instanceof Rejected) return void res.status(error.status).json(error.body);
      throw error;
    }
  });
  app.get("/api/events/:id/attendance", async (req, res) => {
    const user: User = res.locals.user;
    const id = idSchema.parse(req.params.id);
    const access = await eventAccess(id, user.id);
    if (!access) return void res.status(404).json({ error: "Event not found." });
    if (!access.canEdit) return void res.status(403).json({ error: "Only the event's owner, an invited editor or a leader of its organization can see who checked in." });
    const result = await pool.query(
      `SELECT a.user_id AS "userId", u.name, u.email, a.checked_in_at AS "checkedInAt", a.checked_in_by AS "checkedInBy"
       FROM api_attendance a JOIN api_users u ON u.id = a.user_id WHERE a.event_id = $1 ORDER BY a.checked_in_at, a.user_id`, [id],
    );
    res.json(result.rows);
  });
  // Attendance in the shape the client's AttendanceRecord uses, with the points each check-in earned.
  // Points are not stored: they are read from the event when asked for, so the rule lives in one place.
  // An event earns its own checkInPoints if it has a whole number there, and DEFAULT_CHECK_IN_POINTS otherwise,
  // the same rule the offline mode uses.
  const attendanceSelect = `SELECT a.id, a.event_id AS "eventId", e.payload->>'title' AS "eventTitle",
      o.id AS "orgId", o.name AS "orgName", a.user_id AS "attendeeId", u.name AS "attendeeName", u.email AS "attendeeEmail",
      a.checked_in_at AS "checkedInAt",
      CASE WHEN jsonb_typeof(e.payload->'checkInPoints') = 'number' AND (e.payload->>'checkInPoints') ~ '^[0-9]{1,4}$'
           THEN (e.payload->>'checkInPoints')::int ELSE ${DEFAULT_CHECK_IN_POINTS} END AS "pointsAwarded"
    FROM api_attendance a
    JOIN api_events e ON e.id = a.event_id
    JOIN api_organizations o ON o.id = e.organization_id
    JOIN api_users u ON u.id = a.user_id`;
  // The signed-in person's own check-ins, newest first. Feeds History, Rewards, Profile and the Resume Builder.
  app.get("/api/me/attendance", async (_req, res) => {
    const user: User = res.locals.user;
    const result = await pool.query(`${attendanceSelect} WHERE a.user_id = $1 ORDER BY a.checked_in_at DESC, a.id`, [user.id]);
    res.json(result.rows);
  });
  // Every check-in at events the caller manages, newest first: events they created, events they were
  // invited to edit, and events of organizations they lead. The same people who can see one event's list.
  app.get("/api/attendance", async (_req, res) => {
    const user: User = res.locals.user;
    const result = await pool.query(
      `${attendanceSelect}
       WHERE e.created_by = $1
          OR EXISTS (SELECT 1 FROM api_event_editors x WHERE x.event_id = e.id AND x.user_id = $1)
          OR EXISTS (SELECT 1 FROM api_organization_members m WHERE m.organization_id = e.organization_id AND m.user_id = $1 AND m.role = 'leader')
       ORDER BY a.checked_in_at DESC, a.id`, [user.id],
    );
    res.json(result.rows);
  });
};
