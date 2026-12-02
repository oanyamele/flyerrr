import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import type { Server } from "node:http";
import { Pool } from "pg";
import { z } from "zod";
import { createApi } from "./app";
import { migrate } from "./database";
import { signCheckInToken } from "./checkIn";

const databaseUrl = process.env.TEST_DATABASE_URL;
if (!databaseUrl) throw new Error("TEST_DATABASE_URL is required. Use a local test database.");
const schema = `bookmarks_test_${randomUUID().replaceAll("-", "")}`;
const admin = new Pool({ connectionString: databaseUrl });
const pool = new Pool({ connectionString: databaseUrl, options: `-c search_path=${schema}` });
const origin = "http://localhost:8080";
const checkInSecret = "api-test-check-in-secret-0123456789abcdef";
let server: Server;
let base: string;
const sessionSchema = z.object({ userId: z.string(), role: z.string(), isLoggedIn: z.boolean() });
const eventSchema = z.object({ id: z.string(), title: z.string(), saved: z.boolean() });
const orgSchema = z.object({ id: z.string(), name: z.string(), handle: z.string(), myRole: z.string().nullable() });
const orgEventSchema = z.object({ id: z.string(), org: z.object({ id: z.string(), name: z.string(), handle: z.string() }) });
const eventsFrom = async (response: Response) => z.array(eventSchema).parse(await response.json());

const start = async () => {
  const app = await createApi(pool, { origin, secureCookies: false, checkInSecret });
  server = app.listen(0, "127.0.0.1");
  await new Promise<void>(resolve => server.once("listening", resolve));
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("No server address");
  base = `http://127.0.0.1:${address.port}`;
};
const stop = async () => {
  server.closeAllConnections();
  await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
};
const request = (path: string, cookie = "", method = "GET", body?: unknown, requestOrigin = origin) => fetch(`${base}/api${path}`, {
  method, headers: { "Content-Type": "application/json", Origin: requestOrigin, Cookie: cookie },
  body: body === undefined ? undefined : JSON.stringify(body),
});
const register = async (email: string) => {
  const res = await request("/auth/register", "", "POST", { email, name: "Test Student", password: "GoodPassword123", role: "org_officer" });
  assert.equal(res.status, 200);
  const user = sessionSchema.parse(await res.json());
  const cookie = res.headers.get("set-cookie")!;
  assert.match(cookie, /HttpOnly/);
  assert.match(cookie, /SameSite=Lax/);
  assert.equal(user.role, "student");
  assert.equal("password" in user, false);
  return { cookie: cookie.split(";")[0], user };
};
const eventBody = () => {
  const date = new Date(Date.now() + 7 * 86400_000).toISOString().slice(0, 10);
  return { title: "Officer-created search target", description: "A real event persisted in PostgreSQL.", category: "career", date, time: "12:00", startsAt: `${date}T12:00:00Z`, timezone: "UTC", location: "Campus Center", capacity: 20, tags: ["unique-search"], image: "/placeholder.svg" };
};

