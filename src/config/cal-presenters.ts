import { z } from "zod";

const presenter = z
  .object({
    id: z.string().regex(/^[a-z0-9-]{1,40}$/),
    name: z.string().trim().min(1).max(80),
    role: z.string().trim().min(1).max(72).optional().default("Demo presenter"),
    email: z
      .email()
      .transform((email) => email.toLowerCase())
      .optional(),
    organizerUsername: z
      .string()
      .regex(/^[a-z0-9_-]{1,100}$/)
      .optional(),
    eventTypeId: z.number().int().positive(),
    calLink: z.string().regex(/^[\w-]+(?:\/[\w-]+){1,3}$/),
  })
  .refine(({ email, organizerUsername }) => email || organizerUsername, {
    message: "Configure the organizer email or Cal.com username",
  });

export type CalPresenter = z.infer<typeof presenter>;
export type PublicCalPresenter = Pick<
  CalPresenter,
  "id" | "name" | "role" | "calLink"
>;

export const calPresentersSchema = z
  .array(presenter)
  .max(4)
  .refine(
    (rows) =>
      [
        new Set(rows.map((row) => row.id)),
        new Set(rows.map((row) => row.eventTypeId)),
        new Set(rows.map((row) => row.calLink)),
      ].every((values) => values.size === rows.length) &&
      [
        rows.flatMap(({ email }) => email || []),
        rows.flatMap(({ organizerUsername }) => organizerUsername || []),
      ].every((values) => new Set(values).size === values.length),
    "Presenter IDs, emails, event types and booking paths must each be unique",
  );
