import { z } from "zod";
import { env } from "@/config/server";
import { handle, json, readJson } from "@/infrastructure/http";
import { authorizeScheduling } from "@/infrastructure/google/authorize-lead";
import { createCalReference } from "@/lib/cal-booking-reference";
import { AppError } from "@/application/CreateOrUpdateLead";

export async function POST(request: Request) {
  return handle(async () => {
    const input = z
      .object({
        leadId: z.string().min(1).max(100),
        presenterId: z.string().min(1).max(40),
      })
      .parse(await readJson(request));
    const presenter = env.CALCOM_PRESENTERS.find(
      ({ id }) => id === input.presenterId,
    );
    if (
      env.SCHEDULING_PROVIDER !== "calcom" ||
      !env.CALCOM_WEBHOOK_SECRET ||
      !presenter
    )
      throw new AppError(
        503,
        "This calendar is unavailable. Please try another presenter.",
      );
    const { services, attempt } = await authorizeScheduling(
      request,
      input.leadId,
    );
    if (!services.db)
      throw new AppError(503, "Online booking is unavailable in this preview.");
    return json({
      reference: createCalReference(
        input.leadId,
        presenter.eventTypeId,
        new Date(attempt),
        services.secret,
      ),
    });
  });
}
