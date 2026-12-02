import { fileURLToPath } from "node:url";
import { createApi } from "./app";
import { serveClient } from "./client";
import { createPool, migrate } from "./database";

if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is required.");
const origin = process.env.APP_ORIGIN ?? "http://localhost:8080";
const production = process.env.NODE_ENV === "production";
if (production && !origin.startsWith("https://")) throw new Error("Production APP_ORIGIN must use HTTPS.");
// Signs check-in codes. Every instance must share it, so keep it in the host's secrets.
const checkInSecret = process.env.CHECK_IN_SECRET;
if (production && !checkInSecret) throw new Error("CHECK_IN_SECRET is required in production. Generate one with: openssl rand -hex 32");
const pool = createPool(process.env.DATABASE_URL);
await migrate(pool);
// Number of reverse proxies in front of the API, so the sign-in limiter sees each client's real address.
// Off by default. Measure it on the real host before setting it: a wrong number lets clients fake their address.
const trustProxyHops = Number(process.env.TRUST_PROXY_HOPS ?? 0);
if (!Number.isInteger(trustProxyHops) || trustProxyHops < 0) throw new Error("TRUST_PROXY_HOPS must be a whole number, 0 or more.");
const app = await createApi(pool, { origin, secureCookies: production, checkInSecret, trustProxyHops });
// In a deployment the API also serves the built web app, so both share one origin.
if (serveClient(app, process.env.CLIENT_DIR ?? fileURLToPath(new URL("../dist/", import.meta.url)))) console.log("Serving the web app");
const server = app.listen(Number(process.env.PORT ?? 3001), process.env.API_HOST ?? "127.0.0.1", () => console.log("Flyerrr API ready"));
for (const signal of ["SIGTERM", "SIGINT"]) process.on(signal, () => {
  server.close(() => { void pool.end().then(() => process.exit(0)); });
});
