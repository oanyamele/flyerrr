import type { RequestHandler } from "express";

// Sign-in and sign-up attempts allowed per 15 minutes. The email limit is what stops someone
// guessing one account's password, so it stays strict. The address limit is looser because many
// students can share one address: a campus network, or a hosting proxy (see trustProxyHops).
export const ATTEMPTS_PER_EMAIL = 30;
export const ATTEMPTS_PER_ADDRESS = 300;

// Bound credential attempts per address and per email. This single-process limiter is
// deliberately small; a multi-instance deployment needs a shared limiter.
// Mount it on "/api/auth". Each call makes its own counter, so each app gets its own.
export const authThrottle = (attemptsPerAddress = ATTEMPTS_PER_ADDRESS): RequestHandler => {
  const attempts = new Map<string, { count: number; expires: number }>();
  return (req, res, next) => {
    if (req.method !== "POST" || !["/login", "/register"].includes(req.path)) return next();
    const now = Date.now();
    for (const [key, value] of attempts) if (value.expires <= now) attempts.delete(key);
    const limits = new Map([
      [`ip:${req.ip}`, attemptsPerAddress],
      [`email:${String(req.body?.email ?? "").toLowerCase().slice(0, 254)}`, ATTEMPTS_PER_EMAIL],
    ]);
    const keys = [...limits.keys()];
    if (keys.some(key => (attempts.get(key)?.count ?? 0) >= (limits.get(key) ?? 0)) || attempts.size >= 10_000) {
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
