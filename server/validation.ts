import { z } from "zod";
import { eventFormSchema } from "../shared/forms";

// Request validation shared by the route modules.
export const idSchema = z.string().uuid();
export type EventInput = z.infer<typeof eventFormSchema>;
export const imageSchema = z.string().max(11_000_000).regex(/^(https:\/\/|\/(?!\/)|data:image\/(png|jpeg|webp);base64,)/);
// Publishing and editing share this so both enforce identical validation.
export const parseEventForm = (body: Record<string, unknown>) => {
  const { tags } = body;
  return {
    input: eventFormSchema.parse({ ...body, capacity: String(body.capacity ?? ""), tags: Array.isArray(tags) ? tags.join(",") : tags }),
    startsAt: z.string().datetime({ offset: true }).parse(body.startsAt),
  };
};
const handleSchema = z.string().trim().transform(value => value.replace(/^@/, "")).pipe(z.string().regex(/^[A-Za-z0-9_]{3,30}$/, "Use 3 to 30 letters, numbers or underscores."));
export const organizationSchema = z.object({ name: z.string().trim().min(2).max(80), handle: handleSchema });
export const organizationUpdateSchema = z.object({ name: organizationSchema.shape.name.optional(), handle: handleSchema.optional() })
  .refine(value => value.name !== undefined || value.handle !== undefined, { message: "Send a name, a handle, or both." });
export const verificationDecisionSchema = z.object({ decision: z.enum(["approved", "rejected"]), note: z.string().trim().max(500).optional() });
export const slug = (name: string) => name.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 20) || "org";
// The editable fields of an event. Ownership, org, counters and createdAt are never taken from a request.
export const eventFields = (input: EventInput, image: string) => ({
  title: input.title, description: input.description, category: input.category,
  date: input.date, time: input.time, location: input.location, capacity: Number(input.capacity) || 100,
  tags: input.tags.split(",").map(t => t.trim()).filter(Boolean), image,
});
