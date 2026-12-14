import { adminAccess } from "@/infrastructure/admin/access";
import {
  accountEmail,
  inviteAccountInput,
  resetPasswordInput,
  updateAccountInput,
} from "@/shared/admin-access";
import { cookies } from "next/headers";
import { z, ZodError } from "zod";
import { env } from "@/config/server";
import { requireAdmin, salesCalendar } from "@/infrastructure/admin/context";
import { mongoConnection } from "@/infrastructure/mongodb/client";
import { ADMIN_COOKIE, login } from "@/application/admin/auth";
import { AdminError } from "@/application/admin/errors";
import { AdminAvailability } from "@/application/admin/availability";
import { AdminMeetings } from "@/application/admin/meetings";
import { AdminHosts } from "@/application/admin/hosts";
import {
  calendarAccessInput,
  hostInput,
  meetingInput,
  updateMeetingInput,
} from "@/shared/admin";
import { json, readJson } from "@/infrastructure/http";
import { isAllowedOrigin } from "@/infrastructure/origin";
import { AppError } from "@/application/CreateOrUpdateLead";
import { reportFailure } from "@/infrastructure/logger";
import { postMeetingAdmin } from "@/application/post-meeting/admin";

export const runtime = "nodejs";
export const maxDuration = 60;
export const dynamic = "force-dynamic";
const date = z.iso.date();
const searchText = (value: string) =>
  value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