describe("PostgreSQL bookmark API", () => {
  before(async () => {
    await admin.query(`CREATE SCHEMA ${schema}`);
    await migrate(pool);
    await migrate(pool); // Applying the migration twice must preserve existing tables.
    await start();
  });
  after(async () => {
    if (server) await stop();
    await pool.end();
    await admin.query(`DROP SCHEMA ${schema} CASCADE`);
    await admin.end();
  });

  it("validates shared auth fields and rejects cross-origin credential writes", async () => {
    assert.equal((await request("/auth/register", "", "POST", { name: "Test", email: "test@gmail.com", password: "weak" })).status, 400);
    assert.equal((await request("/auth/login", "", "POST", { email: "test@howard.edu", password: "weak" }, "https://other.example")).status, 403);
    assert.equal((await request("/bookmarks")).status, 401);
    assert.equal((await request("/events", 'flyerrr_auth={"isLoggedIn":true,"role":"org_officer"}')).status, 401);
  });

  it("accepts student addresses on bison.howard.edu and rejects look-alike domains", async () => {
    const student = await register("bison-student@bison.howard.edu");
    assert.equal(student.user.role, "student");
    const login = await request("/auth/login", "", "POST", { email: "Bison-Student@BISON.HOWARD.EDU", password: "GoodPassword123" });
    assert.equal(login.status, 200);
    const lookalike = await request("/auth/register", "", "POST", { email: "x@howard.edu.example.com", name: "Test Student", password: "GoodPassword123" });
    assert.equal(lookalike.status, 400);
  });

  it("publishes to shared data, persists saves across restart, and isolates accounts", async () => {
    const alice = await register("alice@howard.edu");
    const bob = await register("bob@howard.edu");
    const officer = await register("officer@howard.edu");
    assert.equal((await request("/events", alice.cookie, "POST", { ...eventBody(), creatorRole: "org_officer", creatorUserId: officer.user.userId })).status, 403);
    await pool.query("UPDATE api_users SET role='org_officer' WHERE id=$1", [officer.user.userId]);
    assert.equal((await request("/events", officer.cookie, "POST", { ...eventBody(), capacity: 0 })).status, 400);
    assert.equal((await request("/events", officer.cookie, "POST", { ...eventBody(), startsAt: "2020-01-01T00:00:00Z" })).status, 400);
    const created = await request("/events", officer.cookie, "POST", eventBody());
    assert.equal(created.status, 201);
    const event = eventSchema.parse(await created.json());
    const feed = await eventsFrom(await request("/events", alice.cookie));
    assert.equal(feed[0].title, "Officer-created search target");
    assert.equal(feed[0].saved, false);
    const path = `/bookmarks/${event.id}`;
    assert.equal((await request(path, alice.cookie, "PUT")).status, 204);
    assert.equal((await request(path, alice.cookie, "PUT")).status, 204);
    assert.equal((await pool.query("SELECT count(*) FROM api_event_saves WHERE user_id=$1", [alice.user.userId])).rows[0].count, "1");
    assert.equal((await eventsFrom(await request("/bookmarks", alice.cookie)))[0].id, event.id);
    assert.deepEqual(await (await request("/bookmarks", bob.cookie)).json(), []);
    assert.equal(eventSchema.parse(await (await request(`/events/${event.id}`, bob.cookie)).json()).saved, false);
    // Supplying another user's identifier cannot delete that user's bookmark.
    assert.equal((await request(path, bob.cookie, "DELETE", { userId: alice.user.userId })).status, 204);
    assert.equal((await eventsFrom(await request("/bookmarks", alice.cookie))).length, 1);
    await stop();
    await start();
    assert.equal((await eventsFrom(await request("/bookmarks", alice.cookie)))[0].id, event.id);
    assert.equal((await request(path, alice.cookie, "DELETE")).status, 204);
    assert.equal((await request(path, alice.cookie, "DELETE")).status, 204);
    assert.deepEqual(await (await request("/bookmarks", alice.cookie)).json(), []);
    assert.equal((await request("/bookmarks/invalid", alice.cookie, "PUT")).status, 400);
    assert.equal((await request(`/bookmarks/${randomUUID()}`, alice.cookie, "PUT")).status, 404);
    const stored = (await pool.query("SELECT password_hash FROM api_users WHERE id=$1", [alice.user.userId])).rows[0].password_hash;
    assert.match(stored, /^\$argon2id\$/);
    assert.equal((await request("/auth/logout", alice.cookie, "POST")).status, 204);
    assert.equal((await request("/bookmarks", alice.cookie)).status, 401);
    const login = await request("/auth/login", "", "POST", { email: "ALICE@HOWARD.EDU", password: "GoodPassword123" });
    assert.equal(login.status, 200);
    const cookie = login.headers.get("set-cookie")!.split(";")[0];
    await pool.query("UPDATE api_sessions SET expires_at=now()-interval '1 second' WHERE user_id=$1", [alice.user.userId]);
    assert.equal((await request("/bookmarks", cookie)).status, 401);
  });

  it("lets the creator edit, delete, and invite other accounts to edit an event", async () => {
    const owner = await register("owner@howard.edu");
    const editor = await register("editor@howard.edu");
    const other = await register("other-officer@howard.edu");
    const student = await register("plain-student@howard.edu");
    await pool.query("UPDATE api_users SET role='org_officer' WHERE id = ANY($1::uuid[])", [[owner.user.userId, editor.user.userId, other.user.userId]]);
    const created = eventSchema.parse(await (await request("/events", owner.cookie, "POST", eventBody())).json());
    const path = `/events/${created.id}`;
    const edited = { ...eventBody(), title: "Edited by the creator" };

    // Students and uninvited officers cannot edit; bad input and unknown events are rejected.
    assert.equal((await request(path, student.cookie, "PUT", edited)).status, 403);
    assert.equal((await request(path, other.cookie, "PUT", edited)).status, 403);
    assert.equal((await request(`/events/${randomUUID()}`, owner.cookie, "PUT", edited)).status, 404);
    assert.equal((await request("/events/not-a-uuid", owner.cookie, "PUT", edited)).status, 400);
    assert.equal((await request(path, owner.cookie, "PUT", { ...edited, capacity: 0 })).status, 400);

    // The creator edits; a request body cannot reassign ownership.
    const updated = await request(path, owner.cookie, "PUT", { ...edited, createdByUserId: other.user.userId });
    assert.equal(updated.status, 200);
    const updatedEvent = z.object({ title: z.string(), createdByUserId: z.string() }).parse(await updated.json());
    assert.equal(updatedEvent.title, "Edited by the creator");
    assert.equal(updatedEvent.createdByUserId, owner.user.userId);
    assert.equal(eventSchema.parse(await (await request(path, student.cookie)).json()).title, "Edited by the creator");

    // Only the creator can invite, and the invited person must already have an account.
    const editors = `${path}/editors`;
    assert.equal((await request(editors, other.cookie, "POST", { email: "editor@howard.edu" })).status, 403);
    assert.equal((await request(editors, owner.cookie, "POST", { email: "nobody@howard.edu" })).status, 404);
    assert.equal((await request(editors, owner.cookie, "POST", { email: "owner@howard.edu" })).status, 400);
    assert.equal((await request(editors, owner.cookie, "POST", { email: "not an email" })).status, 400);
    assert.equal((await request(editors, owner.cookie, "POST", { email: "EDITOR@howard.edu" })).status, 201);
    assert.equal((await request(editors, owner.cookie, "POST", { email: "editor@howard.edu" })).status, 200);

    // Any registered account can be invited, including a plain student account.
    assert.equal((await request(editors, owner.cookie, "POST", { email: "plain-student@howard.edu" })).status, 201);
    const byStudent = await request(path, student.cookie, "PUT", { ...eventBody(), title: "Edited by an invited student" });
    assert.equal(byStudent.status, 200);
    assert.equal(eventSchema.parse(await byStudent.json()).title, "Edited by an invited student");
    assert.equal((await request(editors, student.cookie, "POST", { email: "other-officer@howard.edu" })).status, 403);

    // An invited editor can edit and see the editors, but cannot delete, invite, or remove others.
    const second = await request(path, editor.cookie, "PUT", { ...eventBody(), title: "Edited by an invited officer" });
    assert.equal(second.status, 200);
    assert.equal(eventSchema.parse(await second.json()).title, "Edited by an invited officer");
    assert.equal((await request(path, editor.cookie, "DELETE")).status, 403);
    assert.equal((await request(editors, editor.cookie, "POST", { email: "other-officer@howard.edu" })).status, 403);
    assert.equal((await request(`${editors}/${other.user.userId}`, editor.cookie, "DELETE")).status, 403);
    const listed = z.array(z.object({ userId: z.string(), email: z.string() })).parse(await (await request(editors, editor.cookie)).json());
    assert.deepEqual(listed.map(item => item.email).sort(), ["editor@howard.edu", "plain-student@howard.edu"]);
    assert.equal((await request(editors, other.cookie)).status, 403);

    // The creator can remove an editor, and an editor can leave on their own.
    assert.equal((await request(`${editors}/${editor.user.userId}`, owner.cookie, "DELETE")).status, 204);
    assert.equal((await request(path, editor.cookie, "PUT", edited)).status, 403);
    assert.equal((await request(editors, owner.cookie, "POST", { email: "editor@howard.edu" })).status, 201);
    assert.equal((await request(`${editors}/${editor.user.userId}`, editor.cookie, "DELETE")).status, 204);
    assert.equal((await request(path, editor.cookie, "PUT", edited)).status, 403);
    assert.equal((await request(`${editors}/${student.user.userId}`, student.cookie, "DELETE")).status, 204);
    assert.equal((await request(path, student.cookie, "PUT", edited)).status, 403);

    // Only the creator can delete, and deleting removes saves and editors with the event.
    assert.equal((await request(editors, owner.cookie, "POST", { email: "editor@howard.edu" })).status, 201);
    assert.equal((await request(`/bookmarks/${created.id}`, student.cookie, "PUT")).status, 204);
    assert.equal((await request(path, other.cookie, "DELETE")).status, 403);
    assert.equal((await request(path, student.cookie, "DELETE")).status, 403);
    assert.equal((await request(path, owner.cookie, "DELETE")).status, 204);
    assert.equal((await request(path, owner.cookie)).status, 404);
    assert.equal((await request(path, owner.cookie, "DELETE")).status, 404);
    assert.equal((await pool.query("SELECT count(*) FROM api_event_saves WHERE event_id=$1", [created.id])).rows[0].count, "0");
    assert.equal((await pool.query("SELECT count(*) FROM api_event_editors WHERE event_id=$1", [created.id])).rows[0].count, "0");
  });

  it("ties every event to an organization and lets leaders manage it", async () => {
    const lead = await register("lead@howard.edu");
    const second = await register("second-officer@howard.edu");
    const student = await register("org-student@howard.edu");
    const outsider = await register("outsider@howard.edu");
    await pool.query("UPDATE api_users SET role='org_officer' WHERE id = ANY($1::uuid[])", [[lead.user.userId, second.user.userId, outsider.user.userId]]);
    const publish = (cookie: string, extra: object = {}) => request("/events", cookie, "POST", { ...eventBody(), ...extra });

    // With no organization named, an officer who leads none gets a default one, then reuses it.
    const first = orgEventSchema.parse(await (await publish(lead.cookie)).json());
    assert.equal(first.org.name, "Test Student Org");
    assert.match(first.org.handle, /^@teststudent_[0-9a-f]{6}$/);
    assert.equal(orgEventSchema.parse(await (await publish(lead.cookie)).json()).org.id, first.org.id);
    const mine = z.array(orgSchema).parse(await (await request("/organizations", lead.cookie)).json());
    assert.deepEqual(mine.map(org => [org.id, org.myRole]), [[first.org.id, "leader"]]);
    assert.deepEqual(z.array(orgSchema).parse(await (await request("/organizations", student.cookie)).json()), []);

    // Creating organizations: officers only, valid and unique handles.
    const body = { name: "Debate Club", handle: "debate_club" };
    assert.equal((await request("/organizations", student.cookie, "POST", body)).status, 403);
    assert.equal((await request("/organizations", lead.cookie, "POST", { ...body, handle: "no spaces" })).status, 400);
    const debate = await request("/organizations", lead.cookie, "POST", body);
    assert.equal(debate.status, 201);
    const club = orgSchema.parse(await debate.json());
    assert.equal(club.handle, "@debate_club");
    assert.equal(club.myRole, "leader");
    assert.equal((await request("/organizations", outsider.cookie, "POST", { name: "Copycat", handle: "@DEBATE_CLUB" })).status, 409);
    assert.equal(orgSchema.parse(await (await request(`/organizations/${club.id}`, outsider.cookie)).json()).myRole, null);
    assert.equal((await request(`/organizations/${randomUUID()}`, lead.cookie)).status, 404);

    // Leading two organizations means choosing one; naming one you do not lead is refused.
    assert.equal((await publish(lead.cookie)).status, 400);
    const chosen = orgEventSchema.parse(await (await publish(lead.cookie, { organizationId: club.id })).json());
    assert.equal(chosen.org.handle, "@debate_club");
    assert.equal((await publish(outsider.cookie, { organizationId: club.id })).status, 403);
    assert.equal((await publish(outsider.cookie, { organizationId: randomUUID() })).status, 403);
    assert.equal((await publish(lead.cookie, { organizationId: "not-a-uuid" })).status, 400);
    assert.equal(orgEventSchema.parse(await (await request(`/events/${chosen.id}`, student.cookie)).json()).org.id, club.id);

    // Members: any registered account can be added; only leaders add, remove or promote.
    const members = `/organizations/${club.id}/members`;
    assert.equal((await request(members, lead.cookie, "POST", { email: "nobody@howard.edu" })).status, 404);
    assert.equal((await request(members, lead.cookie, "POST", { email: "org-student@howard.edu" })).status, 201);
    assert.equal((await request(members, lead.cookie, "POST", { email: "second-officer@howard.edu" })).status, 201);
    assert.equal((await request(members, lead.cookie, "POST", { email: "second-officer@howard.edu" })).status, 200);
    assert.equal(orgSchema.parse(await (await request(`/organizations/${club.id}`, student.cookie)).json()).myRole, "member");
    assert.equal((await request(members, student.cookie, "POST", { email: "outsider@howard.edu" })).status, 403);
    assert.equal((await request(members, outsider.cookie, "POST", { email: "outsider@howard.edu" })).status, 404);
    assert.equal((await request(members, outsider.cookie)).status, 403);
    const listed = z.array(z.object({ email: z.string(), role: z.string() })).parse(await (await request(members, student.cookie)).json());
    assert.deepEqual(listed.map(m => [m.email, m.role]).sort(), [["lead@howard.edu", "leader"], ["org-student@howard.edu", "member"], ["second-officer@howard.edu", "member"]]);

    // A plain member cannot publish or manage events for the organization.
    assert.equal((await publish(second.cookie, { organizationId: club.id })).status, 403);
    assert.equal((await request(`/events/${chosen.id}`, second.cookie, "PUT", eventBody())).status, 403);
    assert.equal((await request(`/events/${chosen.id}/editors`, second.cookie, "POST", { email: "outsider@howard.edu" })).status, 403);

    // A leader of the organization manages its events even though someone else created them.
    assert.equal((await request(members, lead.cookie, "POST", { email: "second-officer@howard.edu", role: "leader" })).status, 200);
    assert.equal((await publish(second.cookie, { organizationId: club.id })).status, 201);
    assert.equal((await request(`/events/${chosen.id}`, second.cookie, "PUT", { ...eventBody(), title: "Edited by a leader" })).status, 200);
    assert.equal((await request(`/events/${chosen.id}/editors`, second.cookie, "POST", { email: "outsider@howard.edu" })).status, 201);
    assert.equal((await request(`/events/${chosen.id}`, student.cookie, "PUT", eventBody())).status, 403);
    assert.equal((await request(`/events/${chosen.id}`, second.cookie, "DELETE")).status, 204);

    // Removing members: leaders remove anyone, members only themselves, and one leader must remain.
    assert.equal((await request(`${members}/${lead.user.userId}`, student.cookie, "DELETE")).status, 403);
    assert.equal((await request(`${members}/${student.user.userId}`, student.cookie, "DELETE")).status, 204);
    assert.equal((await request(`/organizations/${club.id}`, student.cookie)).status, 200);
    assert.equal((await request(members, student.cookie)).status, 403);
    assert.equal((await request(members, lead.cookie, "POST", { email: "second-officer@howard.edu", role: "member" })).status, 200);
    assert.equal((await request(members, lead.cookie, "POST", { email: "lead@howard.edu", role: "member" })).status, 409);
    assert.equal((await request(`${members}/${lead.user.userId}`, lead.cookie, "DELETE")).status, 409);
    assert.equal((await request(members, lead.cookie, "POST", { email: "second-officer@howard.edu", role: "leader" })).status, 200);
    assert.equal((await request(`${members}/${lead.user.userId}`, lead.cookie, "DELETE")).status, 204);
    assert.equal((await request(members, lead.cookie)).status, 403);
  });

  it("lets a leader rename and delete an organization", async () => {
    const lead = await register("crud-lead@howard.edu");
    const member = await register("crud-member@howard.edu");
    const stranger = await register("crud-stranger@howard.edu");
    await pool.query("UPDATE api_users SET role='org_officer' WHERE id=$1", [lead.user.userId]);
    const created = orgSchema.parse(await (await request("/organizations", lead.cookie, "POST", { name: "Chess Club", handle: "chess_club" })).json());
    const other = orgSchema.parse(await (await request("/organizations", lead.cookie, "POST", { name: "Go Club", handle: "go_club" })).json());
    const path = `/organizations/${created.id}`;
    assert.equal((await request(`/organizations/${created.id}/members`, lead.cookie, "POST", { email: "crud-member@howard.edu" })).status, 201);

    // Only a leader can edit; a non-member cannot even tell that it exists.
    assert.equal((await request(path, member.cookie, "PUT", { name: "Hijacked" })).status, 403);
    assert.equal((await request(path, stranger.cookie, "PUT", { name: "Hijacked" })).status, 404);
    assert.equal((await request(path, lead.cookie, "PUT", {})).status, 400);
    assert.equal((await request(path, lead.cookie, "PUT", { name: "x" })).status, 400);
    assert.equal((await request(path, lead.cookie, "PUT", { handle: "bad handle" })).status, 400);

    const renamed = orgSchema.parse(await (await request(path, lead.cookie, "PUT", { name: "Chess and Strategy Club" })).json());
    assert.deepEqual([renamed.id, renamed.name, renamed.handle, renamed.myRole], [created.id, "Chess and Strategy Club", "@chess_club", "leader"]);
    const rehandled = orgSchema.parse(await (await request(path, lead.cookie, "PUT", { handle: "@Chess_HQ" })).json());
    assert.deepEqual([rehandled.name, rehandled.handle], ["Chess and Strategy Club", "@Chess_HQ"]);
    assert.equal((await request(path, lead.cookie, "PUT", { handle: "GO_CLUB" })).status, 409);
    assert.equal(orgSchema.parse(await (await request(path, member.cookie)).json()).name, "Chess and Strategy Club");

    // An organization with events cannot be deleted; once they are gone, only a leader can delete it.
    const event = orgEventSchema.parse(await (await request("/events", lead.cookie, "POST", { ...eventBody(), organizationId: created.id })).json());
    assert.equal((await request(path, lead.cookie, "DELETE")).status, 409);
    assert.equal((await request(`/events/${event.id}`, lead.cookie, "DELETE")).status, 204);
    assert.equal((await request(path, member.cookie, "DELETE")).status, 403);
    assert.equal((await request(path, stranger.cookie, "DELETE")).status, 404);
    assert.equal((await request(path, lead.cookie, "DELETE")).status, 204);
    assert.equal((await request(path, lead.cookie)).status, 404);
    assert.equal((await request(path, lead.cookie, "DELETE")).status, 404);
    assert.equal((await pool.query("SELECT count(*) FROM api_organization_members WHERE organization_id=$1", [created.id])).rows[0].count, "0");
    assert.equal((await request(`/organizations/${other.id}`, lead.cookie)).status, 200);
  });

  it("issues signed single-use check-in codes that an officer on another device can redeem", async () => {
    const owner = await register("checkin-owner@howard.edu");
    const editor = await register("checkin-editor@howard.edu");
    const outsider = await register("checkin-outsider@howard.edu");
    const maya = await register("maya@bison.howard.edu");
    const jordan = await register("jordan@bison.howard.edu");
    await pool.query("UPDATE api_users SET role='org_officer' WHERE id = ANY($1::uuid[])", [[owner.user.userId, editor.user.userId, outsider.user.userId]]);
    const event = orgEventSchema.parse(await (await request("/events", owner.cookie, "POST", eventBody())).json());
    const other = orgEventSchema.parse(await (await request("/events", owner.cookie, "POST", eventBody())).json());
    assert.equal((await request(`/events/${event.id}/editors`, owner.cookie, "POST", { email: "checkin-editor@howard.edu" })).status, 201);
    const tokenSchema = z.object({ token: z.string(), expiresAt: z.string() });
    const issue = async (cookie: string, eventId = event.id) => tokenSchema.parse(await (await request(`/events/${eventId}/check-in-tokens`, cookie, "POST")).json());
    const submit = (cookie: string, token: unknown, eventId = event.id) => request(`/events/${eventId}/check-ins`, cookie, "POST", { token });
    const failure = z.object({ error: z.string(), code: z.string().optional(), checkedInAt: z.string().optional() });

    // The server issues a code that expires about two minutes later, and only for events that exist.
    const first = await issue(maya.cookie);
    const lifetime = new Date(first.expiresAt).getTime() - Date.now();
    assert.ok(lifetime > 100_000 && lifetime <= 125_000, `unexpected lifetime ${lifetime}`);
    assert.equal((await request(`/events/${randomUUID()}/check-in-tokens`, maya.cookie, "POST")).status, 404);
    assert.equal((await request(`/events/${event.id}/check-in-tokens`, "", "POST")).status, 401);
    assert.equal((await pool.query("SELECT token_digest FROM api_check_in_nonces WHERE token_digest = $1", [first.token])).rowCount, 0, "the code itself must not be stored");

    // Only people who manage the event can redeem a code. A student cannot check themself in.
    assert.equal((await submit(maya.cookie, first.token)).status, 403);
    assert.equal((await submit(outsider.cookie, first.token)).status, 403);
    assert.equal((await request(`/events/${event.id}/attendance`, maya.cookie)).status, 403);

    // A forged or altered code is rejected, and a rejected attempt does not use the code up.
    const [body, signature] = first.token.split(".");
    const claims = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as Record<string, unknown>;
    const reencode = (change: object) => `${Buffer.from(JSON.stringify({ ...claims, ...change })).toString("base64url")}.${signature}`;
    const forgeries = [
      reencode({ u: jordan.user.userId }), reencode({ x: Math.floor(Date.now() / 1000) + 86_400 }), reencode({ e: other.id }),
      `${body}.${signature[0] === "A" ? "B" : "A"}${signature.slice(1)}`, "not-a-code", `${body}.`,
      signCheckInToken("some-other-secret-that-is-long-enough-123", { nonce: randomUUID(), eventId: event.id, userId: jordan.user.userId, expiresAt: Math.floor(Date.now() / 1000) + 60 }),
    ];
    for (const forged of forgeries) {
      const refused = await submit(owner.cookie, forged);
      assert.equal(refused.status, 400, forged);
      assert.equal(failure.parse(await refused.json()).code, "invalid");
    }
    assert.equal((await request(`/events/${event.id}/check-ins`, owner.cookie, "POST", {})).status, 400);

    // A code for one event does not work at another.
    const wrongEvent = await submit(owner.cookie, first.token, other.id);
    assert.equal(wrongEvent.status, 400);
    assert.equal(failure.parse(await wrongEvent.json()).code, "wrong_event");

    // Maya is on her device, the owner is on theirs: redeeming works, then the code is dead.
    const done = z.object({ attendee: z.object({ userId: z.string(), email: z.string() }), checkedInAt: z.string() }).parse(await (await submit(owner.cookie, first.token)).json());
    assert.equal(done.attendee.userId, maya.user.userId);
    assert.equal(done.attendee.email, "maya@bison.howard.edu");
    const replay = await submit(owner.cookie, first.token);
    assert.equal(replay.status, 409);
    assert.deepEqual([failure.parse(await replay.json()).code], ["already_used"]);
    assert.equal((await submit(editor.cookie, first.token)).status, 409);
    const attendance = z.array(z.object({ userId: z.string(), checkedInBy: z.string() })).parse(await (await request(`/events/${event.id}/attendance`, editor.cookie)).json());
    assert.deepEqual(attendance.map(row => [row.userId, row.checkedInBy]), [[maya.user.userId, owner.user.userId]]);

    // Maya cannot be checked in twice, and the second code stays unused.
    const again = await issue(maya.cookie);
    const duplicate = await submit(editor.cookie, again.token);
    assert.equal(duplicate.status, 409);
    const duplicateBody = failure.parse(await duplicate.json());
    assert.equal(duplicateBody.code, "already_checked_in");
    assert.equal(duplicateBody.checkedInAt, done.checkedInAt);
    assert.equal((await pool.query("SELECT consumed_at FROM api_check_in_nonces WHERE token_digest = $1", [createHash("sha256").update(again.token).digest("hex")])).rows[0].consumed_at, null);

    // Expiry is judged by the server. A code the database says has expired is refused, and so is a signed one whose expiry has passed.
    const stale = await issue(jordan.cookie);
    await pool.query("UPDATE api_check_in_nonces SET expires_at = now() - interval '1 second' WHERE token_digest = $1", [createHash("sha256").update(stale.token).digest("hex")]);
    const expired = await submit(owner.cookie, stale.token);
    assert.equal(expired.status, 410);
    assert.equal(failure.parse(await expired.json()).code, "expired");
    const past = signCheckInToken(checkInSecret, { nonce: randomUUID(), eventId: event.id, userId: jordan.user.userId, expiresAt: Math.floor(Date.now() / 1000) - 5 });
    assert.equal((await submit(owner.cookie, past)).status, 410);
    // A correctly signed code that the server never issued is refused too.
    const unissued = signCheckInToken(checkInSecret, { nonce: randomUUID(), eventId: event.id, userId: jordan.user.userId, expiresAt: Math.floor(Date.now() / 1000) + 60 });
    assert.equal((await submit(owner.cookie, unissued)).status, 410);

    // Asking again replaces the earlier code, so only the newest one works.
    const older = await issue(jordan.cookie);
    const newer = await issue(jordan.cookie);
    assert.equal((await submit(owner.cookie, older.token)).status, 410);
    assert.equal((await submit(editor.cookie, newer.token)).status, 201);
    assert.equal((await pool.query("SELECT count(*) FROM api_attendance WHERE event_id=$1", [event.id])).rows[0].count, "2");

    // Each person sees only their own check-ins, with the points earned: 10 unless the event sets checkInPoints.
    const records = z.array(z.object({
      id: z.string(), eventId: z.string(), eventTitle: z.string(), orgId: z.string(), orgName: z.string(),
      attendeeId: z.string(), attendeeName: z.string(), attendeeEmail: z.string(), checkedInAt: z.string(), pointsAwarded: z.number(),
    }));
    const mine = async (cookie: string) => records.parse(await (await request("/me/attendance", cookie)).json());
    const managed = async (cookie: string) => records.parse(await (await request("/attendance", cookie)).json());
    const mayaRecords = await mine(maya.cookie);
    assert.deepEqual(mayaRecords.map(r => [r.eventId, r.attendeeId, r.eventTitle, r.orgId, r.pointsAwarded]),
      [[event.id, maya.user.userId, eventBody().title, event.org.id, 10]]);
    assert.equal(mayaRecords[0].checkedInAt, done.checkedInAt);
    assert.deepEqual((await mine(jordan.cookie)).map(r => r.attendeeId), [jordan.user.userId]);
    assert.deepEqual(await mine(outsider.cookie), []);
    assert.equal((await request("/me/attendance")).status, 401);
    await pool.query(`UPDATE api_events SET payload = payload || '{"checkInPoints": 25}'::jsonb WHERE id = $1`, [event.id]);
    assert.deepEqual((await mine(maya.cookie)).map(r => r.pointsAwarded), [25]);
    await pool.query(`UPDATE api_events SET payload = payload || '{"checkInPoints": "lots"}'::jsonb WHERE id = $1`, [event.id]);
    assert.deepEqual((await mine(maya.cookie)).map(r => r.pointsAwarded), [10]);

    // The officer report covers events the caller created, edits or leads, and nothing else.
    const everyone = [jordan.user.userId, maya.user.userId];
    assert.deepEqual((await managed(owner.cookie)).map(r => r.attendeeId), everyone);
    assert.deepEqual((await managed(editor.cookie)).map(r => r.attendeeId), everyone);
    assert.deepEqual(await managed(outsider.cookie), []);
    assert.deepEqual(await managed(maya.cookie), []);
    assert.equal((await request("/attendance")).status, 401);

    // Deleting the event removes its codes and attendance.
    assert.equal((await request(`/events/${event.id}`, owner.cookie, "DELETE")).status, 204);
    assert.equal((await pool.query("SELECT count(*) FROM api_attendance WHERE event_id=$1", [event.id])).rows[0].count, "0");
    assert.equal((await pool.query("SELECT count(*) FROM api_check_in_nonces WHERE event_id=$1", [event.id])).rows[0].count, "0");
  });

  it("lets officers who do not lead an organization approve or reject it, and records each decision", async () => {
    const lead = await register("verify-lead@howard.edu");
    const reviewer = await register("verify-reviewer@howard.edu");
    const student = await register("verify-student@bison.howard.edu");
    await pool.query("UPDATE api_users SET role='org_officer' WHERE id = ANY($1)", [[lead.user.userId, reviewer.user.userId]]);
    const created = orgSchema.parse(await (await request("/organizations", lead.cookie, "POST", { name: "Verify Me Club", handle: "verify_me" })).json());
    const queueItem = z.object({ id: z.string(), status: z.string(), canDecide: z.boolean(), decidedBy: z.string().nullable(), submittedBy: z.string(), orgName: z.string() });
    const decide = (cookie: string, body: unknown) => request(`/organizations/${created.id}/verification`, cookie, "PUT", body);
    const verifiedFlag = async () => z.object({ verified: z.boolean() }).parse((await (await request(`/organizations/${created.id}`, lead.cookie)).json()) as object).verified;
    const readQueue = async (cookie: string) => z.array(queueItem).parse(await (await request("/organization-verifications", cookie)).json());

    // Students cannot read the queue or decide, and signed-out callers are turned away.
    assert.equal((await request("/organization-verifications", student.cookie)).status, 403);
    assert.equal((await decide(student.cookie, { decision: "approved" })).status, 403);
    assert.equal((await request("/organization-verifications")).status, 401);
    assert.equal(await verifiedFlag(), false);

    // The organization starts pending. Its own leader sees it but cannot decide, and an officer from elsewhere can.
    assert.deepEqual((await readQueue(lead.cookie)).filter(item => item.id === created.id).map(item => [item.status, item.canDecide]), [["pending", false]]);
    assert.deepEqual((await readQueue(reviewer.cookie)).filter(item => item.id === created.id).map(item => [item.status, item.canDecide]), [["pending", true]]);
    assert.equal((await decide(lead.cookie, { decision: "approved" })).status, 403);
    assert.equal((await decide(reviewer.cookie, { decision: "maybe" })).status, 400);
    assert.equal((await decide(reviewer.cookie, {})).status, 400);
    assert.equal((await request(`/organizations/${randomUUID()}/verification`, reviewer.cookie, "PUT", { decision: "approved" })).status, 404);
    assert.equal(await verifiedFlag(), false);

    const approved = queueItem.parse(await (await decide(reviewer.cookie, { decision: "approved", note: "Charter on file." })).json());
    assert.deepEqual([approved.status, approved.decidedBy], ["approved", "Test Student"]);
    assert.equal(await verifiedFlag(), true);
    assert.equal((await decide(reviewer.cookie, { decision: "approved" })).status, 409);

    // A decision can be reversed, and verified follows the latest one.
    assert.equal((await decide(reviewer.cookie, { decision: "rejected", note: "Letter expired." })).status, 200);
    assert.equal(await verifiedFlag(), false);

    // Every change is in the log with who made it, what it replaced, and when.
    const log = z.array(z.object({ decision: z.string(), previousStatus: z.string(), actorEmail: z.string(), note: z.string().nullable(), decidedAt: z.string() }))
      .parse(await (await request(`/organizations/${created.id}/verification-decisions`, reviewer.cookie)).json());
    assert.deepEqual(log.map(entry => [entry.previousStatus, entry.decision, entry.actorEmail, entry.note]), [
      ["pending", "approved", "verify-reviewer@howard.edu", "Charter on file."],
      ["approved", "rejected", "verify-reviewer@howard.edu", "Letter expired."],
    ]);
    assert.ok(log.every(entry => !Number.isNaN(Date.parse(entry.decidedAt))));
    assert.equal((await request(`/organizations/${created.id}/verification-decisions`, student.cookie)).status, 403);

    // A leader of one organization can review another, and the history outlives a deleted organization.
    const second = orgSchema.parse(await (await request("/organizations", reviewer.cookie, "POST", { name: "Second Club", handle: "second_club" })).json());
    assert.equal((await request(`/organizations/${second.id}/verification`, lead.cookie, "PUT", { decision: "approved" })).status, 200);
    assert.equal((await request(`/organizations/${second.id}/verification`, reviewer.cookie, "PUT", { decision: "approved" })).status, 403);
    assert.equal((await request(`/organizations/${second.id}`, reviewer.cookie, "DELETE")).status, 204);
    const kept = (await pool.query("SELECT organization_name, organization_id FROM api_org_verification_decisions WHERE organization_name = 'Second Club'")).rows;
    assert.deepEqual(kept, [{ organization_name: "Second Club", organization_id: null }]);
  });

  it("answers malformed requests with clear errors and limits sign-in attempts through the real server", async () => {
    // A fresh server starts this test with its own sign-in counter, so earlier tests cannot trip the limit.
    await stop();
    await start();
    const { cookie } = await register("errors@howard.edu");

    const unknown = await request("/no-such-route", cookie);
    assert.equal(unknown.status, 404);
    assert.deepEqual(await unknown.json(), { error: "Endpoint not found." });
    // The sign-in check runs before the 404, so a signed-out caller cannot probe which paths exist.
    assert.equal((await request("/no-such-route")).status, 401);

    const badJson = await fetch(`${base}/api/events`, {
      method: "POST", headers: { "Content-Type": "application/json", Origin: origin, Cookie: cookie }, body: "{not json",
    });
    assert.equal(badJson.status, 400);
    assert.deepEqual(await badJson.json(), { error: "Invalid JSON." });

    const huge = await request("/events", cookie, "POST", { ...eventBody(), image: `data:image/png;base64,${"A".repeat(13 * 1024 * 1024)}` });
    assert.equal(huge.status, 413);
    assert.deepEqual(await huge.json(), { error: "Image is too large." });

    // 30 wrong guesses at one account are answered normally; after that even the right password is refused,
    // because the limiter runs before the password is checked.
    await stop();
    await start();
    for (let i = 0; i < 30; i++) {
      const attempt = await request("/auth/login", "", "POST", { email: "errors@howard.edu", password: `WrongPassword${i}` });
      assert.equal(attempt.status, 401, `attempt ${i + 1}`);
    }
    const blocked = await request("/auth/login", "", "POST", { email: "errors@howard.edu", password: "GoodPassword123" });
    assert.equal(blocked.status, 429);
    assert.equal(blocked.headers.get("retry-after"), "900");
    // Leave a fresh counter behind for any test added after this one.
    await stop();
    await start();
  });

  it("limits sign-in attempts strictly per email, loosely per address, and trusts X-Forwarded-For only when told to", async () => {
    // Each scenario gets its own app, so its counters start empty and other tests are unaffected.
    const listen = async (extra: { trustProxyHops?: number; attemptsPerAddress?: number }) => {
      const app = await createApi(pool, { origin, secureCookies: false, checkInSecret, ...extra });
      const extraServer = app.listen(0, "127.0.0.1");
      await new Promise<void>(resolve => extraServer.once("listening", resolve));
      const address = extraServer.address();
      if (!address || typeof address === "string") throw new Error("No server address");
      const url = `http://127.0.0.1:${address.port}`;
      const close = () => new Promise<void>((resolve, reject) => {
        extraServer.closeAllConnections();
        extraServer.close(error => error ? reject(error) : resolve());
      });
      const attempt = (email: string, forwardedFor?: string) => fetch(`${url}/api/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Origin: origin, ...(forwardedFor ? { "X-Forwarded-For": forwardedFor } : {}) },
        body: JSON.stringify({ email, password: "WrongPassword123" }),
      });
      return { attempt, close };
    };

    // Default limits: a whole class signing in from one shared address is not locked out...
    const shared = await listen({});
    for (let i = 0; i < 40; i++) assert.equal((await shared.attempt(`classmate${i}@howard.edu`)).status, 401, `classmate ${i + 1}`);
    // ...but one account still gets only 30 guesses.
    for (let i = 0; i < 30; i++) assert.equal((await shared.attempt("victim@howard.edu")).status, 401, `guess ${i + 1}`);
    const blocked = await shared.attempt("victim@howard.edu");
    assert.equal(blocked.status, 429);
    assert.equal(blocked.headers.get("retry-after"), "900");
    await shared.close();

    // Behind a trusted proxy, each forwarded client address has its own counter.
    const proxied = await listen({ trustProxyHops: 1, attemptsPerAddress: 2 });
    assert.equal((await proxied.attempt("a1@howard.edu", "203.0.113.1")).status, 401);
    assert.equal((await proxied.attempt("a2@howard.edu", "203.0.113.1")).status, 401);
    assert.equal((await proxied.attempt("a3@howard.edu", "203.0.113.1")).status, 429);
    assert.equal((await proxied.attempt("b1@howard.edu", "203.0.113.2")).status, 401);
    await proxied.close();

    // Without trustProxyHops the header is ignored, so changing it does not dodge the address limit.
    const direct = await listen({ attemptsPerAddress: 2 });
    assert.equal((await direct.attempt("c1@howard.edu", "203.0.113.1")).status, 401);
    assert.equal((await direct.attempt("c2@howard.edu", "203.0.113.2")).status, 401);
    assert.equal((await direct.attempt("c3@howard.edu", "203.0.113.3")).status, 429);
    await direct.close();
  });

  // Lab 12 benchmark: the size and speed of the feed and the saved list when officers upload photos.
  // It prints its numbers (look for "lab12" in the CI log) so the same test measures before and after a change.
  it("benchmarks the event feed and saved list with ten 1 MB uploaded flyers", async t => {
    const officer = await register("bench-officer@howard.edu");
    await pool.query("UPDATE api_users SET role='org_officer' WHERE id=$1", [officer.user.userId]);
    const photo = `data:image/png;base64,${"A".repeat(1024 * 1024)}`;
    for (let i = 0; i < 10; i++) {
      const created = await request("/events", officer.cookie, "POST", { ...eventBody(), title: `Benchmark flyer ${i}`, image: photo });
      assert.equal(created.status, 201);
      const { id } = eventSchema.parse(await created.json());
      assert.equal((await request(`/bookmarks/${id}`, officer.cookie, "PUT")).status, 204);
    }
    const measure = async (path: string) => {
      const runs: { ms: number; bytes: number }[] = [];
      for (let i = 0; i < 5; i++) {
        const started = performance.now();
        const response = await request(path, officer.cookie);
        const body = await response.text();
        runs.push({ ms: performance.now() - started, bytes: Buffer.byteLength(body) });
        assert.equal(response.status, 200);
      }
      const ms = runs.map(run => run.ms).sort((a, b) => a - b)[2];
      t.diagnostic(`lab12 GET /api${path}: ${runs[0].bytes} bytes, median ${ms.toFixed(1)} ms over 5 requests`);
      return runs[0].bytes;
    };
    // Ten photos are over 10 MB of base64. Links to them keep both lists far below that.
    assert.ok(await measure("/events") < 100_000, "the feed still carries the photos inline");
    assert.ok(await measure("/bookmarks") < 100_000, "the saved list still carries the photos inline");
  });

  it("sends uploaded photos as cacheable links, serves the bytes, and keeps the photo on an unchanged edit", async () => {
    const officer = await register("photo-officer@howard.edu");
    const student = await register("photo-student@howard.edu");
    await pool.query("UPDATE api_users SET role='org_officer' WHERE id=$1", [officer.user.userId]);
    const bytes = Buffer.from("not really a jpeg, but the server only passes bytes through");
    const photo = `data:image/jpeg;base64,${bytes.toString("base64")}`;
    const linkSchema = z.object({ id: z.string(), image: z.string() });

    const created = await request("/events", officer.cookie, "POST", { ...eventBody(), title: "Photo flyer", image: photo });
    assert.equal(created.status, 201);
    const event = linkSchema.parse(await created.json());
    assert.match(event.image, new RegExp(`^/api/events/${event.id}/image\\?v=[0-9a-f]{12}$`));
    // The feed, the event itself and the saved list all carry the same link, never the photo.
    const inFeed = z.array(linkSchema).parse(await (await request("/events", student.cookie)).json()).find(e => e.id === event.id);
    assert.equal(inFeed?.image, event.image);
    assert.equal(linkSchema.parse(await (await request(`/events/${event.id}`, student.cookie)).json()).image, event.image);
    assert.equal((await request(`/bookmarks/${event.id}`, student.cookie, "PUT")).status, 204);
    assert.equal(z.array(linkSchema).parse(await (await request("/bookmarks", student.cookie)).json())[0].image, event.image);

    // The link returns the original bytes, typed, cacheable only by the viewer's own browser.
    const served = await fetch(`${base}${event.image}`, { headers: { Cookie: student.cookie } });
    assert.equal(served.status, 200);
    assert.equal(served.headers.get("content-type"), "image/jpeg");
    assert.equal(served.headers.get("cache-control"), "private, max-age=31536000, immutable");
    assert.equal(served.headers.get("x-content-type-options"), "nosniff");
    assert.deepEqual(Buffer.from(await served.arrayBuffer()), bytes);
    // Like every /api route it needs a session, and only stored uploads are served.
    assert.equal((await fetch(`${base}${event.image}`)).status, 401);
    assert.equal((await request(`/events/${randomUUID()}/image`, student.cookie)).status, 404);
    assert.equal((await request("/events/not-a-uuid/image", student.cookie)).status, 400);
    const linked = linkSchema.parse(await (await request("/events", officer.cookie, "POST", eventBody())).json());
    assert.equal(linked.image, "/placeholder.svg");
    assert.equal((await request(`/events/${linked.id}/image`, student.cookie)).status, 404);

    // Editing with the link it was given keeps the photo; a new photo replaces it and changes the link.
    const unchanged = await request(`/events/${event.id}`, officer.cookie, "PUT", { ...eventBody(), title: "Renamed photo flyer", image: event.image });
    assert.equal(unchanged.status, 200);
    assert.equal(linkSchema.parse(await unchanged.json()).image, event.image);
    assert.equal((await pool.query("SELECT payload->>'image' AS image FROM api_events WHERE id=$1", [event.id])).rows[0].image, photo);
    const replaced = await request(`/events/${event.id}`, officer.cookie, "PUT", { ...eventBody(), image: "data:image/png;base64,AAAA" });
    const replacedLink = linkSchema.parse(await replaced.json()).image;
    assert.notEqual(replacedLink, event.image);
    assert.equal((await fetch(`${base}${replacedLink}`, { headers: { Cookie: student.cookie } })).headers.get("content-type"), "image/png");
  });
});
