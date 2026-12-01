import { randomBytes } from "node:crypto";
import type { Request, RequestHandler, Response } from "express";
import { digest, type ApiContext, type User } from "../context";

export const COOKIE = "flyerrr_session";
const SESSION_SECONDS = 7 * 24 * 60 * 60;

// Server sessions: an opaque random token in an HttpOnly cookie, stored only as its SHA-256 digest.
export const createSessions = ({ pool, options }: ApiContext) => {
  const tokenFrom = (req: Request) => {
    const token = req.headers.cookie?.split(";").map(p => p.trim()).find(p => p.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1);
    return token && /^[a-f0-9]{64}$/.test(token) ? token : null;
  };
  const userFrom = async (req: Request): Promise<User | null> => {
    const token = tokenFrom(req);
    if (!token) return null;
    const result = await pool.query<User>(
      `SELECT u.id, u.email, u.name, u.role FROM api_users u
       JOIN api_sessions s ON s.user_id = u.id WHERE s.token_hash = $1 AND s.expires_at > now()`, [digest(token)],
    );
    return result.rows[0] ?? null;
  };
  const session = (user: User) => ({ isLoggedIn: true, userId: user.id, userName: user.name, email: user.email, role: user.role });
  const cookieOptions = { httpOnly: true, sameSite: "lax" as const, secure: options.secureCookies, path: "/" };
  const issueSession = async (req: Request, res: Response, user: User) => {
    const old = tokenFrom(req);
    if (old) await pool.query("DELETE FROM api_sessions WHERE token_hash = $1", [digest(old)]);
    await pool.query("DELETE FROM api_sessions WHERE expires_at <= now()");
    const token = randomBytes(32).toString("hex");
    await pool.query("INSERT INTO api_sessions(token_hash, user_id, expires_at) VALUES ($1, $2, $3)", [digest(token), user.id, new Date(Date.now() + SESSION_SECONDS * 1000)]);
    res.cookie(COOKIE, token, { ...cookieOptions, maxAge: SESSION_SECONDS * 1000 });
    res.json(session(user));
  };
  // Identity is resolved from the server session on every request. Request bodies,
  // localStorage, query strings and client-supplied roles never choose a user.
  const requireUser: RequestHandler = async (req, res, next) => {
    const user = await userFrom(req);
    if (!user) return void res.status(401).json({ error: "Sign in to continue." });
    res.locals.user = user;
    next();
  };
  return { tokenFrom, userFrom, session, cookieOptions, issueSession, requireUser };
};
export type Sessions = ReturnType<typeof createSessions>;
