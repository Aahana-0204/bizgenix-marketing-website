import { randomUUID } from "node:crypto";
import type { Connection } from "mongoose";
import { mongoModels } from "@/infrastructure/mongodb/models";
import { hash } from "@/lib/security";
import { fathomPayload, type FathomPayload } from "@/shared/post-meeting";
import { AdminError } from "@/application/admin/errors";
import { logger } from "@/infrastructure/logger";

export function meetCode(url?: string | null) {
  try {
    const value = new URL(url || "");
    if (
      value.protocol !== "https:" ||
      value.hostname !== "meet.google.com" ||
      value.port
    )
      return null;
    const code = value.pathname.replace(/\/$/, "").slice(1).toLowerCase();
    return /^[a-z0-9-]+$/.test(code) ? code : null;
  } catch {
    return null;
  }
}
export async function receiveFathom(
  connection: Connection,
  eventId: string,
  raw: string,
) {
  const payload = fathomPayload.parse(JSON.parse(raw)),
    recordingId = String(payload.recording_id),
    payloadHash = hash(raw);
  const { FathomEvent, FathomRecording, OutboxJob } = mongoModels(connection);
  const prior = await FathomEvent.findById(eventId);
  if (prior) {
    if (prior.payloadHash !== payloadHash)
      throw new AdminError(
        409,
        "WEBHOOK_ID_CONFLICT",
        "This event ID was previously received with different content.",
      );
    return { duplicate: true };
  }
  const session = await connection.startSession();
  try {
    await session.withTransaction(async () => {
      await FathomEvent.create([{ _id: eventId, recordingId, payloadHash }], {
        session,
      });
      await FathomRecording.updateOne(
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
        { $setOnInsert: { type: "FATHOM_INGEST", payload: { recordingId } } },
        { upsert: true, session },
      );
    });
    return { duplicate: false };
  } catch (e) {
    if ((e as { code?: number }).code === 11000) {
      const accepted = await FathomEvent.findById(eventId);
      if (accepted?.payloadHash === payloadHash) return { duplicate: true };
    }
    throw e;
  } finally {
    await session.endSession();
  }
}
export async function findRecordingMeeting(
  connection: Connection,
  payload: FathomPayload,
) {
  const code = meetCode(payload.meeting_url);
  if (!code) return { meeting: null, reason: "NO_GOOGLE_MEET_LINK" };
  const { Meeting } = mongoModels(connection);
  const start = new Date(payload.scheduled_start_time),
    end = new Date(payload.scheduled_end_time);
  const matches = await Meeting.find({
    meetLink: {
      $regex: `^https://meet\\.google\\.com/${code}(?:[/?#].*)?$`,
      $options: "i",
    },
    deletedAt: null,
    status: { $in: ["confirmed", "completed", "transcribed", "analyzed"] },
    startUtc: { $lt: end },
    endUtc: { $gt: start },
  }).limit(3);
  if (matches.length !== 1)
    return {
      meeting: null,
      reason: matches.length ? "AMBIGUOUS_MEETING_LINK" : "NO_MATCHING_MEETING",
    };
  if (
    matches[0].fathomMeetingId &&
    matches[0].fathomMeetingId !== String(payload.recording_id)
  )
    return { meeting: null, reason: "MEETING_ALREADY_LINKED" };
  return { meeting: matches[0], reason: null };
}
export async function linkRecording(
  connection: Connection,
  recordingId: string,
  meetingId: string,
  adminId: string,
) {
  const { Meeting, FathomRecording, OutboxJob } = mongoModels(connection),
    session = await connection.startSession();
  try {
    await session.withTransaction(async () => {
      const recording =
        await FathomRecording.findById(recordingId).session(session);
      const meeting = await Meeting.findOne({
        _id: meetingId,
        deletedAt: null,
        status: { $in: ["confirmed", "completed", "transcribed", "analyzed"] },
      }).session(session);
      if (!recording || !meeting)
        throw new AdminError(
          404,
          "MATCH_NOT_FOUND",
          "Recording or eligible meeting not found.",
        );
      if (
        recording.matchedMeetingId &&
        recording.matchedMeetingId !== meetingId
      )
        throw new AdminError(
          409,
          "RECORDING_ALREADY_LINKED",
          "This recording is already linked to a different meeting.",
        );
      if (meeting.fathomMeetingId && meeting.fathomMeetingId !== recordingId)
        throw new AdminError(
          409,
          "MEETING_ALREADY_LINKED",
          "This meeting already has a different recording.",
        );
      await Meeting.updateOne(
        { _id: meetingId },
        { $set: { fathomMeetingId: recordingId } },
        { session },
      );
      await FathomRecording.updateOne(
        { _id: recordingId },
        {
          $set: {
            matchedMeetingId: meetingId,
            matchSource: "manual",
            linkedBy: adminId,
            state: "pending",
            reason: null,
          },
        },
        { session },
      );
      await OutboxJob.create(
        [
          {
            type: "FATHOM_INGEST",
            payload: { recordingId },
            idempotencyKey: `fathom-retry:${recordingId}:${randomUUID()}`,
          },
        ],
        { session },
      );
    });
  } finally {
    await session.endSession();
  }
}
export async function markUnmatched(
  connection: Connection,
  recordingId: string,
  reason: string,
) {
  const { FathomRecording, FathomEvent } = mongoModels(connection);
  await FathomRecording.updateOne(
    { _id: recordingId },
    { $set: { state: "unmatched", reason } },
  );
  await FathomEvent.updateMany(
    { recordingId, processedAt: null },
    { $set: { processedAt: new Date() } },
  );
  logger.warn(
    { code: "FATHOM_RECORDING_UNMATCHED", recordingId, reason },
    "Fathom recording needs an admin match",
  );
}
