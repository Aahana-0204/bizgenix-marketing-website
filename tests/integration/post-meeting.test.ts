import { randomUUID } from "node:crypto";
import mongoose, { type Connection } from "mongoose";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import {
  beforeAll,
  beforeEach,
  afterAll,
  describe,
  it,
  expect,
  vi,
} from "vitest";
import {
  ensureMongoIndexes,
  mongoModels,
} from "@/infrastructure/mongodb/models";
import { receiveFathom } from "@/application/post-meeting/ingestion";
import {
  ingestRecording,
  queueThankYou,
  schedulePostMeetings,
} from "@/application/post-meeting/pipeline";
import { sendThankYou } from "@/application/post-meeting/thank-you";
import {
  activePrompt,
  publishPrompt,
} from "@/application/post-meeting/prompts";
import {
  queueAnalysis,
  analyzeMeeting,
} from "@/application/post-meeting/analysis";
import { postMeetingAdmin } from "@/application/post-meeting/admin";
import { JobFailure } from "@/application/JobFailure";
import type { FathomClient } from "@/infrastructure/fathom/client";
import type { AnalysisClient } from "@/infrastructure/llm/client";
import type {
  ThankYouSender,
  ThankYouMessage,
} from "@/infrastructure/email/thank-you";
import type { FathomPayload } from "@/shared/post-meeting";
import { indiaDate } from "@/domain/scheduling";
import { composePrompt } from "@/shared/prompt-editor";
import { MongoLeadRepository } from "@/infrastructure/mongodb/repositories";
import { leadSchema } from "@/shared/schemas";
import { reconcileFathom } from "@/application/post-meeting/reconcile";
vi.mock("server-only", () => ({}));
vi.mock("@/infrastructure/logger", () => ({
  logger: { warn: vi.fn(), error: vi.fn() },
  reportFailure: vi.fn(),
}));
let replica: MongoMemoryReplSet,
  connection: Connection,
  models: ReturnType<typeof mongoModels>;
beforeAll(async () => {
  replica = await MongoMemoryReplSet.create({
    replSet: { count: 1, storageEngine: "wiredTiger" },
  });
  connection = await mongoose
    .createConnection(replica.getUri("post_meeting_tests"), {
      autoIndex: false,
    })
    .asPromise();
  models = await ensureMongoIndexes(connection);
}, 180000);
beforeEach(async () => {
  for (const model of Object.values(models))
    await model.collection.deleteMany({});
});
afterAll(async () => {
  await connection?.close();
  await replica?.stop();
});
const segments = [
  {
    speaker: {
      display_name: "Buyer",
      matched_calendar_invitee_email: "buyer@example.test",
    },
    text: "We have budget and need a CRM this month. Please send a proposal.",
    timestamp: "00:01:02",
  },
];
const result = {
  verdict: "interested",
  score: 85,
  reasons: ["Explicit budget and evaluation intent."],
  summary: "Buyer needs a CRM soon.",
  nextStep: "Send a proposal.",
};
async function fixture(
  options: { inline?: boolean; url?: string | null } = {},
) {
  const host = await models.Host.create({
    name: "Khushi",
    email: "khushi@example.test",
    calendarId: "khushi@example.test",
  });
  const lead = await models.Lead.create({
    dedupeKey: randomUUID(),
    kind: "DEMO_BOOKING",
    fullName: "Test Buyer",
    companyName: "Example Company",
    email: "buyer@example.test",
    phoneE164: "+919876543210",
    consentAt: new Date(),
    consentSource: "test",
    status: "BOOKED",
    assignedHostId: host._id,
  });
  const day = indiaDate(new Date(Date.now() - 86400000)),
    start = new Date(`${day}T10:30:00+05:30`),
    end = new Date(start.getTime() + 1800000);
  const meeting = await models.Meeting.create({
    leadId: lead._id,
    hostId: host._id,
    requestKey: randomUUID(),
    startUtc: start,
    endUtc: end,
    status: "confirmed",
    googleEventId: randomUUID(),
    meetLink: "https://meet.google.com/abc-defg-hij",
  });
  const payload: FathomPayload = {
    recording_id: 123456,
    title: "CRM discovery",
    meeting_title: "CRM discovery",
    meeting_type: null,
    url: "https://fathom.video/calls/different-id",
    share_url: "https://fathom.video/share/test",
    meeting_url:
      options.url === undefined
        ? "https://meet.google.com/abc-defg-hij?authuser=0"
        : options.url,
    created_at: new Date().toISOString(),
    scheduled_start_time: start.toISOString(),
    scheduled_end_time: end.toISOString(),
    recording_start_time: new Date(start.getTime() + 60000).toISOString(),
    recording_end_time: new Date(end.getTime() - 60000).toISOString(),
    calendar_invitees_domains_type: "one_or_more_external",
    shared_with: "single_team",
    recorded_by: {
      name: "Khushi",
      email: host.email,
      email_domain: "example.test",
      team: "Sales",
    },
    transcript_language: "en",
    calendar_invitees: [],
    ...(options.inline === false ? {} : { transcript: segments }),
  };
  const fetchTranscript = vi.fn(async () => segments),
    fathom = { transcript: fetchTranscript } as unknown as FathomClient;
  const raw = JSON.stringify(payload);
  async function ingest() {
    await receiveFathom(connection, "msg_fixture", raw);
    await ingestRecording(connection, "123456", fathom);
    return models.Meeting.findById(meeting._id).orFail();
  }
  return {
    host,
    lead,
    meeting,
    payload,
    raw,
    fathom,
    fetchTranscript,
    ingest,
    day,
  };
}
const llm = (generate: AnalysisClient["generate"]): AnalysisClient => ({
  provider: "test",
  model: "test-model",
  generate,
});

