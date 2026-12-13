import type { Connection } from "mongoose";
import { mongoModels } from "@/infrastructure/mongodb/models";
import { activePrompt } from "./prompts";
import { AdminError } from "@/application/admin/errors";
import { JobFailure } from "@/application/JobFailure";
import { parseAnalysis, insufficientTranscript } from "@/shared/post-meeting";
import type { AnalysisClient } from "@/infrastructure/llm/client";

export async function queueAnalysis(
  connection: Connection,
  meetingId: string,
  requestedBy: string,
  requestKey: string,
) {
  const { Meeting, AnalysisRun, OutboxJob } = mongoModels(connection),
    prompt = await activePrompt(connection),
    session = await connection.startSession();
  try {
    return await session.withTransaction(async () => {
      const prior = await AnalysisRun.findOne({ requestKey }).session(session);
      if (prior) return prior;
      const meeting = await Meeting.findOne({
        _id: meetingId,
        deletedAt: null,
        status: { $in: ["transcribed", "analyzed"] },
      }).session(session);
      if (typeof meeting?.transcript !== "string" || !meeting.transcriptHash)
        throw new AdminError(
          409,
          "TRANSCRIPT_REQUIRED",
          "A stored transcript is required before analysis.",
        );
      meeting.analysisRevision += 1;
      meeting.analysisStatus = "queued";
      meeting.analysisError = null;
      if (requestedBy === "system") meeting.autoAnalysisQueuedAt = new Date();
      await meeting.save({ session });
      const [run] = await AnalysisRun.create(
        [
          {
            meetingId,
            requestKey,
            promptVersion: prompt.version,
            promptText: prompt.text,
            transcript: meeting.transcript,
            transcriptHash: meeting.transcriptHash,
            revision: meeting.analysisRevision,
            requestedBy,
          },
        ],
        { session },
      );
      await OutboxJob.create(
        [
          {
            type: "ANALYZE_MEETING",
            payload: {
              meetingId,
              leadId: meeting.leadId,
              analysisRunId: run._id,
            },
            idempotencyKey: `analysis:${run._id}`,
          },
        ],
        { session },
      );
      return run;
    });
  } finally {
    await session.endSession();
  }
}
export async function analyzeMeeting(
  connection: Connection,
  runId: string,
  client: AnalysisClient,
  finalAttempt = false,
) {
  const { AnalysisRun, Analysis, Meeting } = mongoModels(connection);
  const run = await AnalysisRun.findById(runId).select(
    "+promptText +transcript +rawResponses",
  );
  if (!run || run.status === "succeeded") return;
  if (run.invalidAttempts >= 2)
    throw new JobFailure(
      "INVALID_ANALYSIS_JSON",
      "Analysis failed validation after one retry.",
      false,
    );
  const meeting = await Meeting.findOne({
    _id: run.meetingId,
    deletedAt: null,
    status: { $in: ["transcribed", "analyzed"] },
  });
  if (!meeting) {
    await AnalysisRun.updateOne(
      { _id: runId },
      {
        $set: {
          status: "failed",
          error: "Meeting is no longer eligible for analysis.",
        },
      },
    );
    return;
  }
  const insufficient = insufficientTranscript(run.transcript);
  const provider = insufficient ? "local" : client.provider;
  const model = insufficient ? "insufficient-transcript-policy" : client.model;
  await Meeting.updateOne(
    {
      _id: run.meetingId,
      analysisRevision: run.revision,
      status: { $in: ["transcribed", "analyzed"] },
      deletedAt: null,
    },
    { $set: { analysisStatus: "processing", analysisError: null } },
  );
  await AnalysisRun.updateOne(
    { _id: runId },
    {
      $set: {
        status: "processing",
        provider,
        model,
        error: null,
      },
    },
  );
  try {
    while (run.invalidAttempts < 2) {
      const raw = insufficient
        ? JSON.stringify(insufficient)
        : await client.generate(
            run.promptText,
            run.transcript,
            run.invalidAttempts > 0,
          );
      let result;
      try {
        result = parseAnalysis(raw);
      } catch {
        run.invalidAttempts += 1;
        await AnalysisRun.updateOne(
          { _id: runId },
          {
            $inc: { invalidAttempts: 1 },
            $push: { rawResponses: raw.slice(0, 64000) },
          },
        );
        if (run.invalidAttempts >= 2)
          throw new JobFailure(
            "INVALID_ANALYSIS_JSON",
            "Analysis failed JSON/schema validation after one retry.",
            false,
          );
        continue;
      }
      const session = await connection.startSession();
      try {
        await session.withTransaction(async () => {
          const current = await Meeting.findOne({
            _id: run.meetingId,
            deletedAt: null,
            status: { $in: ["transcribed", "analyzed"] },
          }).session(session);
          if (!current)
            throw new JobFailure(
              "MEETING_INACTIVE",
              "Meeting is no longer eligible for analysis.",
              false,
            );
          const saved = await Analysis.findOneAndUpdate(
            { runId },
            {
              $setOnInsert: {
                meetingId: run.meetingId,
                promptVersion: run.promptVersion,
                revision: run.revision,
                ...result,
                rawResponse: raw,
                provider,
                model,
              },
            },
            {
              upsert: true,
              returnDocument: "after",
              runValidators: true,
              session,
            },
          );
          // An older in-flight run must never replace a newer successful result.
          if ((current.currentAnalysisRevision || 0) < run.revision)
            await Meeting.updateOne(
              { _id: run.meetingId },
              {
                $set: {
                  currentAnalysisId: saved._id,
                  currentAnalysisRevision: run.revision,
                  status: "analyzed",
                  analyzedAt: new Date(),
                  ...(current.analysisRevision === run.revision
                    ? { analysisStatus: "analyzed", analysisError: null }
                    : {}),
                },
              },
              { session },
            );
          await AnalysisRun.updateOne(
            { _id: runId },
            { $set: { status: "succeeded", error: null } },
            { session },
          );
        });
      } finally {
        await session.endSession();
      }
      return;
    }
  } catch (error) {
    const failed =
      finalAttempt || (error instanceof JobFailure && !error.retryable);
    const message =
      error instanceof JobFailure
        ? `${error.code}: ${error.message}`
        : "Analysis could not be persisted; the job will retry.";
    await AnalysisRun.updateOne(
      { _id: runId },
      {
        $set: {
          status: failed ? "failed" : "queued",
          error: message,
        },
      },
    );
    await Meeting.updateOne(
      {
        _id: run.meetingId,
        analysisRevision: run.revision,
        status: { $in: ["transcribed", "analyzed"] },
        deletedAt: null,
      },
      {
        $set: {
          analysisStatus: failed ? "analysis_failed" : "queued",
          analysisError: message,
        },
      },
    );
    throw error;
  }
}
