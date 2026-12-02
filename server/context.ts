import { createHash } from "node:crypto";
import type { Pool, PoolClient } from "pg";

// What every route module is given. createApi builds one of these and passes it to each
// register*Routes function, so no module reaches for globals or opens its own pool.
export interface User { id: string; email: string; name: string; role: "student" | "org_officer" }
export interface ApiOptions {
  origin: string;
  secureCookies: boolean;
  checkInSecret?: string;
  // How many reverse proxies sit in front of the API. When set, Express reads the client's address
  // from X-Forwarded-For; when unset (the default), that header is ignored, so it cannot be spoofed.
  // Behind a proxy with this unset, every request appears to come from the proxy's address.
  trustProxyHops?: number;
  // Overrides the sign-in limiter's per-address limit. Tests use it to reach the limit quickly.
  attemptsPerAddress?: number;
}
export interface ApiContext {
  pool: Pool;
  options: ApiOptions;
  /** Signs check-in codes. Always set: createApi generates one when the options leave it out. */
  checkInSecret: string;
  transaction: <T>(work: (db: PoolClient) => Promise<T>) => Promise<T>;
}

export const digest = (token: string) => createHash("sha256").update(token).digest("hex");

export const makeTransaction = (pool: Pool) => async <T>(work: (db: PoolClient) => Promise<T>) => {
  const db = await pool.connect();
  try {
    await db.query("BEGIN");
    const result = await work(db);
    await db.query("COMMIT");
    return result;
  } catch (error) {
    await db.query("ROLLBACK").catch(() => undefined);
    throw error;
  } finally {
    db.release();
  }
};
