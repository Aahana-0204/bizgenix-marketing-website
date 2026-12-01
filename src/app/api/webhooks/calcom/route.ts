import { after } from "next/server";
import { container } from "@/composition/container";
import { env } from "@/config/server";
import { handle, json, readBody } from "@/infrastructure/http";
import { verifySignature } from "@/lib/security";
import { webhookSchema } from "@/shared/schemas";
import { AppError } from "@/application/CreateOrUpdateLead";
import { reportFailure } from "@/infrastructure/logger";
import { verifyCalReference } from "@/lib/cal-booking-reference";
export const runtime = "nodejs";
export async function POST(request: Request) {
  return handle(async () => {
    if (!env.CALCOM_WEBHOOK_SECRET)
      throw new AppError(503, "Webhook is not configured.");
    const body = await readBody(request, 256000);
    if (
      !verifySignature(
        body,
        request.headers.get("x-cal-signature-256"),
        env.CALCOM_WEBHOOK_SECRET,
      )
    )
      throw new AppError(401, "Invalid signature.");
    let raw;
    try {
      raw = JSON.parse(body);
    } catch {
      throw new AppError(400, "Invalid payload.");
    }
    const event = webhookSchema.parse(raw);
    const services = container();
    if (env.SCHEDULING_PROVIDER === "calcom") {
      const payload = event.payload;
      const organizerEmail = payload.organizer?.email?.toLowerCase();
      const presenter = env.CALCOM_PRESENTERS.find(
        (host) =>
          host.eventTypeId === payload.eventTypeId &&
          (!host.email || host.email === organizerEmail) &&
          (!host.organizerUsername ||
            host.organizerUsername ===
              payload.organizer?.username?.toLowerCase()),
      );
      if (!presenter || !organizerEmail) return json({ received: true });
      const value = payload.metadata?.bookingReference;
      const reference =
        typeof value === "string"
          ? verifyCalReference(
              value,
              services.secret,
              Date.parse(event.createdAt),
            )
          : null;
      if (reference && reference.eventTypeId !== presenter.eventTypeId)
        return json({ received: true });
      await services.bookings.apply(event, {
        presenter: organizerEmail,
        reference: reference || undefined,
      });
    } else {
      await services.bookings.apply(event);
    }
    after(async () => {
      try {
        await services.outbox.execute();
      } catch {
        reportFailure("WEBHOOK_OUTBOX_FAILED");
      }
    });
    return json({ received: true });
  });
}
