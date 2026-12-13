import { indiaDate } from "@/domain/scheduling";
import { randomUUID } from "node:crypto";
import type { Connection } from "mongoose";
import { z } from "zod";
import { mongoModels } from "@/infrastructure/mongodb/models";
import { emailTemplateInput, promptInput } from "@/shared/post-meeting";
import { activePrompt, publishPrompt, thankYouTemplate } from "./prompts";
import { queueAnalysis } from "./analysis";
import { linkRecording } from "./ingestion";
import { AdminError } from "@/application/admin/errors";
import { json, readJson } from "@/infrastructure/http";

export async function postMeetingAdmin(
  connection: Connection,
  adminId: string,
  path: string[],
  request: Request,
  configuration: {
    fathom: boolean;
    webhook: boolean;
    llm: boolean;
    email: boolean;
  },
) {
  const route = path.join("/"),
    method = request.method,
    models = mongoModels(connection);
  if (route === "prompts" && method === "GET") {
    const page = z.coerce
      .number()
      .int()
      .min(1)
      .max(10000)
      .default(1)
      .parse(new URL(request.url).searchParams.get("page") || undefined);
    const active = await activePrompt(connection);
    return json({
      active,
      prompts: await models.Prompt.find()
        .sort({ version: -1 })
        .skip((page - 1) * 20)
        .limit(20)
        .lean(),
      total: await models.Prompt.countDocuments(),
      page,
      pageSize: 20,
    });
  }
  if (route === "prompts" && method === "POST") {
    const input = promptInput.parse(await readJson(request));
    return json(await publishPrompt(connection, input.text, adminId), 201);
  }
  if (route === "settings/post-meeting" && method === "GET")
    return json({
      template: await thankYouTemplate(connection),
      configuration,
    });
  if (route === "settings/post-meeting" && method === "PATCH") {
    const value = emailTemplateInput.parse(await readJson(request));
    await models.Setting.updateOne(
      { key: "thankYouTemplate" },
      { $set: { value } },
      { upsert: true },
    );
    return json({ template: value });
  }
  if (route === "recordings" && method === "GET") {
    const query = z
      .object({
        page: z.coerce.number().int().min(1).max(10000).default(1),
        state: z.enum(["unmatched", "failed", "pending", "matched"]).optional(),
      })
      .parse(Object.fromEntries(new URL(request.url).searchParams));
    const match = query.state
      ? { state: query.state }
      : { state: { $in: ["unmatched", "failed", "pending"] as const } };
    const [recordings, total] = await Promise.all([
      models.FathomRecording.find(match)
        .sort({ createdAt: -1 })
        .skip((query.page - 1) * 30)
        .limit(30)
        .lean(),
      models.FathomRecording.countDocuments(match),
    ]);
    return json({ recordings, total, page: query.page, pageSize: 30 });
  }
  if (
    path[0] === "recordings" &&
    path.length === 3 &&
    path[2] === "link" &&
    method === "POST"
  ) {
    const input = z
      .object({
        meetingId: z.string().min(1).max(100).optional(),
        googleEventId: z.string().min(1).max(300).optional(),
      })
      .refine(
        (v) => Boolean(v.meetingId) !== Boolean(v.googleEventId),
        "Provide a meeting ID or Google event ID.",
      )
      .parse(await readJson(request));
    const meetingId =
      input.meetingId ||
      (
        await models.Meeting.findOne({
          googleEventId: input.googleEventId,
          deletedAt: null,
        })
      )?._id;
    if (!meetingId)
      throw new AdminError(
        404,
        "MEETING_NOT_FOUND",
        "No meeting has that Google event ID.",
      );
    await linkRecording(connection, path[1], meetingId, adminId);
    return json({ queued: true });
  }
  if (
    path[0] === "recordings" &&
    path.length === 3 &&
    path[2] === "retry" &&
    method === "POST"
  ) {
    const recording = await models.FathomRecording.findById(path[1]);
    if (!recording)
      throw new AdminError(404, "RECORDING_NOT_FOUND", "Recording not found.");
    await models.OutboxJob.create({
      type: "FATHOM_INGEST",
      payload: { recordingId: recording._id },
      idempotencyKey: `fathom-retry:${recording._id}:${randomUUID()}`,
    });
    await models.FathomRecording.updateOne(
      { _id: recording._id },
      { $set: { state: "pending", reason: null } },
    );
    return json({ queued: true });
  }
  if (
    path[0] === "meetings" &&
    path.length === 3 &&
    path[2] === "analysis" &&
    method === "POST"
  ) {
    const { requestKey } = z
      .object({ requestKey: z.uuid() })
      .parse(await readJson(request));
    const run = await queueAnalysis(
      connection,
      path[1],
      adminId,
      `manual:${path[1]}:${requestKey}`,
    );
    return json(
      { queued: true, runId: run._id, promptVersion: run.promptVersion },
      202,
    );
  }
  if (
    path[0] === "meetings" &&
    path.length === 3 &&
    path[2] === "automation" &&
    method === "GET"
  ) {
    const full =
      new URL(request.url).searchParams.get("includeTranscript") === "true";
    const meeting = await models.Meeting.findOne({
      _id: path[1],
      deletedAt: null,
    })
      .select(
        `status fathomMeetingId currentAnalysisId transcribedAt analysisStatus analysisError thankYouSentAt thankYouState automationError${full ? " transcript" : ""}`,
      )
      .lean();
    if (!meeting)
      throw new AdminError(404, "MEETING_NOT_FOUND", "Meeting not found.");
    return json({
      ...meeting,
      analyses: await models.Analysis.find({ meetingId: meeting._id })
        .sort({ revision: -1 })
        .lean(),
      analysisRuns: await models.AnalysisRun.find({ meetingId: meeting._id })
        .sort({ revision: -1 })
        .lean(),
      thankYouJob: await models.OutboxJob.findOne(
        { idempotencyKey: `thankyou:${meeting._id}` },
        { status: 1, lastError: 1, attempts: 1 },
      ).lean(),
    });
  }
  if (
    path[0] === "meetings" &&
    path.length === 3 &&
    path[2] === "retry-thank-you" &&
    method === "POST"
  ) {
    const meeting = await models.Meeting.findOne({
      _id: path[1],
      deletedAt: null,
    });
    if (!meeting)
      throw new AdminError(404, "MEETING_NOT_FOUND", "Meeting not found.");
    if (meeting.thankYouState === "needs_review")
      throw new AdminError(
        409,
        "EMAIL_NEEDS_REVIEW",
        "Review the original delivery with Resend; automatic resend is disabled.",
      );
    if (meeting.thankYouSentAt) return json({ sent: true });
    const job = await models.OutboxJob.findOneAndUpdate(
      { idempotencyKey: `thankyou:${meeting._id}`, status: "failed" },
      {
        $set: {
          status: "pending",
          attempts: 0,
          nextRunAt: new Date(),
          lastError: null,
        },
      },
      { returnDocument: "after" },
    );
    if (!job)
      throw new AdminError(
        409,
        "EMAIL_NOT_RETRYABLE",
        "The email is not failed or is already being processed.",
      );
    return json({ queued: true });
  }
  if (route === "dashboard" && method === "GET") {
    const query = z
      .object({
        from: z.iso.date(),
        to: z.iso.date(),
        hostId: z.string().min(1).max(100).optional(),
      })
      .parse(Object.fromEntries(new URL(request.url).searchParams));
    if (query.to < query.from)
      throw new AdminError(
        422,
        "INVALID_RANGE",
        "The end date must follow the start date.",
      );
    const now = new Date(),
      today = indiaDate(now),
      todayStart = new Date(`${today}T00:00:00+05:30`),
      todayEnd = new Date(todayStart.getTime() + 86400000);
    const [
      rows,
      activeHosts,
      unmatchedRecordings,
      upcoming,
      activeHostRows,
      todayRows,
    ] = await Promise.all([
      models.Meeting.aggregate([
        {
          $match: {
            deletedAt: null,
            status: {
              $in: ["confirmed", "completed", "transcribed", "analyzed"],
            },
            startUtc: {
              $gte: new Date(`${query.from}T00:00:00+05:30`),
              $lt: new Date(
                Date.parse(`${query.to}T00:00:00+05:30`) + 86400000,
              ),
            },
          },
        },
        {
          $lookup: {
            from: "analyses",
            localField: "currentAnalysisId",
            foreignField: "_id",
            as: "analysis",
          },
        },
        {
          $set: {
            verdict: {
              $ifNull: [{ $first: "$analysis.verdict" }, "unanalyzed"],
            },
          },
        },
        { $group: { _id: "$verdict", count: { $sum: 1 } } },
      ]),
      models.Host.countDocuments({ isActive: true, deletedAt: null }),
      models.FathomRecording.countDocuments({ state: "unmatched" }),
      models.Meeting.aggregate([
        {
          $match: {
            deletedAt: null,
            status: "confirmed",
            startUtc: { $gte: now },
            ...(query.hostId ? { hostId: query.hostId } : {}),
          },
        },
        { $sort: { startUtc: 1, _id: 1 } },
        { $limit: 5 },
        {
          $lookup: {
            from: "leads",
            localField: "leadId",
            foreignField: "_id",
            as: "lead",
          },
        },
        {
          $lookup: {
            from: "hosts",
            localField: "hostId",
            foreignField: "_id",
            as: "host",
          },
        },
        {
          $project: {
            _id: 1,
            startUtc: 1,
            endUtc: 1,
            status: 1,
            meetLink: 1,
            hostId: 1,
            leadName: {
              $ifNull: [
                { $arrayElemAt: ["$lead.fullName", 0] },
                "Lead unavailable",
              ],
            },
            companyName: {
              $ifNull: [{ $arrayElemAt: ["$lead.companyName", 0] }, "—"],
            },
            hostName: {
              $ifNull: [{ $arrayElemAt: ["$host.name", 0] }, "Unassigned host"],
            },
          },
        },
      ]),
      models.Host.find({ isActive: true, deletedAt: null })
        .select("_id name")
        .sort({ name: 1 })
        .lean(),
      models.Meeting.aggregate([
        {
          $match: {
            deletedAt: null,
            status: {
              $in: ["confirmed", "completed", "transcribed", "analyzed"],
            },
            startUtc: { $gte: todayStart, $lt: todayEnd },
          },
        },
        {
          $group: {
            _id: "$hostId",
            meetings: { $sum: 1 },
            minutes: {
              $sum: {
                $divide: [{ $subtract: ["$endUtc", "$startUtc"] }, 60000],
              },
            },
            upcoming: {
              $sum: {
                $cond: [
                  {
                    $and: [
                      { $eq: ["$status", "confirmed"] },
                      { $gte: ["$startUtc", now] },
                    ],
                  },
                  1,
                  0,
                ],
              },
            },
          },
        },
      ]),
    ]);
    const counts = {
      interested: 0,
      not_interested: 0,
      unclear: 0,
      unanalyzed: 0,
    };
    for (const row of rows)
      if (row._id in counts) counts[row._id as keyof typeof counts] = row.count;
    return json({
      counts,
      from: query.from,
      to: query.to,
      overview: { activeHosts, unmatchedRecordings },
      today: {
        date: today,
        upcoming: todayRows.reduce((sum, row) => sum + row.upcoming, 0),
        meetings: todayRows.reduce((sum, row) => sum + row.meetings, 0),
      },
      hostLoad: activeHostRows.map((host) => {
        const row = todayRows.find((row) => row._id === host._id);
        return {
          hostId: host._id,
          name: host.name,
          meetings: row?.meetings || 0,
          minutes: row?.minutes || 0,
        };
      }),
      upcoming,
    });
  }
  return null;
}
