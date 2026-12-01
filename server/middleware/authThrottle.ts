import type { RequestHandler } from "express";

// Bound credential attempts per IP and email. This single-process limiter is
// deliberately small; a multi-instance deployment needs a shared limiter.
// Mount it on "/api/auth". Each call makes its own counter, so each app gets its own.
export const authThrottle = (): RequestHandler => {
  const attempts = new Map<string, { count: number; expires: number }>();
  return (req, res, next) => {
    if (req.method !== "POST" || !["/login", "/register"].includes(req.path)) return next();
    const now = Date.now();
    for (const [key, value] of attempts) if (value.expires <= now) attempts.delete(key);
    const keys = [`ip:${req.ip}`, `email:${String(req.body?.email ?? "").toLowerCase().slice(0, 254)}`];
    if (keys.some(key => (attempts.get(key)?.count ?? 0) >= 30) || attempts.size >= 10_000) {
      res.set("Retry-After", "900").status(429).json({ error: "Too many attempts. Try again later." });
      return;
    }
    for (const key of keys) {
      const entry = attempts.get(key) ?? { count: 0, expires: now + 900_000 };
      entry.count++;
      attempts.set(key, entry);
    }
    next();
  };
};
