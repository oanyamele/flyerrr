import { randomUUID } from "node:crypto";
import type { Express } from "express";
import { z } from "zod";
import type { ApiContext, User } from "../context";
import { Rejected } from "../errors";
import type { Permissions } from "../permissions";
import { orgJson } from "../queries";
import { idSchema, organizationSchema, organizationUpdateSchema, verificationDecisionSchema } from "../validation";

// Organizations, their members, and officer verification.
export const registerOrganizationRoutes = (app: Express, { pool, transaction }: ApiContext, permissions: Permissions) => {
  const { createOrganization, organizationRole, requireOfficer, leaderCount } = permissions;
  const organizations = async (userId: string, where = "", params: unknown[] = []) => {
    const result = await pool.query<{ org: object; myRole: string | null }>(
      `SELECT ${orgJson("o")} AS org, m.role AS "myRole" FROM api_organizations o
       LEFT JOIN api_organization_members m ON m.organization_id = o.id AND m.user_id = $1 ${where}
       ORDER BY o.created_at, o.id`, [userId, ...params],
    );
    return result.rows.map(row => ({ ...row.org, myRole: row.myRole }));
  };
  app.get("/api/organizations", async (_req, res) => {
    res.json(await organizations(res.locals.user.id, "WHERE m.user_id IS NOT NULL"));
  });
  app.post("/api/organizations", async (req, res) => {
    const user: User = res.locals.user;
    if (user.role !== "org_officer") return void res.status(403).json({ error: "Only an organization officer can create an organization." });
    const { name, handle } = organizationSchema.parse(req.body ?? {});
    let id: string;
    try {
      id = await transaction(db => createOrganization(db, user.id, name, handle));
    } catch (error) {
      if ((error as { code?: string }).code === "23505") return void res.status(409).json({ error: "That handle is already taken." });
      throw error;
    }
    res.status(201).json((await organizations(user.id, "WHERE o.id = $2", [id]))[0]);
  });
  app.get("/api/organizations/:id", async (req, res) => {
    const found = (await organizations(res.locals.user.id, "WHERE o.id = $2", [idSchema.parse(req.params.id)]))[0];
    if (!found) return void res.status(404).json({ error: "Organization not found." });
    res.json(found);
  });
  // Leaders rename an organization or change its handle. Followers and events keep pointing at
  // it, because they use its id.
  app.put("/api/organizations/:id", async (req, res) => {
    const user: User = res.locals.user;
    const id = idSchema.parse(req.params.id);
    const role = await organizationRole(id, user.id);
    if (!role) return void res.status(404).json({ error: "Organization not found." });
    if (role !== "leader") return void res.status(403).json({ error: "Only a leader can edit the organization." });
    const changes = organizationUpdateSchema.parse(req.body ?? {});
    try {
      await pool.query(
        "UPDATE api_organizations SET name = COALESCE($2, name), handle = COALESCE($3, handle) WHERE id = $1",
        [id, changes.name ?? null, changes.handle ?? null],
      );
    } catch (error) {
      if ((error as { code?: string }).code === "23505") return void res.status(409).json({ error: "That handle is already taken." });
      throw error;
    }
    res.json((await organizations(user.id, "WHERE o.id = $2", [id]))[0]);
  });
  // An organization that still has events cannot be deleted, because deleting it would
  // orphan or destroy them. Delete or finish the events first.
  app.delete("/api/organizations/:id", async (req, res) => {
    const user: User = res.locals.user;
    const id = idSchema.parse(req.params.id);
    const role = await organizationRole(id, user.id);
    if (!role) return void res.status(404).json({ error: "Organization not found." });
    if (role !== "leader") return void res.status(403).json({ error: "Only a leader can delete the organization." });
    try {
      await pool.query("DELETE FROM api_organizations WHERE id = $1", [id]);
    } catch (error) {
      if ((error as { code?: string }).code === "23503") return void res.status(409).json({ error: "This organization still has events. Delete them first." });
      throw error;
    }
    res.sendStatus(204);
  });
  const verificationItems = async (userId: string, where = "", params: unknown[] = []) => (await pool.query(
    `SELECT o.id, o.name AS "orgName", '@' || o.handle AS handle, creator.name AS "submittedBy", creator.email AS "schoolEmail",
       o.created_at AS "submittedAt", o.verification_status AS status, o.verification_decided_at AS "decidedAt",
       decider.name AS "decidedBy",
       NOT EXISTS (SELECT 1 FROM api_organization_members m WHERE m.organization_id = o.id AND m.user_id = $1 AND m.role = 'leader') AS "canDecide"
     FROM api_organizations o
     JOIN api_users creator ON creator.id = o.created_by
     LEFT JOIN api_users decider ON decider.id = o.verification_decided_by
     ${where}
     ORDER BY (o.verification_status = 'pending') DESC, o.created_at DESC, o.id`, [userId, ...params],
  )).rows;
  app.get("/api/organization-verifications", async (_req, res) => {
    const user = requireOfficer(res);
    if (user) res.json(await verificationItems(user.id));
  });
  app.put("/api/organizations/:id/verification", async (req, res) => {
    const user = requireOfficer(res);
    if (!user) return;
    const id = idSchema.parse(req.params.id);
    const { decision, note } = verificationDecisionSchema.parse(req.body ?? {});
    try {
      await transaction(async db => {
        // Lock the row so two officers deciding at once cannot both record a change from the same status.
        const org = (await db.query<{ name: string; verification_status: string }>(
          "SELECT name, verification_status FROM api_organizations WHERE id = $1 FOR UPDATE", [id])).rows[0];
        if (!org) throw new Rejected(404, { error: "Organization not found." });
        const leads = await db.query("SELECT 1 FROM api_organization_members WHERE organization_id = $1 AND user_id = $2 AND role = 'leader'", [id, user.id]);
        if (leads.rowCount) throw new Rejected(403, { error: "Leaders cannot review their own organization." });
        if (org.verification_status === decision) throw new Rejected(409, { error: `This organization is already ${decision}.` });
        await db.query(
          "UPDATE api_organizations SET verification_status = $2, verification_decided_at = now(), verification_decided_by = $3 WHERE id = $1",
          [id, decision, user.id]);
        await db.query(
          `INSERT INTO api_org_verification_decisions(id, organization_id, organization_name, actor_id, actor_email, decision, previous_status, note)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
          [randomUUID(), id, org.name, user.id, user.email, decision, org.verification_status, note || null]);
      });
    } catch (error) {
      if (error instanceof Rejected) return void res.status(error.status).json(error.body);
      throw error;
    }
    res.json((await verificationItems(user.id, "WHERE o.id = $2", [id]))[0]);
  });
  app.get("/api/organizations/:id/verification-decisions", async (req, res) => {
    if (!requireOfficer(res)) return;
    const id = idSchema.parse(req.params.id);
    const result = await pool.query(
      `SELECT decision, previous_status AS "previousStatus", actor_email AS "actorEmail", note, decided_at AS "decidedAt"
       FROM api_org_verification_decisions WHERE organization_id = $1 ORDER BY decided_at, id`, [id]);
    res.json(result.rows);
  });
  app.get("/api/organizations/:id/members", async (req, res) => {
    const user: User = res.locals.user;
    const id = idSchema.parse(req.params.id);
    if (!(await organizationRole(id, user.id))) return void res.status(403).json({ error: "Only members of this organization can see its members." });
    const result = await pool.query(
      `SELECT u.id AS "userId", u.name, u.email, m.role FROM api_organization_members m
       JOIN api_users u ON u.id = m.user_id WHERE m.organization_id = $1 ORDER BY m.created_at, u.id`, [id],
    );
    res.json(result.rows);
  });
  // A member can be any registered account, officer or student. Adding someone who is already
  // a member changes their role. An organization always keeps at least one leader.
  app.post("/api/organizations/:id/members", async (req, res) => {
    const user: User = res.locals.user;
    const id = idSchema.parse(req.params.id);
    const role = await organizationRole(id, user.id);
    if (!role) return void res.status(404).json({ error: "Organization not found." });
    if (role !== "leader") return void res.status(403).json({ error: "Only a leader can add members." });
    const input = z.object({ email: z.string().trim().max(254).email(), role: z.enum(["member", "leader"]).default("member") }).parse(req.body ?? {});
    const target = (await pool.query<{ id: string; name: string; email: string }>("SELECT id, name, email FROM api_users WHERE email = $1", [input.email.toLowerCase()])).rows[0];
    if (!target) return void res.status(404).json({ error: "No account found for that email. They need to sign up first." });
    const current = await organizationRole(id, target.id);
    if (current === "leader" && input.role === "member" && (await leaderCount(id)) < 2) {
      return void res.status(409).json({ error: "An organization needs at least one leader." });
    }
    await pool.query(
      `INSERT INTO api_organization_members(organization_id,user_id,role) VALUES ($1,$2,$3)
       ON CONFLICT (organization_id,user_id) DO UPDATE SET role = EXCLUDED.role`, [id, target.id, input.role],
    );
    res.status(current ? 200 : 201).json({ userId: target.id, name: target.name, email: target.email, role: input.role });
  });
  app.delete("/api/organizations/:id/members/:userId", async (req, res) => {
    const user: User = res.locals.user;
    const id = idSchema.parse(req.params.id);
    const memberId = idSchema.parse(req.params.userId);
    const role = await organizationRole(id, user.id);
    if (!role) return void res.status(404).json({ error: "Organization not found." });
    if (role !== "leader" && memberId !== user.id) return void res.status(403).json({ error: "Only a leader can remove other members." });
    if ((await organizationRole(id, memberId)) === "leader" && (await leaderCount(id)) < 2) {
      return void res.status(409).json({ error: "An organization needs at least one leader." });
    }
    await pool.query("DELETE FROM api_organization_members WHERE organization_id=$1 AND user_id=$2", [id, memberId]);
    res.sendStatus(204);
  });
};