describe("Durable Fathom idempotency and matching", () => {
  it("waits for late speech inside the empty-transcript grace period", async () => {
    const f = await fixture({ inline: false });
    f.payload.recording_end_time = new Date(Date.now() - 60000).toISOString();
    f.fetchTranscript.mockResolvedValueOnce([]).mockResolvedValue(segments);
    await receiveFathom(
      connection,
      "QA-empty-pending",
      JSON.stringify(f.payload),
    );
    await expect(
      ingestRecording(connection, "123456", f.fathom),
    ).rejects.toMatchObject({ code: "TRANSCRIPT_NOT_READY" });
    expect(await models.AnalysisRun.countDocuments()).toBe(0);
    await ingestRecording(connection, "123456", f.fathom);
    expect((await models.Meeting.findById(f.meeting._id))?.status).toBe(
      "transcribed",
    );
    expect(await models.AnalysisRun.countDocuments()).toBe(1);
  });
  it("classifies an ended empty capture as unclear once and upgrades late speech while retaining history", async () => {
    const f = await fixture({ inline: false });
    f.fetchTranscript.mockResolvedValue([]);
    await f.ingest();
    const empty = await models.Meeting.findById(f.meeting._id).orFail();
    expect(empty.transcript).toBe("");
    const run = await models.AnalysisRun.findOne().orFail(),
      generate = vi.fn(async () => JSON.stringify(result));
    await analyzeMeeting(connection, run._id, llm(generate));
    expect(generate).not.toHaveBeenCalled();
    expect((await models.Analysis.findOne().orFail()).toObject()).toMatchObject(
      { verdict: "unclear", score: 0, provider: "local" },
    );
    await ingestRecording(connection, "123456", f.fathom);
    expect((await models.Meeting.findById(f.meeting._id))?.status).toBe(
      "analyzed",
    );
    expect(await models.AnalysisRun.countDocuments()).toBe(1);
    f.fetchTranscript.mockResolvedValue(segments);
    await ingestRecording(connection, "123456", f.fathom);
    const newer = await models.AnalysisRun.findOne({ revision: 2 }).orFail();
    await analyzeMeeting(connection, newer._id, llm(generate));
    expect(generate).toHaveBeenCalledTimes(1);
    expect(await models.Analysis.countDocuments()).toBe(2);
    expect((await models.Meeting.findById(f.meeting._id))?.analysisStatus).toBe(
      "analyzed",
    );
  });
  it("does not invent interest from a one-word transcript", async () => {
    const f = await fixture();
    f.payload.transcript = [
      {
        speaker: { display_name: "QA-Buyer" },
        timestamp: "00:00:01",
        text: "Hi",
      },
    ];
    await receiveFathom(connection, "QA-short", JSON.stringify(f.payload));
    await ingestRecording(connection, "123456", f.fathom);
    const run = await models.AnalysisRun.findOne().orFail(),
      generate = vi.fn(async () => JSON.stringify(result));
    await analyzeMeeting(connection, run._id, llm(generate));
    expect(generate).not.toHaveBeenCalled();
    expect((await models.Analysis.findOne())?.verdict).toBe("unclear");
  });
  it("deduplicates concurrent webhook deliveries transactionally", async () => {
    const f = await fixture();
    const replies = await Promise.all([
      receiveFathom(connection, "msg_duplicate", f.raw),
      receiveFathom(connection, "msg_duplicate", f.raw),
    ]);
    expect(replies.map((r) => r.duplicate).sort()).toEqual([false, true]);
    expect(await models.FathomEvent.countDocuments()).toBe(1);
    expect(await models.FathomRecording.countDocuments()).toBe(1);
    expect(
      await models.OutboxJob.countDocuments({ type: "FATHOM_INGEST" }),
    ).toBe(1);
    await receiveFathom(connection, "msg_different_delivery", f.raw);
    expect(
      await models.OutboxJob.countDocuments({ type: "FATHOM_INGEST" }),
    ).toBe(1);
  });
  it("rejects a reused event ID with a different signed body", async () => {
    const f = await fixture();
    await receiveFathom(connection, "msg_conflict", f.raw);
    await expect(
      receiveFathom(
        connection,
        "msg_conflict",
        JSON.stringify({ ...f.payload, title: "Changed" }),
      ),
    ).rejects.toMatchObject({ code: "WEBHOOK_ID_CONFLICT" });
  });
  it("matches Meet links, stores transcript, and queues each side effect once", async () => {
    const f = await fixture();
    const saved = await f.ingest();
    expect(saved.fathomMeetingId).toBe("123456");
    expect(saved.status).toBe("transcribed");
    expect(saved.completedAt).toBeInstanceOf(Date);
    expect(saved.transcript).toContain("[00:01:02] Buyer:");
    await ingestRecording(connection, "123456", f.fathom);
    expect(
      await models.OutboxJob.countDocuments({ type: "THANK_YOU_EMAIL" }),
    ).toBe(1);
    expect(await models.AnalysisRun.countDocuments()).toBe(1);
    expect(
      await models.OutboxJob.countDocuments({ type: "ANALYZE_MEETING" }),
    ).toBe(1);
    expect(
      (await models.FathomEvent.findById("msg_fixture"))!.processedAt,
    ).toBeInstanceOf(Date);
  });
  it("fetches a missing transcript using the recording ID", async () => {
    const f = await fixture({ inline: false });
    await f.ingest();
    expect(f.fetchTranscript).toHaveBeenCalledWith("123456");
    expect((await models.Meeting.findById(f.meeting._id))!.status).toBe(
      "transcribed",
    );
  });
  it("keeps unmatched recordings without emailing or analyzing a guessed lead", async () => {
    const f = await fixture({ url: null });
    await f.ingest();
    expect((await models.FathomRecording.findById("123456"))!.state).toBe(
      "unmatched",
    );
    expect(
      (await models.Meeting.findById(f.meeting._id))!.fathomMeetingId,
    ).toBeNull();
    expect(
      await models.OutboxJob.countDocuments({
        type: { $in: ["THANK_YOU_EMAIL", "ANALYZE_MEETING"] },
      }),
    ).toBe(0);
    expect(f.fetchTranscript).not.toHaveBeenCalled();
  });
  it("does not guess when two eligible meetings share the same join URL", async () => {
    const f = await fixture();
    const host = await models.Host.create({
      name: "Pranesh",
      email: "pranesh@example.test",
      calendarId: "pranesh@example.test",
    });
    await models.Meeting.create({
      leadId: f.lead._id,
      hostId: host._id,
      requestKey: randomUUID(),
      startUtc: f.meeting.startUtc,
      endUtc: f.meeting.endUtc,
      status: "confirmed",
      meetLink: f.meeting.meetLink,
    });
    await f.ingest();
    expect((await models.FathomRecording.findById("123456"))!.reason).toBe(
      "AMBIGUOUS_MEETING_LINK",
    );
  });
  it("supports an audited manual link using the app's Google event ID", async () => {
    const f = await fixture({ url: null });
    await f.ingest();
    const response = await postMeetingAdmin(
      connection,
      "test-admin",
      ["recordings", "123456", "link"],
      new Request("http://localhost/api/admin/recordings/123456/link", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Origin: "http://localhost",
        },
        body: JSON.stringify({ googleEventId: f.meeting.googleEventId }),
      }),
      { fathom: true, webhook: true, llm: true, email: true },
    );
    expect(response!.status).toBe(200);
    await ingestRecording(connection, "123456", f.fathom);
    expect((await models.FathomRecording.findById("123456"))!.linkedBy).toBe(
      "test-admin",
    );
    expect((await models.Meeting.findById(f.meeting._id))!.status).toBe(
      "transcribed",
    );
  });
  it("marks completion and queues thank-you even when transcript fetching fails", async () => {
    const f = await fixture({ inline: false });
    f.fetchTranscript.mockRejectedValue(
      new JobFailure("FATHOM_NOT_CONFIGURED", "Missing key", false),
    );
    await receiveFathom(connection, "msg_fixture", f.raw);
    await expect(
      ingestRecording(connection, "123456", f.fathom),
    ).rejects.toMatchObject({ code: "FATHOM_NOT_CONFIGURED" });
    const saved = await models.Meeting.findById(f.meeting._id).orFail();
    expect(saved.status).toBe("completed");
    expect(saved.fathomMeetingId).toBe("123456");
    expect(
      await models.OutboxJob.countDocuments({ type: "THANK_YOU_EMAIL" }),
    ).toBe(1);
  });
});

