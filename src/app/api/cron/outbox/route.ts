import { container } from "@/composition/container";
import { env } from "@/config/server";
import { handle, json } from "@/infrastructure/http";
import { safeEqual } from "@/lib/security";
import { AppError } from "@/application/CreateOrUpdateLead";
import { googleScheduling } from "@/composition/google-calendar";
import { reportFailure } from "@/infrastructure/logger";
import { mongoServices } from "@/composition/mongo";
import { salesCalendar } from "@/infrastructure/admin/context";
import { AdminMeetings } from "@/application/admin/meetings";
import { schedulePostMeetings } from "@/application/post-meeting/pipeline";
import { reconcileFathom } from "@/application/post-meeting/reconcile";
import { FathomClient } from "@/infrastructure/fathom/client";
export const runtime = "nodejs";
export const maxDuration = 60;
async function process(request: Request) {
  return handle(async () => {
    if (
      !env.CRON_SECRET ||
      !safeEqual(
        request.headers.get("authorization") || "",
        `Bearer ${env.CRON_SECRET}`,
      )
    )
      throw new AppError(401, "Unauthorized.");
    if (env.MONGODB_URI) {
      const services = await mongoServices();
      const postMeeting = await schedulePostMeetings(services.connection);
      let fathom: unknown = { skipped: true };
      if (env.FATHOM_API_KEY) {
        try {
          fathom = await reconcileFathom(
            services.connection,
            new FathomClient(env.FATHOM_API_KEY),
          );
        } catch {
          reportFailure("FATHOM_RECONCILIATION_FAILED");
          fathom = { error: "FATHOM_RECONCILIATION_FAILED" };
        }
      }
      const pending = await services.models.MeetingOperation.find({
        $or: [
          { leaseExpiresAt: null },
          { leaseExpiresAt: { $lt: new Date() } },
        ],
        updatedAt: { $lt: new Date(Date.now() - 120000) },
      })
        .sort({ createdAt: 1 })
        .limit(1);
      for (const operation of pending) {
        try {
          await new AdminMeetings(
            services.connection,
            salesCalendar(services.connection),
          ).resume(operation._id);
        } catch {
          reportFailure("MONGO_CALENDAR_RECOVERY_FAILED", operation._id);
        }
      }
      const result = await services.outbox.execute();
      await services.models.Setting.updateOne(
        { key: "postMeetingWorker" },
        {
          $set: {
            value: { lastRunAt: new Date(), ...result, postMeeting, fathom },
          },
        },
        { upsert: true },
      );
      return json({ ...result, postMeeting, fathom });
    }
    if (
      env.SCHEDULING_PROVIDER === "google" &&
      env.DATABASE_URL &&
      env.GOOGLE_CLIENT_ID
    ) {
      try {
        const recovery = await googleScheduling().reconcilePending();
        if (recovery.failed)
          reportFailure("GOOGLE_PENDING_BOOKING_RECOVERY_FAILED");
      } catch {
        reportFailure("GOOGLE_PENDING_BOOKING_RECOVERY_FAILED");
      }
    }
    return json(await container().outbox.execute());
  });
}
export const POST = process;
// Vercel Cron invokes GET; external schedulers can use POST.
export const GET = process;
