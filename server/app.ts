import { randomBytes } from "node:crypto";
import express from "express";
import { hash } from "@node-rs/argon2";
import type { Pool } from "pg";
import { MIN_SECRET_LENGTH } from "./checkIn";
import { makeTransaction, type ApiContext, type ApiOptions } from "./context";
import { errorHandler } from "./errors";
import { authThrottle } from "./middleware/authThrottle";
import { securityHeaders } from "./middleware/security";
import { createSessions } from "./middleware/session";
import { createPermissions } from "./permissions";
import { registerAuthRoutes } from "./routes/auth";
import { registerBookmarkRoutes } from "./routes/bookmarks";
import { registerCheckInRoutes } from "./routes/checkIns";
import { registerEventRoutes } from "./routes/events";
import { registerOrganizationRoutes } from "./routes/organizations";

// Builds the API. Each feature's routes live in server/routes/; this file only decides the
// order requests pass through. That order is part of the security model, so keep it:
//   1. security headers and the cross-origin write check (every request)
//   2. the sign-in attempt limiter (POST /api/auth/login and /register; 300 per address, 30 per email)
//   3. public routes: health and auth
//   4. requireUser: every route registered after this needs a valid session
//   5. feature routes, then the /api 404, then the error handler
export const createApi = async (pool: Pool, options: ApiOptions) => {
  // Signs check-in codes. A deployment must set one shared secret; without it each process
  // makes its own, so codes only work on the instance that issued them.
  if (options.checkInSecret !== undefined && options.checkInSecret.length < MIN_SECRET_LENGTH) {
    throw new Error(`The check-in secret must be at least ${MIN_SECRET_LENGTH} characters.`);
  }
  const context: ApiContext = {
    pool,
    options,
    checkInSecret: options.checkInSecret ?? randomBytes(32).toString("hex"),
    transaction: makeTransaction(pool),
  };
  const app = express();
  // Compared against when an email has no account, so a failed sign-in takes the same time either way.
  const dummyHash = await hash(randomBytes(32).toString("hex"));
  const sessions = createSessions(context);
  const permissions = createPermissions(context);

  app.disable("x-powered-by");
  if (options.trustProxyHops) app.set("trust proxy", options.trustProxyHops);
  app.use(express.json({ limit: "12mb" }));
  app.use(securityHeaders(options.origin));
  app.use("/api/auth", authThrottle(options.attemptsPerAddress));

  registerAuthRoutes(app, context, sessions, dummyHash);
  app.use("/api", sessions.requireUser);

  registerEventRoutes(app, context, permissions);
  registerOrganizationRoutes(app, context, permissions);
  registerCheckInRoutes(app, context, permissions);
  registerBookmarkRoutes(app, context);

  app.use("/api", (_req, res) => { res.status(404).json({ error: "Endpoint not found." }); });
  app.use(errorHandler);
  return app;
};
