import { bookingStatus } from "@/domain/booking";
import type { Prisma, PrismaClient, Lead as DbLead } from "@prisma/client";
import { randomUUID } from "node:crypto";
import type {
  Lead,
  LeadRepository,
  BookingRepository,
  OutboxRepository,
  Job,
  Booking,
  CalBookingProof,
} from "@/domain/models";
import type { ValidLead, CalEvent } from "@/shared/schemas";
import { hash, safeMeetingUrl } from "@/lib/security";
const attributionMap = {
  utm_source: "utmSource",
  utm_medium: "utmMedium",
  utm_campaign: "utmCampaign",
  utm_content: "utmContent",
  utm_term: "utmTerm",
  gclid: "gclid",
  fbclid: "fbclid",
  _fbp: "fbp",
  _fbc: "fbc",
  landing_page_url: "landingPageUrl",
  referrer: "referrer",
} as const;
export function toLead(row: DbLead): Lead {
  const attribution: Record<string, string> = {};
  for (const [key, column] of Object.entries(attributionMap)) {
    const value = row[column as keyof DbLead];
    if (typeof value === "string") attribution[key] = value;
  }
  return { ...row, attribution };
}
async function enqueue(
  tx: Prisma.TransactionClient,
  type: string,
  payload: Job["payload"],
  key: string,
) {
  await tx.outboxJob.upsert({
    where: { idempotencyKey: key },
    create: { type, payload, idempotencyKey: key },
    update: {},
  });
}
function bookingMetadata(payload: Prisma.JsonValue | undefined) {
  if (!payload || typeof payload !== "object" || Array.isArray(payload))
    return {};
  return payload;
}
export class PrismaLeadRepository implements LeadRepository {
  constructor(private db: PrismaClient) {}
  async save(input: ValidLead, key: string) {
    return this.db.$transaction(async (tx) => {
      const source: Record<string, string> = {};
      for (const [external, column] of Object.entries(attributionMap))
        if (input.attribution?.[external])
          source[column] = input.attribution[external];
      const data = {
        kind: input.kind,
        fullName: input.full_name,
        companyName: input.company_name,
        email: input.work_email,
        phoneE164: input.mobile,
        industry: input.industry,
        teamSize: input.team_size,
        interestedIn: input.interested_in,
        painPoint: input.key_challenge,
        planInterest: input.plan_interest,
        consentAt: new Date(),
        consentSource: "landing_form_v1",
        marketingConsent: input.analytics_consent,
        ...source,
      };
      const row = await tx.lead.upsert({
        where: { dedupeKey: key },
        create: { ...data, dedupeKey: key },
        update: data,
      });
      // Each accepted update is a distinct delivery revision; identity remains deduplicated.
      const revision = hash(JSON.stringify(input));
      await enqueue(
        tx,
        "CRM_UPSERT_LEAD",
        { leadId: row.id },
        `lead:${row.id}:${revision}`,
      );
      await enqueue(
        tx,
        "NOTIFY_TEAM",
        { leadId: row.id },
        `notify:${row.id}:${revision}`,
      );
      return toLead(row);
    });
  }
  async find(id: string) {
    const row = await this.db.lead.findUnique({ where: { id } });
    return row ? toLead(row) : null;
  }
}
export class PrismaBookingRepository implements BookingRepository {
  constructor(private db: PrismaClient) {}
  async apply(event: CalEvent, proof?: CalBookingProof) {
    const p = event.payload,
      eventAt = new Date(event.createdAt);
    const originalUid =
      p.rescheduledFromUid ||
      (event.triggerEvent === "BOOKING_RESCHEDULED"
        ? p.rescheduleUid
        : undefined);
    const previousUid =
      originalUid && originalUid !== p.uid ? originalUid : undefined;
    try {
      await this.db.$transaction(
        async (tx) => {
          await tx.webhookEvent.create({
            data: {
              provider: "calcom",
              externalId: `${p.uid}:${event.createdAt}`,
              type: event.triggerEvent,
            },
          });
          // Lock both UIDs in the same order when rescheduling replaces a booking.
          for (const uid of previousUid
            ? [p.uid, previousUid].sort()
            : [p.uid]) {
            await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${uid}))`;
          }
          const existing = await tx.booking.findUnique({
            where: { calBookingUid: p.uid },
          });
          if (existing && existing.eventAt >= eventAt) return;
          if (existing && existing.provider !== "calcom") return;
          const previous = previousUid
            ? await tx.booking.findUnique({
                where: { calBookingUid: previousUid, provider: "calcom" },
              })
            : null;
          const linked = existing || previous;
          const prior = bookingMetadata(linked?.rawPayload);
          const attendee = p.attendees[0].email.toLowerCase();
          if (
            proof &&
            linked?.presenter &&
            linked.presenter.toLowerCase() !== proof.presenter
          )
            return;
          if (
            proof?.reference &&
            linked?.leadId &&
            linked.leadId !== proof.reference.leadId
          )
            return;
          const metaId =
            linked?.leadId ||
            proof?.reference?.leadId ||
            (!proof && typeof p.metadata?.leadId === "string"
              ? p.metadata.leadId
              : undefined);
          const candidate = metaId
            ? await tx.lead.findUnique({ where: { id: metaId } })
            : null;
          const lead =
            candidate?.email === attendee
              ? candidate
              : proof
                ? null
                : await tx.lead.findFirst({
                    where: { email: attendee },
                    orderBy: { updatedAt: "desc" },
                  });
          if (proof && !lead) return;
          if (
            !existing &&
            !previousUid &&
            (await tx.booking.findFirst({
              where: {
                provider: "calcom",
                rawPayload: { path: ["supersedes"], equals: p.uid },
              },
            }))
          )
            return;
          let status = bookingStatus(event);
          if (
            proof &&
            status === "CONFIRMED" &&
            event.triggerEvent === "BOOKING_CREATED" &&
            !["ACCEPTED", "CONFIRMED"].includes(p.status?.toUpperCase() || "")
          )
            status = "PENDING";
          if (status === "PENDING" && linked && linked.status !== "PENDING")
            return;
          if (existing?.status === "CANCELLED" && status !== "CANCELLED")
            return;
          if (
            status === "CONFIRMED" &&
            (previousUid || existing?.status === "RESCHEDULED")
          )
            status = "RESCHEDULED";
          const presenter =
            proof?.presenter || p.organizer?.email || linked?.presenter;
          const referenceHash =
            typeof prior.referenceHash === "string"
              ? prior.referenceHash
              : proof?.reference?.referenceHash;
          const conversion =
            status === "CONFIRMED" &&
            Boolean(
              prior.conversion === true ||
              (lead?.marketingConsent && existing?.status !== "CONFIRMED"),
            );
          const data = {
            leadId: lead?.id || existing?.leadId,
            status,
            startAt: new Date(p.startTime),
            endAt: new Date(p.endTime),
            timezone: p.attendees[0].timeZone || "Asia/Kolkata",
            presenter,
            meetingUrl:
              safeMeetingUrl(p.videoCallData?.url) ||
              (typeof p.metadata?.videoCallUrl === "string"
                ? safeMeetingUrl(p.metadata.videoCallUrl)
                : undefined) ||
              safeMeetingUrl(p.location ?? undefined),
            eventAt,
            rawPayload: {
              ...(referenceHash ? { referenceHash } : {}),
              ...(previousUid
                ? { supersedes: previousUid }
                : typeof prior.supersedes === "string"
                  ? { supersedes: prior.supersedes }
                  : {}),
              conversion,
            },
          };
          await tx.booking.upsert({
            where: { calBookingUid: p.uid },
            create: { ...data, status, calBookingUid: p.uid },
            update: { ...data, status },
          });
          if (previous && previousUid && previous.eventAt < eventAt)
            await tx.booking.updateMany({
              where: { calBookingUid: previousUid, eventAt: { lt: eventAt } },
              data: { status: "CANCELLED", eventAt },
            });
          if (!lead) return;
          const confirmed = status === "CONFIRMED" || status === "RESCHEDULED";
          if (confirmed)
            await tx.lead.update({
              where: { id: lead.id },
              data: {
                status: "BOOKED",
                ...(presenter ? { assignedOwner: presenter } : {}),
              },
            });
          if (status === "CANCELLED") {
            const active = await tx.booking.findFirst({
              where: {
                leadId: lead.id,
                status: { in: ["CONFIRMED", "RESCHEDULED"] },
              },
              orderBy: { eventAt: "desc" },
            });
            await tx.lead.updateMany({
              where: { id: lead.id, status: "BOOKED" },
              data: active
                ? { assignedOwner: active.presenter }
                : { status: "NEW", assignedOwner: null },
            });
          }
          const key = `${p.uid}:${event.triggerEvent}:${event.createdAt}`;
          if (
            previous &&
            previousUid &&
            previous.eventAt < eventAt &&
            previous.leadId === lead.id
          )
            await enqueue(
              tx,
              "CRM_UPDATE_BOOKING",
              { leadId: lead.id, bookingUid: previousUid },
              `crm:${key}:previous`,
            );
          await enqueue(
            tx,
            "CRM_UPDATE_BOOKING",
            { leadId: lead.id, bookingUid: p.uid },
            `crm:${key}`,
          );
          await enqueue(
            tx,
            "NOTIFY_TEAM",
            { leadId: lead.id, bookingUid: p.uid },
            `notify:${key}`,
          );
          // One initial conversion per UID, not per reschedule or webhook retry.
          if (conversion && lead.marketingConsent)
            await enqueue(
              tx,
              "META_CAPI",
              { leadId: lead.id, bookingUid: p.uid, conversion: true },
              `conversion:${p.uid}`,
            );
        },
        { timeout: 15000 },
      );
    } catch (error) {
      if ((error as { code?: string }).code !== "P2002") throw error;
    }
  }
  async latest(
    leadId: string,
    since?: Date,
    cal?: { uid: string; referenceHash: string },
  ): Promise<Booking | null> {
    const row = await this.db.booking.findFirst({
      where: {
        leadId,
        ...(since ? { eventAt: { gte: since } } : {}),
        ...(cal
          ? {
              calBookingUid: cal.uid,
              provider: "calcom",
              rawPayload: {
                path: ["referenceHash"],
                equals: cal.referenceHash,
              },
            }
          : {}),
      },
      orderBy: { eventAt: "desc" },
    });
    return row
      ? {
          ...row,
          conversion: bookingMetadata(row.rawPayload).conversion === true,
        }
      : null;
  }
}
export class PrismaOutboxRepository implements OutboxRepository {
  constructor(private db: PrismaClient) {}
  async claim(limit: number) {
    const lease = randomUUID();
    const rows = await this.db.$queryRaw<
      Array<{
        id: string;
        type: string;
        payload: Job["payload"];
        idempotencyKey: string;
        attempts: number;
      }>
    >`WITH due AS (SELECT id FROM "OutboxJob" WHERE (status='PENDING' AND "nextRunAt" <= NOW()) OR (status='PROCESSING' AND "lockedAt" < NOW() - INTERVAL '5 minutes') ORDER BY "createdAt" FOR UPDATE SKIP LOCKED LIMIT ${limit}) UPDATE "OutboxJob" j SET status='PROCESSING', "lockedAt"=NOW(), "leaseToken"=${lease}, attempts=attempts+1, "updatedAt"=NOW() FROM due WHERE j.id=due.id RETURNING j.*`;
    return rows.map((row) => ({ ...row, leaseToken: lease }));
  }
  async complete(job: Job) {
    await this.db.outboxJob.updateMany({
      where: { id: job.id, leaseToken: job.leaseToken, status: "PROCESSING" },
      data: {
        status: "DONE",
        lockedAt: null,
        leaseToken: null,
        lastError: null,
      },
    });
  }
  async retry(job: Job, delay: number | null) {
    await this.db.outboxJob.updateMany({
      where: { id: job.id, leaseToken: job.leaseToken, status: "PROCESSING" },
      data: {
        status: delay === null ? "FAILED" : "PENDING",
        lockedAt: null,
        leaseToken: null,
        nextRunAt: new Date(Date.now() + (delay || 0)),
        lastError:
          "External delivery failed; inspect provider diagnostics using the job id.",
      },
    });
  }
}
