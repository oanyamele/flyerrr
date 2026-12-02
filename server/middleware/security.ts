import type { RequestHandler } from "express";

// Response headers for every request, and the cross-origin write check.
export const securityHeaders = (origin: string): RequestHandler => (req, res, next) => {
  res.set("Cache-Control", "no-store");
  res.set("X-Content-Type-Options", "nosniff");
  // Same-site API, proxied by Vite in development. Reject cross-origin writes
  // before processing credentials or issuing/changing a session.
  if (!["GET", "HEAD", "OPTIONS"].includes(req.method) && req.get("origin") !== origin) {
    res.status(403).json({ error: "Request origin is not allowed." });
    return;
  }
  next();
};
