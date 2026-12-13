import type { Connection } from "mongoose";
import type { Delivery, Job } from "@/domain/models";
import { JobFailure } from "@/application/JobFailure";
import type { FathomClient } from "@/infrastructure/fathom/client";
import type { AnalysisClient } from "@/infrastructure/llm/client";
import type { ThankYouSender } from "@/infrastructure/email/thank-you";
import { ingestRecording } from "./pipeline";
import { analyzeMeeting } from "./analysis";
import { sendThankYou } from "./thank-you";
import { backoff } from "@/lib/security";
export class PostMeetingDelivery implements Delivery {
  constructor(
    private connection: Connection,
    private legacy: Delivery,
    private fathom: FathomClient,
    private llm: AnalysisClient,
    private mail: ThankYouSender,
  ) {}
  async send(job: Job) {
    if (job.type === "FATHOM_INGEST") {
      if (!job.payload.recordingId)
        throw new JobFailure("INVALID_JOB", "Recording ID is required.", false);
      return ingestRecording(
        this.connection,
        job.payload.recordingId,
        this.fathom,
      );
    }
    if (job.type === "THANK_YOU_EMAIL") {
      if (!job.payload.meetingId)
        throw new JobFailure("INVALID_JOB", "Meeting ID is required.", false);
      return sendThankYou(this.connection, job.payload.meetingId, this.mail);
    }
    if (job.type === "ANALYZE_MEETING") {
      if (!job.payload.analysisRunId)
        throw new JobFailure(
          "INVALID_JOB",
          "Analysis run ID is required.",
          false,
        );
      return analyzeMeeting(
        this.connection,
        job.payload.analysisRunId,
        this.llm,
        backoff(job.attempts) === null,
      );
    }
    return this.legacy.send(job);
  }
}