describe("End-time and thank-you delivery guarantees", () => {
  it("automatically discovers a missed webhook, resumes pagination and deduplicates later webhook delivery", async () => {
    const f = await fixture();
    const now = new Date();
    const meetings = vi
      .fn()
      .mockResolvedValueOnce({ items: [f.payload], next_cursor: "QA-next" })
      .mockResolvedValue({ items: [f.payload], next_cursor: null });
    await Promise.all([
      reconcileFathom(connection, { meetings }, now),
      reconcileFathom(connection, { meetings }, now),
    ]);
    expect(meetings).toHaveBeenCalledTimes(1);
    expect(await models.FathomRecording.countDocuments()).toBe(1);
    expect(await models.FathomEvent.countDocuments()).toBe(0);
    expect(
      await models.OutboxJob.countDocuments({ type: "FATHOM_INGEST" }),
    ).toBe(1);
    await reconcileFathom(
      connection,
      { meetings },
      new Date(now.getTime() + 60001),
    );
    expect(meetings.mock.calls[1][1]).toBe("QA-next");
    await receiveFathom(
      connection,
      "QA-later-real-delivery",
      JSON.stringify(f.payload),
    );
    expect(
      await models.OutboxJob.countDocuments({ type: "FATHOM_INGEST" }),
    ).toBe(1);
    expect(await models.FathomEvent.countDocuments()).toBe(1);
    await f.ingest();
    expect((await models.Meeting.findById(f.meeting._id))!.status).toBe(
      "transcribed",
    );
    expect(
      await models.OutboxJob.countDocuments({ type: "ANALYZE_MEETING" }),
    ).toBe(1);
    expect(
      await models.OutboxJob.countDocuments({ type: "THANK_YOU_EMAIL" }),
    ).toBe(1);
  });
  it("releases the reconciliation lease on provider failure and retries without losing the page", async () => {
    const now = new Date();
    const meetings = vi
      .fn()
      .mockRejectedValueOnce(
        new JobFailure("FATHOM_HTTP_429", "QA rate limited"),
      )
      .mockResolvedValue({ items: [], next_cursor: null });
    await expect(
      reconcileFathom(connection, { meetings }, now),
    ).rejects.toMatchObject({ code: "FATHOM_HTTP_429" });
    const state = await models.Setting.findOne({ key: "fathomApiSync" });
    expect(state!.value).not.toHaveProperty("leaseToken");
    expect(state!.value).toHaveProperty("lastErrorCode", "FATHOM_HTTP_429");
    await reconcileFathom(
      connection,
      { meetings },
      new Date(now.getTime() + 60001),
    );
    expect(meetings).toHaveBeenCalledTimes(2);
  });
  it("sends once to the Work email captured by the booking form, not the sales or host email", async () => {
    const f = await fixture();
    const lead = await new MongoLeadRepository(connection).save(
      leadSchema.parse({
        kind: "DEMO_BOOKING",
        full_name: "QA-Work Email Buyer",
        company_name: "QA-Work Email Company",
        work_email: "QA-Buyer@Example.test",
        mobile: "9876543210",
        consent: true,
      }),
      "QA-work-email-recipient",
    );
    await models.Meeting.updateOne(
      { _id: f.meeting._id },
      { $set: { leadId: lead.id } },
    );
    await queueThankYou(connection, f.meeting._id);
    const send = vi.fn(async () => ({ id: "QA-work-email-delivery" }));
    const sender = { from: "sales@example.test", send };
    await sendThankYou(connection, f.meeting._id, sender);
    await sendThankYou(connection, f.meeting._id, sender);
    expect(send).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledWith(
      expect.objectContaining({
        from: "sales@example.test",
        to: "qa-buyer@example.test",
      }),
      `thankyou:${f.meeting._id}`,
    );
    const saved = await models.Meeting.findById(f.meeting._id).orFail();
    expect(saved.thankYouSentAt).toBeInstanceOf(Date);
  });
  it("schedules one email after the end, excluding cancelled/future meetings", async () => {
    const f = await fixture();
    await Promise.all([
      queueThankYou(connection, f.meeting._id),
      queueThankYou(connection, f.meeting._id),
    ]);
    expect(
      await models.OutboxJob.countDocuments({ type: "THANK_YOU_EMAIL" }),
    ).toBe(1);
    expect((await models.Meeting.findById(f.meeting._id))!.status).toBe(
      "completed",
    );
    await models.Meeting.create({
      leadId: f.lead._id,
      hostId: f.host._id,
      requestKey: randomUUID(),
      startUtc: new Date(Date.now() + 86400000),
      endUtc: new Date(Date.now() + 88200000),
      status: "confirmed",
    });
    await schedulePostMeetings(connection);
    expect(
      await models.OutboxJob.countDocuments({ type: "THANK_YOU_EMAIL" }),
    ).toBe(1);
  });
  it("freezes the message and recovers an ambiguous Resend response once", async () => {
    const f = await fixture();
    await queueThankYou(connection, f.meeting._id);
    const sent = new Map<string, ThankYouMessage>(),
      calls: ThankYouMessage[] = [];
    let lose = true;
    const sender: ThankYouSender = {
      from: "sales@example.test",
      send: async (message, key) => {
        calls.push(message);
        if (!sent.has(key)) sent.set(key, message);
        if (lose) {
          lose = false;
          throw new JobFailure("EMAIL_RESULT_UNVERIFIED", "Lost response");
        }
        return { id: "email-test" };
      },
    };
    await expect(
      sendThankYou(connection, f.meeting._id, sender),
    ).rejects.toMatchObject({ code: "EMAIL_RESULT_UNVERIFIED" });
    await models.Setting.updateOne(
      { key: "thankYouTemplate" },
      { $set: { value: { subject: "New subject", text: "Changed template" } } },
    );
    await sendThankYou(connection, f.meeting._id, sender);
    await sendThankYou(connection, f.meeting._id, sender);
    expect(sent.size).toBe(1);
    expect(calls).toHaveLength(2);
    expect(calls[0]).toEqual(calls[1]);
    expect(calls[1].subject).not.toBe("New subject");
    const saved = await models.Meeting.findById(f.meeting._id).orFail();
    expect(saved.thankYouSentAt).toBeInstanceOf(Date);
    expect(saved.thankYouProviderId).toBe("email-test");
  });
  it("refuses an automatic resend beyond the provider's idempotency window", async () => {
    const f = await fixture();
    await queueThankYou(connection, f.meeting._id);
    const send = vi.fn(async () => {
      throw new JobFailure("EMAIL_RESULT_UNVERIFIED", "Lost response");
    });
    const sender = { from: "sales@example.test", send };
    await expect(
      sendThankYou(
        connection,
        f.meeting._id,
        sender,
        new Date(Date.now() - 24 * 3600000),
      ),
    ).rejects.toThrow();
    await expect(
      sendThankYou(connection, f.meeting._id, sender),
    ).rejects.toMatchObject({ code: "EMAIL_NEEDS_REVIEW", retryable: false });
    expect(send).toHaveBeenCalledTimes(1);
    expect((await models.Meeting.findById(f.meeting._id))!.thankYouState).toBe(
      "needs_review",
    );
  });
});

