import { randomUUID } from "node:crypto";
import type { Express } from "express";
import { hash, verify } from "@node-rs/argon2";
import { authFormSchema } from "../../shared/forms";
import { digest, type ApiContext, type User } from "../context";
import { COOKIE, type Sessions } from "../middleware/session";

// Public routes: health and the account session. These are registered before the sign-in check.
export const registerAuthRoutes = (app: Express, { pool }: ApiContext, sessions: Sessions, dummyHash: string) => {
  const { tokenFrom, userFrom, session, cookieOptions, issueSession } = sessions;
  app.get("/api/health", async (_req, res) => {
    await pool.query("SELECT 1");
    res.json({ ok: true });
  });
  app.get("/api/auth/session", async (req, res) => {
    const user = await userFrom(req);
    res.json(user ? session(user) : { isLoggedIn: false, role: "student", userName: "" });
  });
  app.post("/api/auth/register", async (req, res) => {
    const input = authFormSchema("signup").parse(req.body);
    const user: User = { id: randomUUID(), email: input.email.toLowerCase(), name: input.name, role: "student" };
    const result = await pool.query(
      `INSERT INTO api_users(id,email,password_hash,name) VALUES ($1,$2,$3,$4) ON CONFLICT (email) DO NOTHING RETURNING id`,
      [user.id, user.email, await hash(input.password), user.name],
    );
    if (!result.rowCount) return void res.status(409).json({ error: "Unable to create an account with these details." });
    await issueSession(req, res, user);
  });
  app.post("/api/auth/login", async (req, res) => {
    const input = authFormSchema("signin").parse({ name: "", ...req.body });
    const result = await pool.query<User & { password_hash: string }>("SELECT id,email,name,role,password_hash FROM api_users WHERE email = $1", [input.email.toLowerCase()]);
    const user = result.rows[0];
    const valid = await verify(user?.password_hash ?? dummyHash, input.password);
    if (!user || !valid) return void res.status(401).json({ error: "Invalid email or password." });
    await issueSession(req, res, user);
  });
  app.post("/api/auth/logout", async (req, res) => {
    const token = tokenFrom(req);
    if (token) await pool.query("DELETE FROM api_sessions WHERE token_hash = $1", [digest(token)]);
    res.clearCookie(COOKIE, cookieOptions).sendStatus(204);
  });
};
