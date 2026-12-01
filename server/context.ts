import { createHash } from "node:crypto";
import type { Pool, PoolClient } from "pg";

// What every route module is given. createApi builds one of these and passes it to each
// register*Routes function, so no module reaches for globals or opens its own pool.
export interface User { id: string; email: string; name: string; role: "student" | "org_officer" }
export interface ApiOptions { origin: string; secureCookies: boolean; checkInSecret?: string }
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