describe("Prompt snapshots and validated analysis history", () => {
  it("marks exhausted transport retries failed so an admin can request a new run", async () => {
    const f = await fixture();
    await f.ingest();
    const run = await models.AnalysisRun.findOne().orFail();
    await expect(
      analyzeMeeting(
        connection,
        run._id,
        llm(async () => {
          throw new JobFailure("LLM_UNAVAILABLE", "Provider unavailable");
        }),
        true,
      ),
    ).rejects.toMatchObject({ code: "LLM_UNAVAILABLE" });
    expect((await models.AnalysisRun.findById(run._id))!.status).toBe("failed");
  });
  it("serializes prompt publications and retains immutable older text", async () => {
    const original = await activePrompt(connection);
    await Promise.all([
      publishPrompt(
        connection,
        "Judge budget and urgency carefully.",
        "admin-a",
      ),
      publishPrompt(
        connection,
        "Judge fit and decision-making authority.",
        "admin-b",
      ),
    ]);
    expect(await models.Prompt.countDocuments()).toBe(3);
    expect(await models.Prompt.countDocuments({ isActive: true })).toBe(1);
    expect((await models.Prompt.findById(original._id))!.text).toBe(
      original.text,
    );
  });
  it("retries invalid JSON once, pins prompt version, and keeps rerun history", async () => {
    const f = await fixture();
    await f.ingest();
    const run = await models.AnalysisRun.findOne().orFail();
    const newer = await publishPrompt(
      connection,
      "A new budget and fit judging policy.",
      "test-admin",
    );
    let calls = 0;
    const generate = vi.fn<AnalysisClient["generate"]>(async () =>
      ++calls === 1 ? "not JSON" : JSON.stringify(result),
    );
    await analyzeMeeting(connection, run._id, llm(generate));
    expect(generate).toHaveBeenCalledTimes(2);
    expect(generate.mock.calls[1][2]).toBe(true);
    expect((await models.Analysis.findOne())!.promptVersion).toBe(
      run.promptVersion,
    );
    const next = await queueAnalysis(
      connection,
      f.meeting._id,
      "test-admin",
      `manual:${randomUUID()}`,
    );
    await analyzeMeeting(
      connection,
      next._id,
      llm(async () =>
        JSON.stringify({ ...result, verdict: "not_interested", score: 10 }),
      ),
    );
    const history = await models.Analysis.find().sort({ revision: 1 });
    expect(history).toHaveLength(2);
    expect(history[1].promptVersion).toBe(newer.version);
    expect(
      (await models.Meeting.findById(f.meeting._id))!.currentAnalysisId,
    ).toBe(history[1]._id);
  });
  it("fails permanently after two invalid results without marking analyzed", async () => {
    const f = await fixture();
    await f.ingest();
    const run = await models.AnalysisRun.findOne().orFail(),
      generate = vi.fn(async () => JSON.stringify({ ...result, score: 500 }));
    await expect(
      analyzeMeeting(connection, run._id, llm(generate)),
    ).rejects.toMatchObject({
      code: "INVALID_ANALYSIS_JSON",
      retryable: false,
    });
    expect(generate).toHaveBeenCalledTimes(2);
    expect((await models.AnalysisRun.findById(run._id))!.status).toBe("failed");
    expect((await models.Meeting.findById(f.meeting._id))!.status).toBe(
      "transcribed",
    );
    await expect(
      analyzeMeeting(connection, run._id, llm(generate)),
    ).rejects.toMatchObject({ code: "INVALID_ANALYSIS_JSON" });
    expect(generate).toHaveBeenCalledTimes(2);
    expect(await models.Analysis.countDocuments()).toBe(0);
    const failed = await models.Meeting.findById(f.meeting._id).orFail();
    expect(failed.analysisStatus).toBe("analysis_failed");
    expect(failed.analysisError).toContain("INVALID_ANALYSIS_JSON");
    const rerun = await queueAnalysis(
      connection,
      f.meeting._id,
      "QA-admin",
      randomUUID(),
    );
    expect((await models.Meeting.findById(f.meeting._id))?.analysisStatus).toBe(
      "queued",
    );
    await analyzeMeeting(
      connection,
      rerun._id,
      llm(async () => JSON.stringify(result)),
    );
    expect(
      (await models.Meeting.findById(f.meeting._id))?.analysisError,
    ).toBeNull();
  });
  it("does not let an older in-flight run replace a newer successful result", async () => {
    const f = await fixture();
    await f.ingest();
    const old = await models.AnalysisRun.findOne().orFail(),
      newer = await queueAnalysis(
        connection,
        f.meeting._id,
        "test-admin",
        randomUUID(),
      );
    let resolve: (value: string) => void = () => {};
    let started: () => void = () => {};
    const ready = new Promise<void>((r) => {
      started = r;
    });
    const waiting = analyzeMeeting(
      connection,
      old._id,
      llm(() => {
        started();
        return new Promise<string>((r) => {
          resolve = r;
        });
      }),
    );
    await ready;
    await analyzeMeeting(
      connection,
      newer._id,
      llm(async () => JSON.stringify({ ...result, score: 95 })),
    );
    resolve(JSON.stringify({ ...result, score: 20 }));
    await waiting;
    const latest = await models.Analysis.findOne({ runId: newer._id }).orFail();
    expect(
      (await models.Meeting.findById(f.meeting._id))!.currentAnalysisId,
    ).toBe(latest._id);
    expect(await models.Analysis.countDocuments()).toBe(2);
  });
  it("returns joined upcoming meetings in order and excludes past, cancelled and deleted records", async () => {
    const f = await fixture();
    const base = Date.now() + 86400000;
    for (const [offset, status, deletedAt] of [
      [4, "confirmed", null],
      [2, "confirmed", null],
      [1, "cancelled", null],
      [3, "confirmed", new Date()],
    ] as const) {
      const start = base + offset * 3600000;
      await models.Meeting.create({
        leadId: f.lead._id,
        hostId: f.host._id,
        requestKey: randomUUID(),
        startUtc: new Date(start),
        endUtc: new Date(start + 1800000),
        status,
        deletedAt,
        transcript: "QA-private transcript must not appear in dashboard data",
      });
    }
    await models.Host.create({
      name: "QA-Inactive",
      email: "qa-inactive@example.test",
      calendarId: "qa-inactive@example.test",
      isActive: false,
    });
    const response = await postMeetingAdmin(
      connection,
      "test-admin",
      ["dashboard"],
      new Request(
        `http://localhost/api/admin/dashboard?from=${f.day}&to=${f.day}`,
      ),
      { fathom: true, webhook: true, llm: true, email: true },
    );
    const data = await response!.json();
    expect(data.overview).toEqual({ activeHosts: 1, unmatchedRecordings: 0 });
    expect(data.upcoming).toHaveLength(2);
    expect(
      data.upcoming.map((row: { startUtc: string }) => row.startUtc),
    ).toEqual([
      new Date(base + 2 * 3600000).toISOString(),
      new Date(base + 4 * 3600000).toISOString(),
    ]);
    expect(data.upcoming[0]).toMatchObject({
      leadName: "Test Buyer",
      companyName: "Example Company",
      hostName: "Khushi",
    });
    expect(JSON.stringify(data)).not.toContain("QA-private transcript");
  });
  it("counts today's workload at IST boundaries and filters hosts before the upcoming limit", async () => {
    const f = await fixture(),
      day = indiaDate();
    const other = await models.Host.create({
      name: "QA-Other host",
      email: "qa-other@example.test",
      calendarId: "qa-other@example.test",
    });
    const midnight = Date.parse(`${day}T00:00:00+05:30`);
    const add = async (
      hostId: string,
      start: number,
      status: "confirmed" | "completed" | "cancelled",
      deletedAt: Date | null = null,
    ) =>
      models.Meeting.create({
        leadId: f.lead._id,
        hostId,
        requestKey: randomUUID(),
        startUtc: new Date(start),
        endUtc: new Date(start + 1800000),
        status,
        deletedAt,
        googleEventId: randomUUID(),
      });
    await add(f.host._id, midnight + 15 * 60000, "completed");
    await add(f.host._id, midnight + 23 * 3600000 + 45 * 60000, "confirmed");
    await add(f.host._id, midnight - 60000, "completed");
    await add(f.host._id, midnight + 86400000, "completed");
    await add(f.host._id, midnight + 12 * 3600000, "cancelled");
    await add(f.host._id, midnight + 11 * 3600000, "confirmed", new Date());
    for (let index = 0; index < 6; index++)
      await add(
        f.host._id,
        midnight + 2 * 86400000 + index * 3600000,
        "confirmed",
      );
    const distant = await add(other._id, midnight + 7 * 86400000, "confirmed");
    const get = async (hostId?: string) => {
      const response = await postMeetingAdmin(
        connection,
        "QA-admin",
        ["dashboard"],
        new Request(
          `http://localhost/api/admin/dashboard?from=${day}&to=${day}${hostId ? `&hostId=${hostId}` : ""}`,
        ),
        { fathom: false, webhook: false, llm: false, email: false },
      );
      return response!.json();
    };
    const all = await get();
    expect(all.today).toMatchObject({ date: day, meetings: 2 });
    const lateIsFuture = midnight + 23 * 3600000 + 45 * 60000 >= Date.now();
    expect(all.today.upcoming).toBe(lateIsFuture ? 1 : 0);
    expect(all.hostLoad).toContainEqual({
      hostId: f.host._id,
      name: "Khushi",
      meetings: 2,
      minutes: 60,
    });
    expect(all.hostLoad).toContainEqual({
      hostId: other._id,
      name: "QA-Other host",
      meetings: 0,
      minutes: 0,
    });
    expect(all.upcoming).toHaveLength(5);
    expect(
      all.upcoming.some(
        (meeting: { _id: string }) => meeting._id === distant._id,
      ),
    ).toBe(false);
    const filtered = await get(other._id);
    expect(filtered.upcoming).toHaveLength(1);
    expect(filtered.upcoming[0]).toMatchObject({
      _id: distant._id,
      hostId: other._id,
      hostName: "QA-Other host",
    });
    expect(filtered.counts).toEqual(all.counts);
  });
  it("sends the published judging parameters and transcript to the analysis provider", async () => {
    const f = await fixture();
    await f.ingest();
    const compiled = composePrompt(
      "QA: Judge only explicit purchase evidence from the stored transcript.",
      [
        {
          name: "Budget",
          description: "QA approved spending commitment",
          weight: 70,
        },
        {
          name: "Urgency",
          description: "QA requested launch deadline",
          weight: 30,
        },
      ],
    );
    const prompt = await publishPrompt(connection, compiled, "QA-admin");
    const run = await queueAnalysis(
      connection,
      f.meeting._id,
      "QA-admin",
      randomUUID(),
    );
    const requests: { prompt: string; transcript: string }[] = [];
    await analyzeMeeting(
      connection,
      run._id,
      llm(async (prompt, transcript) => {
        requests.push({ prompt, transcript });
        return JSON.stringify(result);
      }),
    );
    expect(requests).toHaveLength(1);
    expect(requests[0].prompt).toBe(compiled);
    expect(requests[0].transcript).toContain("We have budget");
    const analysis = await models.Analysis.findOne({ runId: run._id }).orFail();
    expect(analysis.promptVersion).toBe(prompt.version);
    expect(await models.Prompt.countDocuments({ isActive: true })).toBe(1);
    expect(await models.Prompt.countDocuments()).toBe(2);
  });
  it("counts the current verdict once rather than counting analysis history", async () => {
    const f = await fixture();
    await f.ingest();
    const initial = await models.AnalysisRun.findOne().orFail();
    await analyzeMeeting(
      connection,
      initial._id,
      llm(async () => JSON.stringify(result)),
    );
    const next = await queueAnalysis(
      connection,
      f.meeting._id,
      "test-admin",
      randomUUID(),
    );
    await analyzeMeeting(
      connection,
      next._id,
      llm(async () =>
        JSON.stringify({ ...result, verdict: "not_interested", score: 5 }),
      ),
    );
    const response = await postMeetingAdmin(
      connection,
      "test-admin",
      ["dashboard"],
      new Request(
        `http://localhost/api/admin/dashboard?from=${f.day}&to=${f.day}`,
      ),
      { fathom: true, webhook: true, llm: true, email: true },
    );
    expect((await response!.json()).counts).toEqual({
      interested: 0,
      not_interested: 1,
      unclear: 0,
      unanalyzed: 0,
    });
  });
});
