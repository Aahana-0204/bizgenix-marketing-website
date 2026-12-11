import { z } from "zod";
import { AppError } from "@/application/CreateOrUpdateLead";
import { container } from "@/composition/container";
import { googleScheduling } from "@/composition/google-calendar";
import { handle, json, readJson } from "@/infrastructure/http";

export const runtime = "nodejs";
export const maxDuration = 30;

const holdSchema = z.object({ holdToken: z.uuid({ version: "v4" }) });

export async function POST(request: Request) {
  return handle(async () => {
    const { holdToken, startAt, presenter } = holdSchema
      .extend({ startAt: z.iso.datetime(), presenter: z.email() })
      .parse(await readJson(request));
    const ip =
      request.headers.get("x-forwarded-for")?.split(",")[0].trim() || "local";
    if (!(await container().availabilityLimiter.allowAvailability(ip)))
      throw new AppError(
        429,
        "Too many calendar requests. Please try again in a few minutes.",
      );
    const { expiresAt, provider } = await googleScheduling().holdSlot(
      holdToken,
      startAt,
      presenter,
    );
    return json({
      expiresInMs: Math.max(0, expiresAt.getTime() - Date.now()),
      provider,
    });
  });
}

export async function DELETE(request: Request) {
  return handle(async () => {
    const { holdToken } = holdSchema.parse(await readJson(request));
    await googleScheduling().releaseSlot(holdToken);
    return json({ released: true });
  });
}
