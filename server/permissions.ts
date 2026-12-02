import { randomBytes, randomUUID } from "node:crypto";
import type { PoolClient } from "pg";
import type { Response } from "express";
import type { ApiContext, User } from "./context";
import { idSchema, slug } from "./validation";

// Who may do what. Every check here is per event or per organization, read from the
// database on each request; account role alone only gates publishing and reviewing.
export const createPermissions = ({ pool, transaction }: ApiContext) => {
  const createOrganization = async (db: PoolClient, userId: string, name: string, handle: string) => {
    const id = randomUUID();
    await db.query("INSERT INTO api_organizations(id,name,handle,created_by) VALUES ($1,$2,$3,$4)", [id, name, handle, userId]);
    await db.query("INSERT INTO api_organization_members(organization_id,user_id,role) VALUES ($1,$2,'leader')", [id, userId]);
    return id;
  };
  const organizationRole = async (organizationId: string, userId: string) => (await pool.query<{ role: "member" | "leader" }>(
    "SELECT role FROM api_organization_members WHERE organization_id=$1 AND user_id=$2", [organizationId, userId],
  )).rows[0]?.role ?? null;
  type Refusal = { status: number; error: string };
  // Every event needs an organization. If the request names one, the caller must lead it.
  // If not, use the one organization the caller leads, or create a default one when they
  // lead none. A leader of several organizations has to choose.
  const organizationForEvent = async (user: User, requested: unknown): Promise<string | Refusal> => {
    if (requested !== undefined && requested !== null && requested !== "") {
      const organizationId = idSchema.parse(requested);
      return (await organizationRole(organizationId, user.id)) === "leader"
        ? organizationId
        : { status: 403, error: "Only a leader of that organization can publish events for it." };
    }
    return transaction(async db => {
      await db.query("SELECT pg_advisory_xact_lock(hashtext($1))", [`default-organization:${user.id}`]);
      const led = (await db.query<{ id: string }>(
        "SELECT organization_id AS id FROM api_organization_members WHERE user_id=$1 AND role='leader' ORDER BY created_at, organization_id", [user.id],
      )).rows;
      if (led.length > 1) return { status: 400, error: "You lead more than one organization. Send organizationId to choose one." };
      if (led.length === 1) return led[0].id;
      return createOrganization(db, user.id, `${user.name} Org`.slice(0, 80), `${slug(user.name)}_${randomBytes(3).toString("hex")}`);
    });
  };

  // Event permissions. The officer who created an event owns it, and so does any leader of
  // its organization: they can edit it, delete it, and invite other people to edit it. An invited editor can be any registered account,
  // officer or student. Editors can edit but cannot delete the event or change its editors,
  // except to remove themself. These checks are per event, not by account role.
  const eventAccess = async (eventId: string, userId: string) => {
    const result = await pool.query<{ created_by: string; is_editor: boolean; is_leader: boolean }>(
      `SELECT e.created_by,
              EXISTS (SELECT 1 FROM api_organization_members m WHERE m.organization_id = e.organization_id AND m.user_id = $2 AND m.role = 'leader') AS is_leader,
              EXISTS (SELECT 1 FROM api_event_editors x WHERE x.event_id = e.id AND x.user_id = $2) AS is_editor
       FROM api_events e WHERE e.id = $1`, [eventId, userId],
    );
    const row = result.rows[0];
    if (!row) return null;
    const isOwner = row.created_by === userId || row.is_leader;
    return { isOwner, canEdit: isOwner || row.is_editor };
  };

  // Verification. Any officer can review organizations, except that the leaders of an
  // organization cannot review their own. Each decision is saved with who made it and when.
  const requireOfficer = (res: Response) => {
    const user: User = res.locals.user;
    if (user.role !== "org_officer") {
      res.status(403).json({ error: "Only an organization officer can review organizations." });
      return null;
    }
    return user;
  };
  // An organization always keeps at least one leader.
  const leaderCount = async (organizationId: string) => Number((await pool.query(
    "SELECT count(*) FROM api_organization_members WHERE organization_id=$1 AND role='leader'", [organizationId],
  )).rows[0].count);

  return { createOrganization, organizationRole, organizationForEvent, eventAccess, requireOfficer, leaderCount };
};
export type Permissions = ReturnType<typeof createPermissions>;
