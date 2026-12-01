import type { ErrorRequestHandler } from "express";
import { z } from "zod";

// Thrown inside a transaction to roll it back and answer with a specific status.
export class Rejected extends Error {
  status: number;
  body: Record<string, unknown>;
  constructor(status: number, body: Record<string, unknown>) {
    super(String(body.error));
    this.status = status;
    this.body = body;
  }
}

export const errorHandler: ErrorRequestHandler = (error, _req, res, _next) => {
  void _next; // Express identifies error handlers by their four-argument arity.
  if (error instanceof z.ZodError) return void res.status(400).json({ error: "Check the highlighted fields.", fields: error.flatten().fieldErrors });
  if (error?.type === "entity.too.large") return void res.status(413).json({ error: "Image is too large." });
  if (error?.code === "23505") return void res.status(409).json({ error: "That value is already in use." });
  if (error instanceof SyntaxError) return void res.status(400).json({ error: "Invalid JSON." });
  console.error("API operation failed", error instanceof Error ? error.message : "Unknown error");
  res.status(500).json({ error: "Unable to complete this request. Try again." });
};