async function dispatch(
  request: Request,
  context: { params: Promise<{ path: string[] }> },
) {
  try {
    const { path } = await context.params,
      route = path.join("/"),
      method = request.method;
    if (
      !["GET", "HEAD"].includes(method) &&
      !isAllowedOrigin(request, env.NEXT_PUBLIC_SITE_URL)
    )
      throw new AdminError(
        403,
        "INVALID_ORIGIN",
        "This request origin is not allowed.",
      );
    // Only login and password recovery are anonymous. All workspace actions
    // and unknown routes pass through the authenticated admin guard.
    if (route === "auth/login" && method === "POST") {
      const input = z
        .object({
          email: z.email().transform((v) => v.toLowerCase().trim()),
          rememberMe: z.boolean().default(true),
          password: z
            .string()
            .min(1)
            .max(72)
            .refine((v) => Buffer.byteLength(v) <= 72),
        })
        .parse(await readJson(request));
      if (!env.ADMIN_JWT_SECRET)
        throw new AdminError(
          503,
          "AUTH_NOT_CONFIGURED",
          "Set ADMIN_JWT_SECRET before signing in.",
        );
      const token = await login(
        await mongoConnection(),
        input.email,
        input.password,
        env.ADMIN_JWT_SECRET,
      );
      (await cookies()).set(ADMIN_COOKIE, token, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        path: "/",
        ...(input.rememberMe ? { maxAge: 28800 } : {}),
      });
      return json({ ok: true });
    }
    if (
      ["auth/forgot-password", "auth/reset-password"].includes(route) &&
      method === "POST"
    ) {
      const ip =
        request.headers.get("x-forwarded-for")?.split(",")[0].trim() || "local";
      const input = await readJson(request);
      const service = adminAccess(await mongoConnection());
      if (route === "auth/forgot-password")
        return json(
          await service.forgot(
            z.object({ email: accountEmail }).parse(input).email,
            ip,
          ),
        );
      const result = await service.reset(resetPasswordInput.parse(input), ip);
      (await cookies()).delete(ADMIN_COOKIE);
      return json(result);
    }
    const { admin, connection, models, calendar } = await requireAdmin();
    if (route === "users" && method === "GET")
      return json(await adminAccess(connection).list(admin._id));
    if (route === "users" && method === "POST")
      return json(
        await adminAccess(connection).invite(
          admin._id,
          inviteAccountInput.parse(await readJson(request)),
        ),
        201,
      );
    if (path[0] === "users" && path.length === 2 && method === "PATCH")
      return json(
        await adminAccess(connection).update(
          admin._id,
          path[1],
          updateAccountInput.parse(await readJson(request)),
        ),
      );
    if (
      path[0] === "users" &&
      path.length === 3 &&
      path[2] === "resend-invitation" &&
      method === "POST"
    )
      return json(await adminAccess(connection).resend(admin._id, path[1]));

    const postMeeting = await postMeetingAdmin(
      connection,
      admin._id,
      path,
      request,
      {
        fathom: Boolean(env.FATHOM_API_KEY),
        webhook: Boolean(env.FATHOM_WEBHOOK_SECRET),
        llm: Boolean(env.LLM_API_KEY && env.LLM_MODEL),
        email: Boolean(env.RESEND_API_KEY && env.EMAIL_FROM),
      },
    );
    if (postMeeting) return postMeeting;
    if (route === "auth/logout" && method === "POST") {
      await models.AdminUser.updateOne(
        { _id: admin._id },
        { $inc: { tokenVersion: 1 } },
      );
      (await cookies()).set(ADMIN_COOKIE, "", {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        path: "/",
        maxAge: 0,
      });
      return json({ ok: true });
    }
    if (route === "auth/me" && method === "GET")
      return json({ email: admin.email, theme: admin.theme || "light" });
    if (route === "auth/preferences" && method === "PATCH") {
      const input = z
        .strictObject({ theme: z.enum(["light", "dark"]) })
        .parse(await readJson(request));
      await models.AdminUser.updateOne(
        { _id: admin._id },
        { $set: { theme: input.theme } },
      );
      return json({ theme: input.theme });
    }
    if (route === "google/status" && method === "GET")
      return json(await salesCalendar(connection).status());
    if (route === "hosts" && method === "GET")
      return json({
        hosts: await models.Host.find(
          new URL(request.url).searchParams.get("includeRemoved") === "true"
            ? {}
            : { deletedAt: null },
        ).sort({ name: 1 }),
      });
    const hostService = new AdminHosts(connection, calendar);
    if (route === "hosts/test-calendar" && method === "POST") {
      const input = calendarAccessInput.parse(await readJson(request));
      return json(await hostService.testCalendar(input.calendarId));
    }
    if (route === "hosts" && method === "POST")
      return json(
        await hostService.save(hostInput.parse(await readJson(request))),
        201,
      );
    if (path[0] === "hosts" && path.length === 2 && method === "PATCH") {
      const input = hostInput.parse(await readJson(request));
      return json(await hostService.save(input, path[1]));
    }
    if (path[0] === "hosts" && path.length === 2 && method === "DELETE")
      return json(await hostService.remove(path[1]));
    if (
      path[0] === "hosts" &&
      path.length === 3 &&
      path[2] === "restore" &&
      method === "POST"
    )
      return json(await hostService.remove(path[1], true));
    if (
      path[0] === "hosts" &&
      path.length === 3 &&
      path[2] === "test-calendar" &&
      method === "POST"
    ) {
      const host = await models.Host.findById(path[1]);
      if (!host) throw new AdminError(404, "HOST_NOT_FOUND", "Host not found.");
      return json(await hostService.testCalendar(host.calendarId));
    }
    const url = new URL(request.url),
      query = Object.fromEntries(url.searchParams);
    if (route === "availability" && method === "GET") {
      const input = z
        .object({
          from: date,
          to: date,
          hostId: z.string().max(100).optional(),
          meetingId: z.string().max(100).optional(),
        })
        .parse(query);
      return json(
        await new AdminAvailability(connection, calendar).list(
          input.from,
          input.to,
          input.hostId,
          input.meetingId,
        ),
      );
    }
    const service = new AdminMeetings(connection, calendar);
    if (route === "meetings" && method === "POST")
      return json(
        await service.create(meetingInput.parse(await readJson(request))),
        201,
      );
    if (path[0] === "meetings" && path.length === 2 && method === "PATCH")
      return json(
        await service.update(
          path[1],
          updateMeetingInput.parse(await readJson(request)),
        ),
      );
    if (path[0] === "meetings" && path.length === 2 && method === "DELETE")
      return json(await service.update(path[1], { action: "delete" }));
    if (
      path[0] === "meetings" &&
      path.length === 3 &&
      path[2] === "retry" &&
      method === "POST"
    )
      return json(await service.resume(path[1]));
    if ((route === "meetings" || route === "leads") && method === "GET") {
      const filter = z
        .object({
          page: z.coerce.number().int().min(1).max(10000).default(1),
          search: z.string().max(120).default(""),
          status: z.string().max(20).optional(),
          verdict: z
            .enum(["interested", "not_interested", "unclear", "unanalyzed"])
            .optional(),
          host: z.string().max(100).optional(),
          from: date.optional(),
          to: date.optional(),
        })
        .parse(query);
      const pageSize = 30;
      if (route === "leads") {
        const match: Record<string, unknown> = {};
        if (filter.from && filter.to && filter.to < filter.from)
          throw new AdminError(
            422,
            "INVALID_RANGE",
            "The end date must follow the start date.",
          );
        if (filter.from || filter.to) {
          match.createdAt = {
            ...(filter.from
              ? { $gte: new Date(`${filter.from}T00:00:00+05:30`) }
              : {}),
            ...(filter.to
              ? {
                  $lt: new Date(
                    Date.parse(`${filter.to}T00:00:00+05:30`) + 86400000,
                  ),
                }
              : {}),
          };
        }
        if (filter.status)
          match.status = z
            .enum([
              "NEW",
              "BOOKED",
              "CANCELLED",
              "QUALIFIED",
              "CONTACTED",
              "LOST",
            ])
            .parse(filter.status);
        if (filter.search)
          match.$or = ["fullName", "companyName", "email"].map((key) => ({
            [key]: { $regex: searchText(filter.search), $options: "i" },
          }));
        const [leads, total] = await Promise.all([
          models.Lead.aggregate([
            { $match: match },
            { $sort: { createdAt: -1 } },
            { $skip: (filter.page - 1) * pageSize },
            { $limit: pageSize },
            {
              $lookup: {
                from: "meetings",
                let: { lead: "$_id" },
                pipeline: [
                  {
                    $match: {
                      $expr: { $eq: ["$leadId", "$$lead"] },
                      deletedAt: null,
                    },
                  },
                  { $sort: { startUtc: -1 } },
                  {
                    $project: {
                      _id: 1,
                      leadId: 1,
                      hostId: 1,
                      startUtc: 1,
                      endUtc: 1,
                      status: 1,
                      meetLink: 1,
                    },
                  },
                ],
                as: "meetings",
              },
            },
          ]),
          models.Lead.countDocuments(match),
        ]);
        return json({ leads, total, page: filter.page, pageSize });
      }
      const match: Record<string, unknown> = { deletedAt: null };
      if (filter.status)
        match.status = z
          .enum([
            "pending",
            "confirmed",
            "failed",
            "cancelled",
            "completed",
            "transcribed",
            "analyzed",
          ])
          .parse(filter.status);
      if (filter.host) match.hostId = filter.host;
      if (filter.from || filter.to)
        match.startUtc = {
          ...(filter.from
            ? { $gte: new Date(`${filter.from}T00:00:00+05:30`) }
            : {}),
          ...(filter.to
            ? {
                $lt: new Date(
                  Date.parse(`${filter.to}T00:00:00+05:30`) + 86400000,
                ),
              }
            : {}),
        };
      const pipeline: import("mongoose").PipelineStage[] = [
        { $match: match },
        {
          $lookup: {
            from: "leads",
            localField: "leadId",
            foreignField: "_id",
            as: "lead",
          },
        },
        { $set: { lead: { $first: "$lead" } } },
      ];
      if (filter.search)
        pipeline.push({
          $match: {
            $or: ["lead.fullName", "lead.companyName", "lead.email"].map(
              (key) => ({
                [key]: { $regex: searchText(filter.search), $options: "i" },
              }),
            ),
          },
        });
      pipeline.push(
        {
          $lookup: {
            from: "analyses",
            localField: "currentAnalysisId",
            foreignField: "_id",
            as: "analysis",
          },
        },
        { $set: { analysis: { $first: "$analysis" } } },
      );
      if (filter.verdict)
        pipeline.push({
          $match:
            filter.verdict === "unanalyzed"
              ? { currentAnalysisId: null }
              : { "analysis.verdict": filter.verdict },
        });
      const [result] = await models.Meeting.aggregate([
        ...pipeline,
        {
          $facet: {
            count: [{ $count: "total" }],
            meetings: [
              { $sort: { startUtc: -1, createdAt: -1, _id: -1 } },
              { $skip: (filter.page - 1) * pageSize },
              { $limit: pageSize },
              {
                $lookup: {
                  from: "hosts",
                  localField: "hostId",
                  foreignField: "_id",
                  as: "host",
                },
              },
              {
                $lookup: {
                  from: "meeting_operations",
                  localField: "_id",
                  foreignField: "_id",
                  as: "operations",
                },
              },
              {
                $set: {
                  host: { $first: "$host" },
                  operationPending: { $gt: [{ $size: "$operations" }, 0] },
                },
              },
              {
                $unset: [
                  "operations",
                  "transcript",
                  "transcriptSegments",
                  "thankYouMessage",
                  "analysis.rawResponse",
                ],
              },
            ],
          },
        },
      ]);
      return json({
        meetings: result.meetings,
        total: result.count[0]?.total || 0,
        page: filter.page,
        pageSize,
      });
    }
    if (path[0] === "meetings" && path.length === 2 && method === "GET") {
      const meeting = await models.Meeting.findOne({
        _id: path[1],
        deletedAt: null,
      }).lean();
      if (!meeting)
        throw new AdminError(404, "MEETING_NOT_FOUND", "Meeting not found.");
      return json({
        ...meeting,
        lead: await models.Lead.findById(meeting.leadId).lean(),
        host: await models.Host.findById(meeting.hostId).lean(),
        operationPending: Boolean(
          await models.MeetingOperation.exists({ _id: meeting._id }),
        ),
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
    throw new AdminError(404, "NOT_FOUND", "Admin endpoint not found.");
  } catch (error) {
    if (error instanceof AdminError)
      return json(
        { error: error.message, code: error.code, retryable: error.retryable },
        error.status,
      );
    if (error instanceof AppError)
      return json({ error: error.message }, error.status);
    if (error instanceof ZodError)
      return json(
        {
          error: error.issues
            .map((i) => `${i.path.join(".")}: ${i.message}`)
            .join("; "),
          code: "INVALID_INPUT",
        },
        422,
      );
    if ((error as { code?: number }).code === 11000)
      return json(
        {
          error: "A matching record already exists.",
          code: "DUPLICATE_RECORD",
        },
        409,
      );
    if ((error as { name?: string }).name === "ValidationError")
      return json(
        { error: (error as Error).message, code: "INVALID_INPUT" },
        422,
      );
    reportFailure("ADMIN_REQUEST_FAILED");
    return json(
      {
        error:
          "The admin service is unavailable. Check the database connection and server logs.",
        code: "ADMIN_UNAVAILABLE",
        retryable: true,
      },
      503,
    );
  }
}
export const GET = dispatch,
  POST = dispatch,
  PATCH = dispatch,
  DELETE = dispatch;
