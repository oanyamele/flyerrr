import type { Express } from "express";
import type { ApiContext } from "../context";
import { eventSelect } from "../queries";
import { idSchema } from "../validation";

// Saved events for the signed-in person.
export const registerBookmarkRoutes = (app: Express, { pool }: ApiContext) => {
  app.get("/api/bookmarks", async (_req, res) => {
    const result = await pool.query(`${eventSelect} WHERE s.event_id IS NOT NULL ORDER BY e.starts_at,e.id`, [res.locals.user.id]);
    res.json(result.rows.map(row => row.event));
  });
  app.put("/api/bookmarks/:id", async (req, res) => {
    const id = idSchema.parse(req.params.id);
    const result = await pool.query(
      `INSERT INTO api_event_saves(user_id,event_id) SELECT $1,id FROM api_events WHERE id=$2 ON CONFLICT DO NOTHING`, [res.locals.user.id, id],
    );
    if (!result.rowCount && !(await pool.query("SELECT id FROM api_events WHERE id=$1", [id])).rowCount) return void res.status(404).json({ error: "Event not found." });
    res.sendStatus(204);
  });
  app.delete("/api/bookmarks/:id", async (req, res) => {
    await pool.query("DELETE FROM api_event_saves WHERE user_id=$1 AND event_id=$2", [res.locals.user.id, idSchema.parse(req.params.id)]);
    res.sendStatus(204);
  });
};
