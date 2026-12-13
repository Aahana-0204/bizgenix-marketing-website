import { z } from "zod";
export const accountEmail = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email().max(254));
export const newPassword = z
  .string()
  .min(12, "Use at least 12 characters.")
  .max(72)
  .refine(
    (value) => new TextEncoder().encode(value).length <= 72,
    "Use at most 72 UTF-8 bytes.",
  );
export const inviteAccountInput = z.object({
  name: z.string().trim().min(2).max(120),
  email: accountEmail,
  role: z.enum(["owner", "admin"]).default("admin"),
});
export const resetPasswordInput = z.object({
  token: z.string().regex(/^[a-f0-9]{64}$/),
  password: newPassword,
});
export const updateAccountInput = z.object({
  isActive: z.boolean(),
  role: z.enum(["owner", "admin"]),
});
export type DashboardAccount = {
  _id: string;
  name: string;
  email: string;
  role: "owner" | "admin";
  isActive: boolean;
  invitationPending: boolean;
  createdAt: string;
};
