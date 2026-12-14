import { randomUUID } from "node:crypto";
import type { Connection } from "mongoose";
import { mongoModels } from "@/infrastructure/mongodb/models";
import type { FathomClient } from "@/infrastructure/fathom/client";
import { fathomPayload } from "@/shared/post-meeting";

// API reconciliation never creates a FathomEvent: those are actual signed receipts.
export async function reconcileFathom(
  connection: Connection,
  client: Pick<FathomClient, "meetings">,
  now = new Date(),
) {
  const { Setting, FathomRecording, OutboxJob } = mongoModels(connection);
  const key = "fathomApiSync",
    leaseToken = randomUUID();
  try {
    await Setting.updateOne(
      { key },
      { $setOnInsert: { value: {} } },
      { upsert: true },
    );
  } catch (error) {
    if ((error as { code?: number }).code !== 11000) throw error;
  }
  const state = await Setting.findOneAndUpdate(
    {
      key,
      $and: [
        {
          $or: [
            { "value.leaseExpiresAt": { $exists: false } },
            { "value.leaseExpiresAt": { $lte: now } },
          ],
        },
        {
          $or: [
            { "value.nextPollAt": { $exists: false } },
            { "value.nextPollAt": { $lte: now } },
          ],
        },
      ],
    },
    {
      $set: {
        "value.leaseToken": leaseToken,
        "value.leaseExpiresAt": new Date(now.getTime() + 120000),
      },
    },
    { returnDocument: "after" },
  );
  if (!state) return { imported: 0, skipped: true };
  let imported = 0,
    invalid = 0;
  try {
    const value = state.value as { createdAfter?: string; cursor?: string };
    const createdAfter =
      value.createdAfter ||
      new Date(now.getTime() - 30 * 86400000).toISOString();
    const page = await client.meetings(createdAfter, value.cursor);
    for (const item of page.items) {
      const parsed = fathomPayload.safeParse(item);
      if (!parsed.success) {
        invalid++;
        continue;
      }
      const payload = parsed.data,
        recordingId = String(payload.recording_id);
      if (Date.parse(payload.recording_end_time) > now.getTime()) continue;
      const session = await connection.startSession();
      try {
        await session.withTransaction(async () => {
          const saved = await FathomRecording.updateOne(
            { _id: recordingId },
            {
              $setOnInsert: {
                title: payload.title,
                meetingUrl: payload.meeting_url || null,
                fathomUrl: payload.url,
                scheduledStartUtc: new Date(payload.scheduled_start_time),
                scheduledEndUtc: new Date(payload.scheduled_end_time),
                recordingEndUtc: new Date(payload.recording_end_time),
                payload,
              },
            },
            { upsert: true, session },
          );
          await OutboxJob.updateOne(
            { idempotencyKey: `fathom-ingest:${recordingId}` },
            {
              $setOnInsert: { type: "FATHOM_INGEST", payload: { recordingId } },
            },
            { upsert: true, session },
          );
          if (saved.upsertedCount) imported++;
        });
      } finally {
        await session.endSession();
      }
    }
    await Setting.updateOne(
      { key, "value.leaseToken": leaseToken },
      {
        $set: {
          "value.cursor": page.next_cursor || null,
          "value.createdAfter": page.next_cursor
            ? createdAfter
            : new Date(now.getTime() - 30 * 86400000).toISOString(),
          "value.lastSuccessAt": now,
          "value.lastErrorCode": null,
          "value.invalidRecords": invalid,
          "value.nextPollAt": new Date(now.getTime() + 60000),
        },
      },
    );
    return { imported, invalid, morePages: Boolean(page.next_cursor) };
  } catch (error) {
    await Setting.updateOne(
      { key, "value.leaseToken": leaseToken },
      {
        $set: {
          "value.lastErrorCode":
            (error as { code?: string }).code || "FATHOM_SYNC_FAILED",
          "value.nextPollAt": new Date(now.getTime() + 60000),
        },
      },
    );
    throw error;
  } finally {
    await Setting.updateOne(
      { key, "value.leaseToken": leaseToken },
      { $unset: { "value.leaseToken": "", "value.leaseExpiresAt": "" } },
    );
  }
}
