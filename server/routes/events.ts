import { randomUUID } from "node:crypto";
import type { Express } from "express";
import { z } from "zod";
import type { ApiContext, User } from "../context";
import type { Permissions } from "../permissions";
import { eventSelect } from "../queries";
import { eventFields, idSchema, imageSchema, parseEventForm } from "../validation";

// Events and their invited editors.
export const registerEventRoutes = (app: Express, { pool }: ApiContext, { eventAccess, organizationForEvent }: Permissions) => {
  app.get("/api/events", async (_req, res) => {
    const result = await pool.query(`${eventSelect} ORDER BY e.created_at DESC, e.id`, [res.locals.user.id]);
    res.json(result.rows.map(row => row.event));
  });
  app.get("/api/events/:id", async (req, res) => {
    const id = idSchema.parse(req.params.id);
    const result = await pool.query(`${eventSelect} WHERE e.id=$2`, [res.locals.user.id, id]);
    if (!result.rows[0]) return void res.status(404).json({ error: "Event not found." });
    res.json(result.rows[0].event);
  });
  // The uploaded photo behind the link that event responses carry (see eventSelect in queries.ts).
  // The link's ?v= hash changes with the photo, so the browser may keep it for a year. "private" keeps it
  // out of shared caches, because like every /api route it needs a signed-in session.
  app.get("/api/events/:id/image", async (req, res) => {
    const id = idSchema.parse(req.params.id);
    const result = await pool.query<{ image: string | null }>("SELECT payload->>'image' AS image FROM api_events WHERE id=$1", [id]);
    const image = result.rows[0]?.image ?? "";
    const comma = image.indexOf(",");
    const type = /^data:(image\/(?:png|jpeg|webp));base64$/.exec(image.slice(0, Math.max(comma, 0)))?.[1];
    if (!type) return void res.status(404).json({ error: "Image not found." });
    res.set("Cache-Control", "private, max-age=31536000, immutable");
    res.type(type).send(Buffer.from(image.slice(comma + 1), "base64"));
  });
  app.post("/api/events", async (req, res) => {
    const user: User = res.locals.user;
    if (user.role !== "org_officer") return void res.status(403).json({ error: "Only an organization officer can publish events." });
    const body = req.body ?? {};
    const { input, startsAt } = parseEventForm(body);
    if (new Date(startsAt).getTime() <= Date.now()) return void res.status(400).json({ error: "Event date and time must be in the future." });
    const image = imageSchema.parse(body.image);
    const organizationId = await organizationForEvent(user, body.organizationId);
    if (typeof organizationId !== "string") return void res.status(organizationId.status).json({ error: organizationId.error });
    const id = randomUUID();
    const event = {
      id, ...eventFields(input, image),
      attendees: 0, likes: 0, friendsGoing: [], createdAt: new Date().toISOString(), createdByUserId: user.id,
    };
    await pool.query("INSERT INTO api_events(id,created_by,starts_at,payload,organization_id) VALUES ($1,$2,$3,$4,$5)", [id, user.id, startsAt, event, organizationId]);
    const result = await pool.query(`${eventSelect} WHERE e.id=$2`, [user.id, id]);
    res.status(201).json(result.rows[0].event);
  });
  app.put("/api/events/:id", async (req, res) => {
    const user: User = res.locals.user;
    const id = idSchema.parse(req.params.id);
    const access = await eventAccess(id, user.id);
    if (!access) return void res.status(404).json({ error: "Event not found." });
    if (!access.canEdit) return void res.status(403).json({ error: "Only the event's creator or an invited editor can edit it." });
    const body = req.body ?? {};
    const { input, startsAt } = parseEventForm(body);
    if (new Date(startsAt).getTime() <= Date.now()) return void res.status(400).json({ error: "Event date and time must be in the future." });
    const image = imageSchema.parse(body.image);
    const fields: Partial<ReturnType<typeof eventFields>> = eventFields(input, image);
    // An unchanged edit form sends back the link it was given for this event's own photo. Keep the stored photo
    // instead of replacing it with a link to itself.
    if (image.startsWith(`/api/events/${id}/image`)) delete fields.image;
    const updated = await pool.query("UPDATE api_events SET starts_at=$2, payload = payload || $3::jsonb WHERE id=$1", [id, startsAt, JSON.stringify(fields)]);
    if (!updated.rowCount) return void res.status(404).json({ error: "Event not found." });
    const result = await pool.query(`${eventSelect} WHERE e.id=$2`, [user.id, id]);
    res.json(result.rows[0].event);
  });
  app.delete("/api/events/:id", async (req, res) => {
    const user: User = res.locals.user;
    const id = idSchema.parse(req.params.id);
    const access = await eventAccess(id, user.id);
    if (!access) return void res.status(404).json({ error: "Event not found." });
    if (!access.isOwner) return void res.status(403).json({ error: "Only the event's creator or a leader of its organization can delete it." });
    await pool.query("DELETE FROM api_events WHERE id=$1", [id]);
    res.sendStatus(204);
  });
  app.get("/api/events/:id/editors", async (req, res) => {
    const user: User = res.locals.user;
    const id = idSchema.parse(req.params.id);
    const access = await eventAccess(id, user.id);
    if (!access) return void res.status(404).json({ error: "Event not found." });
    if (!access.canEdit) return void res.status(403).json({ error: "Only the event's creator or an invited editor can view its editors." });
    const result = await pool.query(
      `SELECT u.id AS "userId", u.name, u.email, x.created_at AS "addedAt"
       FROM api_event_editors x JOIN api_users u ON u.id = x.user_id
       WHERE x.event_id = $1 ORDER BY x.created_at, u.id`, [id],
    );
    res.json(result.rows);
  });
  app.post("/api/events/:id/editors", async (req, res) => {
    const user: User = res.locals.user;
    const id = idSchema.parse(req.params.id);
    const access = await eventAccess(id, user.id);
    if (!access) return void res.status(404).json({ error: "Event not found." });
    if (!access.isOwner) return void res.status(403).json({ error: "Only the event's creator or a leader of its organization can invite editors." });
    const { email } = z.object({ email: z.string().trim().max(254).email() }).parse(req.body ?? {});
    // Any registered account can be invited, officer or student. The person must have signed
    // up, because access goes to an account, not to an unverified email address.
    const target = (await pool.query<{ id: string; name: string; email: string }>(
      "SELECT id, name, email FROM api_users WHERE email = $1", [email.toLowerCase()],
    )).rows[0];
    if (!target) return void res.status(404).json({ error: "No account found for that email. They need to sign up first." });
    if (target.id === user.id) return void res.status(400).json({ error: "You already own this event." });
    const added = await pool.query("INSERT INTO api_event_editors(event_id,user_id,added_by) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING", [id, target.id, user.id]);
    res.status(added.rowCount ? 201 : 200).json({ userId: target.id, name: target.name, email: target.email });
  });
  app.delete("/api/events/:id/editors/:userId", async (req, res) => {
    const user: User = res.locals.user;
    const id = idSchema.parse(req.params.id);
    const editorId = idSchema.parse(req.params.userId);
    const access = await eventAccess(id, user.id);
    if (!access) return void res.status(404).json({ error: "Event not found." });
    if (!access.isOwner && editorId !== user.id) return void res.status(403).json({ error: "Only the event's creator or a leader of its organization can remove other editors." });
    await pool.query("DELETE FROM api_event_editors WHERE event_id=$1 AND user_id=$2", [id, editorId]);
    res.sendStatus(204);
  });
};
