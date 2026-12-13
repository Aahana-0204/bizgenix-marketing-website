import { env } from "@/config/server";
import { handle, json, readBody } from "@/infrastructure/http";
import { verifyFathomWebhook } from "@/infrastructure/fathom/webhook";
import { receiveFathom } from "@/application/post-meeting/ingestion";
import { mongoConnection } from "@/infrastructure/mongodb/client";
import { AppError } from "@/application/CreateOrUpdateLead";
export const runtime = "nodejs";
export async function POST(request: Request) {
  return handle(async () => {
    if (!env.FATHOM_WEBHOOK_SECRET)
      throw new AppError(503, "Fathom webhook verification is not configured.");
    const raw = await readBody(request, 8 * 1024 * 1024);
    if (!verifyFathomWebhook(raw, request.headers, env.FATHOM_WEBHOOK_SECRET))
      throw new AppError(401, "Invalid Fathom webhook signature.");
    try {
      JSON.parse(raw);
    } catch {
      throw new AppError(400, "Invalid JSON.");
    }
    const result = await receiveFathom(
      await mongoConnection(),
      request.headers.get("webhook-id")!,
      raw,
    );
    // Acknowledge durable receipt only. The existing outbox/cron owns slow work.
    return json({ received: true, ...result });
  });
}
