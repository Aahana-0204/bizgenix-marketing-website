import { z } from "zod";
import { after } from "next/server";
import { handle, json, readJson } from "@/infrastructure/http";
import { authorizeScheduling } from "@/infrastructure/google/authorize-lead";
import { googleScheduling } from "@/composition/google-calendar";
import { reportFailure } from "@/infrastructure/logger";
import { env } from "@/config/server";
import { mongoServices } from "@/composition/mongo";
import { verifyStatusToken, hash } from "@/lib/security";
import { AdminError } from "@/application/admin/errors";
import { AdminMeetings } from "@/application/admin/meetings";
import { salesCalendar } from "@/infrastructure/admin/context";
export const runtime = "nodejs";
export const maxDuration = 60;
export async function POST(request: Request) {
  return handle(async () => {
    const input = z
      .object({
        leadId: z.string().min(1).max(100),
        startAt: z.iso.datetime(),
        presenter: z.email(),
      })
      .parse(await readJson(request));
    if (env.MONGODB_URI) {
      const services = await mongoServices();
      const token =
        request.headers.get("authorization")?.replace(/^Bearer /, "") || "";
      const attempt = verifyStatusToken(input.leadId, token, services.secret);
      if (!attempt)
        throw new AdminError(
          401,
          "UNAUTHORIZED",
          "Your booking session expired. Submit your details again.",
        );
      const lead = await services.leads.find(input.leadId);
      if (!lead || lead.kind !== "DEMO_BOOKING")
        throw new AdminError(404, "LEAD_NOT_FOUND", "Enquiry not found.");
      const host = await services.models.Host.findOne({
        email: input.presenter,
        isActive: true,
      });
      if (!host)
        throw new AdminError(409, "SLOT_TAKEN", "Choose an available host.");
      const booking = await new AdminMeetings(
        services.connection,
        salesCalendar(services.connection),
      ).create({
        leadId: lead.id,
        hostId: host._id,
        startUtc: input.startAt,
        notes: "",
        requestKey: hash(
          `${lead.id}:${attempt.toISOString()}:${host._id}:${input.startAt}`,
        ),
      });
      if (!booking || booking.status !== "confirmed")
        throw new AdminError(
          409,
          "BOOKING_FAILED",
          "This booking is not confirmed. Choose another time.",
        );
      after(async () => {
        try {
          await services.outbox.execute();
        } catch {
          reportFailure("MONGO_BOOKING_OUTBOX_FAILED");
        }
      });
      return json({
        status: "CONFIRMED",
        uid: `google:${booking.googleEventId}`,
        startAt: booking.startUtc.toISOString(),
        timezone: "Asia/Kolkata",
        meetingUrl: booking.meetLink,
        presenter: host.email,
        hostName: host.name,
      });
    }
    const { services, attempt } = await authorizeScheduling(
      request,
      input.leadId,
    );
    const booking = await googleScheduling().book(
      input.leadId,
      attempt,
      input.startAt,
      input.presenter,
    );
    after(async () => {
      try {
        await services.outbox.execute();
      } catch {
        reportFailure("GOOGLE_BOOKING_OUTBOX_FAILED");
      }
    });
    return json(booking);
  });
}
