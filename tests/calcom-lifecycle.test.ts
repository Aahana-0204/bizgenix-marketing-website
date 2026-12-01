import type { PrismaClient } from "@prisma/client";
import { expect, it, vi } from "vitest";
import { PrismaBookingRepository } from "@/infrastructure/prisma/repositories";
import { webhookSchema } from "@/shared/schemas";
import {
  createCalReference,
  verifyCalReference,
} from "@/lib/cal-booking-reference";
import { calPresentersSchema } from "@/config/cal-presenters";

it("validates the presenter allowlist and binds references to one event type", () => {
  const host = {
    id: "host",
    name: "Presenter",
    email: "test@example.test",
    eventTypeId: 17,
    calLink: "host/demo",
  };
  expect(calPresentersSchema.safeParse([host]).success).toBe(true);
  expect(
    calPresentersSchema.safeParse([host, { ...host, id: "other" }]).success,
  ).toBe(false);
  expect(
    calPresentersSchema.safeParse([
      { ...host, calLink: "https://cal.com/host/demo" },
    ]).success,
  ).toBe(false);
  const time = new Date("2026-11-26T00:00:00Z");
  const reference = createCalReference("lead-1", 17, time, "fixture-secret");
  expect(verifyCalReference(reference, "fixture-secret", +time)).toMatchObject({
    leadId: "lead-1",
    eventTypeId: 17,
  });
  expect(
    verifyCalReference(
      reference.replace(".17.", ".18."),
      "fixture-secret",
      +time,
    ),
  ).toBeNull();
  expect(
    verifyCalReference(reference, "fixture-secret", +time + 3 * 86400000),
  ).toBeNull();
});

it("links the confirmed booking to the website lead and moves it through replay, reschedule and cancellation", async () => {
  type Row = {
    calBookingUid: string;
    provider: string;
    leadId: string;
    status: string;
    eventAt: Date;
    presenter: string;
    rawPayload: Record<string, unknown>;
  };
  const lead = {
    id: "website-lead",
    email: "guest@example.test",
    marketingConsent: true,
    status: "NEW",
    assignedOwner: null as string | null,
  };
  const records = new Map<string, Row>();
  const jobs = new Map<string, { type: string }>();
  const deliveries = new Set<string>();
  const tx = {
    $executeRaw: vi.fn(),
    webhookEvent: {
      create: async ({
        data,
      }: {
        data: { externalId: string; type: string };
      }) => {
        const key = data.externalId + data.type;
        if (deliveries.has(key))
          throw Object.assign(new Error("duplicate"), { code: "P2002" });
        deliveries.add(key);
      },
    },
    booking: {
      findUnique: async ({ where }: { where: { calBookingUid: string } }) =>
        records.get(where.calBookingUid) || null,
      findFirst: async ({
        where,
      }: {
        where: { leadId?: string; rawPayload?: { equals: string } };
      }) =>
        [...records.values()].find((row) =>
          where.rawPayload
            ? row.rawPayload.supersedes === where.rawPayload.equals
            : row.leadId === where.leadId &&
              ["CONFIRMED", "RESCHEDULED"].includes(row.status),
        ),
      upsert: async ({ create }: { create: Row }) =>
        records.set(
          create.calBookingUid,
          Object.assign({ provider: "calcom" }, create),
        ),
      updateMany: async ({
        where,
        data,
      }: {
        where: { calBookingUid: string };
        data: Partial<Row>;
      }) => Object.assign(records.get(where.calBookingUid)!, data),
    },
    lead: {
      findUnique: async ({ where }: { where: { id: string } }) =>
        where.id === lead.id ? lead : null,
      update: async ({ data }: { data: Partial<typeof lead> }) =>
        Object.assign(lead, data),
      updateMany: async ({ data }: { data: Partial<typeof lead> }) =>
        Object.assign(lead, data),
    },
    outboxJob: {
      upsert: async ({
        where,
        create,
      }: {
        where: { idempotencyKey: string };
        create: { type: string };
      }) => jobs.set(where.idempotencyKey, create),
    },
  };
  const db = {
    $transaction: (work: (transaction: typeof tx) => unknown) => work(tx),
  };
  const repo = new PrismaBookingRepository(db as unknown as PrismaClient);
  const proof = {
    presenter: "host@example.test",
    reference: { leadId: lead.id, referenceHash: "bound-reference" },
  };
  const event = (
    triggerEvent: string,
    uid: string,
    sequence: number,
    fields = {},
  ) =>
    webhookSchema.parse({
      triggerEvent,
      createdAt: `2026-11-26T00:0${sequence}:00Z`,
      payload: {
        uid,
        startTime: "2026-11-27T05:30:00Z",
        endTime: "2026-11-27T06:00:00Z",
        attendees: [{ email: lead.email }],
        ...fields,
      },
    });
  await repo.apply(
    event("BOOKING_CREATED", "unlinked", 0, { status: "ACCEPTED" }),
    { presenter: proof.presenter },
  );
  expect(records.size).toBe(0);
  await repo.apply(event("BOOKING_REQUESTED", "original", 1), proof);
  expect(records.get("original")?.status).toBe("PENDING");
  expect(jobs.has("conversion:original")).toBe(false);
  const accepted = event("BOOKING_CREATED", "original", 2, {
    status: "ACCEPTED",
    requiresConfirmation: true,
  });
  await repo.apply(accepted, proof);
  await repo.apply(accepted, proof);
  expect(lead.assignedOwner).toBe(proof.presenter);
  expect(records.get("original")).toMatchObject({
    status: "CONFIRMED",
    rawPayload: { referenceHash: "bound-reference", conversion: true },
  });
  expect(jobs.has("conversion:original")).toBe(true);
  await repo.apply(
    event("BOOKING_RESCHEDULED", "moved", 3, { rescheduleUid: "original" }),
    { presenter: proof.presenter },
  );
  expect(records.get("original")?.status).toBe("CANCELLED");
  expect(records.get("moved")).toMatchObject({
    status: "RESCHEDULED",
    rawPayload: { conversion: false },
  });
  await repo.apply(
    event("BOOKING_CREATED", "moved", 4, { status: "ACCEPTED" }),
    proof,
  );
  expect(records.get("moved")?.status).toBe("RESCHEDULED");
  await repo.apply(event("BOOKING_CANCELLED", "moved", 5), {
    presenter: proof.presenter,
  });
  expect(records.get("moved")?.status).toBe("CANCELLED");
  expect(lead).toMatchObject({ status: "NEW", assignedOwner: null });
  expect(
    [...jobs.values()].filter(({ type }) => type === "META_CAPI"),
  ).toHaveLength(1);
});
