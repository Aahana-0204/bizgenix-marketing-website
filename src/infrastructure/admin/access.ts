import { AdminError } from "@/application/admin/errors";
import type { Connection } from "mongoose";
import { env } from "@/config/server";
import { AdminAccess } from "@/application/admin/access";
import { ResendThankYouSender } from "@/infrastructure/email/thank-you";
import { reportFailure } from "@/infrastructure/logger";
export function adminAccess(connection: Connection) {
  if (!env.NEXT_PUBLIC_SITE_URL)
    throw new AdminError(
      503,
      "SITE_URL_NOT_CONFIGURED",
      "Set NEXT_PUBLIC_SITE_URL before managing dashboard access.",
    );
  const sender = new ResendThankYouSender(env.RESEND_API_KEY, env.EMAIL_FROM);
  return new AdminAccess(
    connection,
    env.NEXT_PUBLIC_SITE_URL,
    {
      configured: sender.configured,
      send: (to, subject, text, key) =>
        sender.send({ from: env.EMAIL_FROM!, to, subject, text }, key),
    },
    () => reportFailure("ADMIN_ACCESS_EMAIL_FAILED"),
  );
}
