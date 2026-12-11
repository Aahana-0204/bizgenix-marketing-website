import { createHmac } from "node:crypto";
import { after } from "next/server";
import { z } from "zod";
import { AppError } from "@/application/CreateOrUpdateLead";
import { container } from "@/composition/container";
import { googleScheduling } from "@/composition/google-calendar";
import { env } from "@/config/server";
import { handle, json, readJson } from "@/infrastructure/http";
import { reportFailure } from "@/infrastructure/logger";
import { safeEqual } from "@/lib/security";

export const runtime = "nodejs";
export const maxDuration = 60;

function authorize(request: Request) {
  const secret =
    env.BOOKING_ADMIN_SECRET ??
    (env.CRON_SECRET && env.CRON_SECRET.length >= 32
      ? createHmac("sha256", env.CRON_SECRET)
          .update("bizgenix-booking-admin")
          .digest("hex")
      : undefined);
  if (
    !secret ||
    !safeEqual(request.headers.get("authorization") || "", `Bearer ${secret}`)
  )
    throw new AppError(401, "Enter the booking admin key.");
}

const bookingUid = z.string().regex(/^manual:manual-[a-f0-9]{64}$/);

export async function GET(request: Request) {
  return handle(async () => {
    authorize(request);
    const { date, month, presenter, editingUid } = z
      .object({
        date: z.iso.date(),
        month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/),
        presenter: z.email(),
        editingUid: bookingUid.optional(),
      })
      .parse(Object.fromEntries(new URL(request.url).searchParams));
    return json(
      await googleScheduling().adminCalendar(
        date,
        month,
        presenter,
        editingUid,
      ),
    );
  });
}

const bookingVersion = { uid: bookingUid, updatedAt: z.iso.datetime() };

export async function PATCH(request: Request) {
  return handle(async () => {
    authorize(request);
    const input = z
      .discriminatedUnion("action", [
        z.object({
          ...bookingVersion,
          action: z.literal("markInvitationSent"),
        }),
        z.object({
          ...bookingVersion,
          action: z.literal("reschedule"),
          presenter: z.email(),
          startAt: z.iso.datetime(),
        }),
      ])
      .parse(await readJson(request));
    const scheduler = googleScheduling();

    if (input.action === "markInvitationSent") {
      await scheduler.markInvitationSent(input.uid, input.updatedAt);
    } else {
      await scheduler.rescheduleManual(
        input.uid,
        input.updatedAt,
        input.presenter,
        input.startAt,
      );
      after(async () => {
        try {
          await container().outbox.execute();
        } catch {
          reportFailure("DEMO_RESCHEDULE_OUTBOX_FAILED");
        }
      });
    }
    return json({ ok: true });
  });
}
