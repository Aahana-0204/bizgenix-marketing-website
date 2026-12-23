import { z } from "zod";
import { AppError } from "@/application/CreateOrUpdateLead";
import { container } from "@/composition/container";
import { handle, json } from "@/infrastructure/http";
import { googleScheduling } from "@/composition/google-calendar";
import { env } from "@/config/server";
import { mongoServices } from "@/composition/mongo";
import { AdminAvailability } from "@/application/admin/availability";
import { salesCalendar } from "@/infrastructure/admin/context";
import { AdminError } from "@/application/admin/errors";
export const runtime = "nodejs";
export async function GET(request: Request) {
  return handle(async () => {
    if (env.MONGODB_URI) {
      const q = Object.fromEntries(new URL(request.url).searchParams);
      const from = z.iso.date().parse(q.from || q.date),
        to = z.iso.date().parse(q.to || q.date || q.from);
      const services = await mongoServices();
      const ip =
        request.headers.get("x-forwarded-for")?.split(",")[0].trim() || "local";
      if (!(await services.limiter.allowAvailability(ip)))
        throw new AdminError(
          429,
          "RATE_LIMITED",
          "Too many calendar checks. Try again later.",
          true,
        );
      const result = await new AdminAvailability(
        services.connection,
        salesCalendar(services.connection),
      ).list(from, to);
      if (
        !result.slots.length &&
        !result.bookedSlots.length &&
        result.issues.length
      )
        throw new AdminError(
          422,
          "CALENDAR_NOT_SHARED",
          result.issues.map((i) => i.message).join(" "),
        );
      const hosts = await services.models.Host.find().lean();
      const publicSlot = (s: (typeof result.slots)[number]) => ({
        ...s,
        startAt: s.startUtc,
        endAt: s.endUtc,
        presenter: hosts.find((h) => h._id === s.hostId)!.email,
      });
      const slots = result.slots.map(publicSlot);
      const bookedSlots = result.bookedSlots.map(publicSlot);
      const groups = Object.entries(
        Object.groupBy(slots, (s) => s.startAt),
      ).map(([startAt, availableHosts]) => ({
        startAt,
        hosts: availableHosts,
      }));
      return json({ ...result, slots, bookedSlots, groups });
    }
    const query = z
      .object({ date: z.iso.date() })
      .parse(Object.fromEntries(new URL(request.url).searchParams));
    const ip =
      request.headers.get("x-forwarded-for")?.split(",")[0].trim() || "local";
    if (!(await container().availabilityLimiter.allowAvailability(ip)))
      throw new AppError(
        429,
        "Too many calendar checks. Please try again in a few minutes.",
      );
    const result = await googleScheduling().availabilityOverview(query.date);
    return json({ ...result, timezone: "Asia/Kolkata" });
  });
}
