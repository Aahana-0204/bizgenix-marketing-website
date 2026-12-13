import { randomUUID } from "node:crypto";
import type { Connection } from "mongoose";
import type {
  Lead,
  LeadRepository,
  OutboxRepository,
  Job,
  Booking,
} from "@/domain/models";
import type { ValidLead } from "@/shared/schemas";
import { mongoModels, type LeadRecord, type MeetingRecord } from "./models";
import { hash } from "@/lib/security";
export function mongoLead(row: LeadRecord): Lead {
  return {
    ...row,
    id: row._id,
    attribution: Object.fromEntries(row.attribution || []),
  };
}
export function mongoBooking(
  row: MeetingRecord,
  presenter?: string,
): Booking & { provider: string } {
  return {
    id: row._id,
    calBookingUid: `google:${row.googleEventId}`,
    leadId: row.leadId,
    status: row.status.toUpperCase(),
    startAt: row.startUtc,
    endAt: row.endUtc,
    timezone: "Asia/Kolkata",
    presenter,
    meetingUrl: row.meetLink,
    eventAt: row.updatedAt,
    provider: "google",
  };
}
export class MongoLeadRepository implements LeadRepository {
  constructor(private connection: Connection) {}
  async save(input: ValidLead, key: string) {
    const { Lead, OutboxJob } = mongoModels(this.connection),
      session = await this.connection.startSession();
    try {
      for (let attempt = 0; ; attempt++) {
        try {
          return await session.withTransaction(async () => {
            // Reuse older email+phone identities without deleting their history.
            const existing =
              (await Lead.findOne({ dedupeKey: key }).session(session)) ||
              (await Lead.findOne({
                email: input.work_email.toLowerCase().trim(),
              })
                .sort({ createdAt: 1, _id: 1 })
                .session(session));
            const row = await Lead.findOneAndUpdate(
              existing ? { _id: existing._id } : { dedupeKey: key },
              {
                $set: {
                  dedupeKey: key,
                  kind: input.kind,
                  fullName: input.full_name,
                  companyName: input.company_name,
                  email: input.work_email.toLowerCase().trim(),
                  phoneE164: input.mobile,
                  industry: input.industry,
                  teamSize: input.team_size,
                  interestedIn: input.interested_in,
                  painPoint: input.key_challenge,
                  planInterest: input.plan_interest,
                  consentAt: new Date(),
                  consentSource: "landing_form_v1",
                  marketingConsent: input.analytics_consent,
                  attribution: input.attribution || {},
                },
              },
              {
                upsert: true,
                returnDocument: "after",
                runValidators: true,
                session,
              },
            );
            for (const type of ["CRM_UPSERT_LEAD", "NOTIFY_TEAM"])
              await OutboxJob.updateOne(
                {
                  idempotencyKey: `${type}:${row._id}:${hash(JSON.stringify(input))}`,
                },
                { $setOnInsert: { type, payload: { leadId: row._id } } },
                { upsert: true, session },
              );
            return mongoLead(row.toObject());
          });
        } catch (error) {
          // Concurrent first captures can race the unique canonical key. Retry
          // the whole transaction so the loser reads and updates the winner.
          if ((error as { code?: number }).code !== 11000 || attempt >= 2)
            throw error;
        }
      }
    } finally {
      await session.endSession();
    }
  }
  async find(id: string) {
    const row = await mongoModels(this.connection).Lead.findById(id);
    return row ? mongoLead(row.toObject()) : null;
  }
}
export class MongoOutboxRepository implements OutboxRepository {
  constructor(private connection: Connection) {}
  async claim(limit: number): Promise<Job[]> {
    const jobs: Job[] = [];
    const { OutboxJob } = mongoModels(this.connection);
    for (let index = 0; index < limit; index++) {
      const now = new Date(),
        leaseToken = randomUUID();
      const row = await OutboxJob.findOneAndUpdate(
        {
          $or: [
            { status: "pending", nextRunAt: { $lte: now } },
            { status: "processing", leaseExpiresAt: { $lt: now } },
          ],
        },
        {
          $set: {
            status: "processing",
            leaseToken,
            leaseExpiresAt: new Date(now.getTime() + 300000),
          },
          $inc: { attempts: 1 },
        },
        { returnDocument: "after", sort: { createdAt: 1 } },
      );
      if (!row) break;
      jobs.push({
        id: row._id,
        type: row.type,
        payload: {
          leadId: row.payload.leadId || undefined,
          bookingUid: row.payload.bookingUid || undefined,
          conversion: row.payload.conversion ?? undefined,
          meetingId: row.payload.meetingId || undefined,
          recordingId: row.payload.recordingId || undefined,
          analysisRunId: row.payload.analysisRunId || undefined,
        },
        idempotencyKey: row.idempotencyKey,
        attempts: row.attempts,
        leaseToken,
      });
    }
    return jobs;
  }
  async complete(job: Job) {
    await mongoModels(this.connection).OutboxJob.updateOne(
      { _id: job.id, status: "processing", leaseToken: job.leaseToken },
      {
        $set: {
          status: "done",
          leaseToken: null,
          leaseExpiresAt: null,
          lastError: null,
        },
      },
    );
  }
  async retry(job: Job, delay: number | null) {
    await mongoModels(this.connection).OutboxJob.updateOne(
      { _id: job.id, status: "processing", leaseToken: job.leaseToken },
      {
        $set: {
          status: delay === null ? "failed" : "pending",
          leaseToken: null,
          leaseExpiresAt: null,
          nextRunAt: new Date(Date.now() + (delay || 0)),
          lastError: "External delivery failed; inspect provider diagnostics.",
        },
      },
    );
  }
}
