import type { Connection } from "mongoose";
import { mongoModels } from "@/infrastructure/mongodb/models";
import { FathomClient } from "@/infrastructure/fathom/client";
import {
  fathomPayload,
  transcriptSchema,
  transcriptGraceMinutes,
} from "@/shared/post-meeting";
import { findRecordingMeeting, markUnmatched } from "./ingestion";
import { queueAnalysis } from "./analysis";
import { JobFailure } from "@/application/JobFailure";
import { hash } from "@/lib/security";

export async function queueThankYou(
  connection: Connection,
  meetingId: string,
  now = new Date(),
) {
  const { Meeting, OutboxJob, MeetingOperation, Host } =
      mongoModels(connection),
    session = await connection.startSession();
  try {
    await session.withTransaction(async () => {
      const meeting = await Meeting.findOne({
        _id: meetingId,
        deletedAt: null,
        status: { $in: ["confirmed", "completed", "transcribed", "analyzed"] },
        thankYouSentAt: null,
        thankYouQueuedAt: null,
        $or: [
          { endUtc: { $lte: now } },
          { completedAt: { $lte: now, $ne: null } },
        ],
      }).session(session);
      if (!meeting) return;
      await Host.updateOne(
        { _id: meeting.hostId },
        { $inc: { bookingRevision: 1 } },
        { session },
      );
      if (await MeetingOperation.exists({ _id: meetingId }).session(session))
        return;
      if (meeting.status === "confirmed") {
        meeting.status = "completed";
        meeting.completedAt = meeting.endUtc;
      }
      meeting.thankYouQueuedAt = now;
      await meeting.save({ session });
      await OutboxJob.updateOne(
        { idempotencyKey: `thankyou:${meetingId}` },
        {
          $setOnInsert: {
            type: "THANK_YOU_EMAIL",
            payload: { meetingId, leadId: meeting.leadId },
          },
        },
        { upsert: true, session },
      );
    });
  } finally {
    await session.endSession();
  }
}
export async function ingestRecording(
  connection: Connection,
  recordingId: string,
  fathom: FathomClient,
) {
  const { FathomRecording, FathomEvent, Meeting, MeetingOperation, Host } =
    mongoModels(connection);
  const recording =
    await FathomRecording.findById(recordingId).select("+payload");
  if (!recording) return;
  const payload = fathomPayload.parse(recording.payload);
  try {
    const match =
      recording.matchSource === "manual" && recording.matchedMeetingId
        ? {
            meeting: await Meeting.findOne({
              _id: recording.matchedMeetingId,
              deletedAt: null,
              status: {
                $in: ["confirmed", "completed", "transcribed", "analyzed"],
              },
            }),
            reason: "MANUAL_MATCH_INACTIVE",
          }
        : await findRecordingMeeting(connection, payload);
    if (!match.meeting) {
      await markUnmatched(
        connection,
        recordingId,
        match.reason || "NO_MATCHING_MEETING",
      );
      return;
    }
    const meeting = match.meeting;
    if (await MeetingOperation.exists({ _id: meeting._id }))
      throw new JobFailure(
        "MEETING_CHANGE_PENDING",
        "Wait for the pending calendar operation before linking the recording.",
      );
    if (meeting.fathomMeetingId && meeting.fathomMeetingId !== recordingId) {
      await markUnmatched(connection, recordingId, "MEETING_ALREADY_LINKED");
      return;
    }
    const end = new Date(payload.recording_end_time);
    if (end.getTime() > Date.now() + 300000)
      throw new JobFailure(
        "INVALID_RECORDING_END",
        "Fathom recording end is in the future.",
        false,
      );
    const linking = await connection.startSession();
    try {
      await linking.withTransaction(async () => {
        await Host.updateOne(
          { _id: meeting.hostId },
          { $inc: { bookingRevision: 1 } },
          { session: linking },
        );
        const current = await Meeting.findOne({
          _id: meeting._id,
          deletedAt: null,
          status: {
            $in: ["confirmed", "completed", "transcribed", "analyzed"],
          },
        }).session(linking);
        if (
          !current ||
          (current.fathomMeetingId && current.fathomMeetingId !== recordingId)
        )
          throw new JobFailure(
            "MEETING_CHANGED",
            "The meeting cannot be linked to this recording.",
            false,
          );
        if (
          await MeetingOperation.exists({ _id: meeting._id }).session(linking)
        )
          throw new JobFailure(
            "MEETING_CHANGE_PENDING",
            "A calendar operation is pending.",
          );
        current.fathomMeetingId = recordingId;
        current.completedAt = current.completedAt || end;
        if (current.status === "confirmed") current.status = "completed";
        await current.save({ session: linking });
        await FathomRecording.updateOne(
          { _id: recordingId },
          {
            $set: {
              matchedMeetingId: meeting._id,
              state: "pending",
              reason: null,
            },
          },
          { session: linking },
        );
      });
    } finally {
      await linking.endSession();
    }
    // Thank-you scheduling is independent of transcript/API availability.
    await queueThankYou(connection, meeting._id);
    const segments = payload.transcript?.length
      ? transcriptSchema.parse(payload.transcript)
      : await fathom.transcript(recordingId);
    if (
      !segments.length &&
      Date.now() < end.getTime() + transcriptGraceMinutes * 60000
    )
      throw new JobFailure(
        "TRANSCRIPT_NOT_READY",
        "No transcript content is available yet.",
      );
    const text = segments
        .map(
          (item) =>
            `[${item.timestamp}] ${item.speaker.display_name}: ${item.text}`,
        )
        .join("\n"),
      transcriptHash = hash(text);
    const session = await connection.startSession();
    try {
      await session.withTransaction(async () => {
        const current = await Meeting.findOne({
          _id: meeting._id,
          deletedAt: null,
          status: {
            $in: ["confirmed", "completed", "transcribed", "analyzed"],
          },
        }).session(session);
        if (
          !current ||
          (current.fathomMeetingId && current.fathomMeetingId !== recordingId)
        )
          throw new JobFailure(
            "MEETING_CHANGED",
            "The meeting changed before the recording could be saved.",
            false,
          );
        if (
          await MeetingOperation.exists({ _id: meeting._id }).session(session)
        )
          throw new JobFailure(
            "MEETING_CHANGE_PENDING",
            "A calendar operation is pending.",
          );
        // Duplicate deliveries never replace an existing transcript or analysis.
        // An empty capture may be replaced by late speech without discarding
        // the earlier insufficient-content analysis or its prompt history.
        if (
          current.transcript == null ||
          (current.transcript === "" && text.trim().length > 0)
        ) {
          current.fathomMeetingId = recordingId;
          current.completedAt = current.completedAt || end;
          current.transcript = text;
          current.transcriptSegments = segments;
          current.transcriptHash = transcriptHash;
          current.transcribedAt = new Date();
          current.status = "transcribed";
          current.autoAnalysisQueuedAt = null;
          await current.save({ session });
        }
        await FathomRecording.updateOne(
          { _id: recordingId },
          {
            $set: {
              state: "matched",
              matchedMeetingId: meeting._id,
              reason: null,
            },
          },
          { session },
        );
        await FathomEvent.updateMany(
          { recordingId, processedAt: null },
          { $set: { processedAt: new Date() } },
          { session },
        );
      });
    } finally {
      await session.endSession();
    }
    await queueThankYou(connection, meeting._id);
    const current = await Meeting.findById(meeting._id).orFail();
    await queueAnalysis(
      connection,
      meeting._id,
      "system",
      `auto:${meeting._id}:${current.transcriptHash}`,
    );
  } catch (error) {
    await FathomRecording.updateOne(
      { _id: recordingId, state: { $ne: "matched" } },
      {
        $set: {
          state: "failed",
          reason:
            error instanceof JobFailure
              ? `${error.code}: ${error.message}`
              : "Recording processing failed; retry after checking the server configuration.",
        },
      },
    );
    throw error;
  }
}
export async function schedulePostMeetings(
  connection: Connection,
  now = new Date(),
) {
  const { Meeting } = mongoModels(connection);
  const due = await Meeting.find({
    deletedAt: null,
    status: { $in: ["confirmed", "completed", "transcribed", "analyzed"] },
    thankYouQueuedAt: null,
    thankYouSentAt: null,
    $or: [{ endUtc: { $lte: now } }, { completedAt: { $lte: now, $ne: null } }],
  })
    .sort({ endUtc: 1 })
    .limit(50);
  for (const meeting of due) await queueThankYou(connection, meeting._id, now);
  const transcribed = await Meeting.find({
    deletedAt: null,
    status: "transcribed",
    autoAnalysisQueuedAt: null,
    transcriptHash: { $ne: null },
  }).limit(20);
  for (const meeting of transcribed)
    await queueAnalysis(
      connection,
      meeting._id,
      "system",
      `auto:${meeting._id}:${meeting.transcriptHash}`,
    );
  return { thankYouQueued: due.length, analysisQueued: transcribed.length };
}
