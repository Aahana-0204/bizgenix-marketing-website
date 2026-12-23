import { meetingTitle } from "@/shared/meeting-title";
import { randomUUID } from "node:crypto";
import mongoose, { type Connection } from "mongoose";
import { hash } from "bcryptjs";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import {
  beforeAll,
  beforeEach,
  afterAll,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import {
  ensureMongoIndexes,
  mongoModels,
} from "@/infrastructure/mongodb/models";
import {
  AdminAvailability,
  candidates,
} from "@/application/admin/availability";
import { AdminMeetings } from "@/application/admin/meetings";
import { AdminError } from "@/application/admin/errors";
import { login, authenticate, signAdmin } from "@/application/admin/auth";
import {
  SalesCalendar,
  deterministicEventId,
  clearSalesBusyCache,
  type SalesEvent,
} from "@/infrastructure/google/sales-calendar";
import { encryptRefreshToken } from "@/infrastructure/google/security";
import { MongoOutboxRepository } from "@/infrastructure/mongodb/repositories";
import { indiaDate } from "@/domain/scheduling";

vi.mock("@/infrastructure/logger", () => ({
  logger: { error: vi.fn(), warn: vi.fn() },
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
    .createConnection(replica.getUri("admin_test"), { autoIndex: false })
    .asPromise();
  models = await ensureMongoIndexes(connection);
}, 180000);
beforeEach(async () => {
  for (const model of Object.values(models))
    await model.collection.deleteMany({});
  clearSalesBusyCache();
});
afterAll(async () => {
  await connection?.close();
  await replica?.stop();
});

async function fixture() {
  const hosts = await models.Host.create(
    ["Khushi", "Pranesh"].map((name) => ({
      name,
      email: `${name.toLowerCase()}@example.test`,
      calendarId: `${name.toLowerCase()}@example.test`,
    })),
  );
  const lead = await models.Lead.create({
    dedupeKey: randomUUID(),
    kind: "DEMO_BOOKING",
    fullName: "Test Lead",
    companyName: "Test Company",
    email: "guest@example.test",
    phoneE164: "+919876543210",
    consentAt: new Date(),
    consentSource: "test",
  });
  let slots: ReturnType<typeof candidates> = [];
  for (let day = 1; day < 8 && !slots.length; day++)
    slots = candidates(
      hosts[0].toObject(),
      indiaDate(new Date(Date.now() + day * 86400000)),
    );
  const events = new Map<string, SalesEvent>(),
    patches: { id: string; body: Record<string, unknown> }[] = [],
    removed: string[] = [];
  let loseResponse = false,
    insertions = 0;
  const calendar = {
    busy: async () => [],
    busyExcluding: async () => [],
    event: async (id: string) => events.get(id) || null,
    create: async (id: string, body: Record<string, unknown>) => {
      insertions++;
      const event = {
        ...body,
        id: deterministicEventId(id),
        iCalUID: `${id}@test`,
        status: "confirmed",
        hangoutLink: "https://meet.google.com/test",
      } as SalesEvent;
      events.set(event.id, event);
      if (loseResponse) {
        loseResponse = false;
        throw new AdminError(503, "GOOGLE_UNAVAILABLE", "Lost response", true);
      }
      return event;
    },
    patch: async (id: string, body: Record<string, unknown>) => {
      patches.push({ id, body });
      const event = { ...events.get(id), ...body, id } as SalesEvent;
      events.set(id, event);
      return event;
    },
    remove: async (id: string) => {
      removed.push(id);
      events.delete(id);
    },
  } as unknown as SalesCalendar;
  const service = new AdminMeetings(connection, calendar);
  const create = (host = 0, index = 0, key = randomUUID()) =>
    service.create({
      leadId: lead._id,
      hostId: hosts[host]._id,
      startUtc: slots[index].startUtc,
      notes: "Initial notes",
      requestKey: key,
    });
  return {
    hosts,
    lead,
    slots,
    calendar,
    service,
    create,
    events,
    patches,
    removed,
    loseNext: () => {
      loseResponse = true;
    },
    insertions: () => insertions,
  };
}

describe("Admin authentication on MongoDB", () => {
  const secret = "test-only-admin-secret-at-least-32-characters";
  it("does not rate-limit repeated successful sign-ins", async () => {
    const admin = await models.AdminUser.create({
      email: "successful@example.test",
      passwordHash: await hash("test-password-long", 4),
    });
    for (let index = 0; index < 12; index++)
      await expect(
        login(connection, admin.email, "test-password-long", secret),
      ).resolves.toEqual(expect.any(String));
    expect(await models.LoginAttempt.countDocuments()).toBe(0);
  });
  it("checks bcrypt passwords, signs JWTs and revokes disabled/versioned accounts", async () => {
    const admin = await models.AdminUser.create({
      email: "admin@example.test",
      passwordHash: await hash("test-password-long", 4),
    });
    await expect(
      login(connection, admin.email, "wrong", secret),
    ).rejects.toMatchObject({ code: "INVALID_CREDENTIALS" });
    const token = await login(
      connection,
      admin.email,
      "test-password-long",
      secret,
    );
    expect((await authenticate(connection, token, secret))._id).toBe(admin._id);
    await expect(
      authenticate(connection, token, "wrong-secret-at-least-32-characters"),
    ).rejects.toMatchObject({ status: 401 });
    await models.AdminUser.updateOne(
      { _id: admin._id },
      { $inc: { tokenVersion: 1 } },
    );
    await expect(authenticate(connection, token, secret)).rejects.toMatchObject(
      { status: 401 },
    );
    const next = await signAdmin(admin._id, 1, secret);
    await models.AdminUser.updateOne(
      { _id: admin._id },
      { $set: { isActive: false } },
    );
    await expect(authenticate(connection, next, secret)).rejects.toMatchObject({
      status: 401,
    });
  });
  it("enforces the shared login attempt limit", async () => {
    for (let n = 0; n < 10; n++)
      await expect(
        login(connection, "missing@example.test", "wrong", secret),
      ).rejects.toMatchObject({ code: "INVALID_CREDENTIALS" });
    await expect(
      login(connection, "missing@example.test", "wrong", secret),
    ).rejects.toMatchObject({ code: "RATE_LIMITED" });
  });
});

describe("Admin calendar lifecycle on a replica set", () => {
  it("serializes concurrent different starts whose buffers overlap", async () => {
    const f = await fixture();
    const results = await Promise.allSettled([f.create(0, 0), f.create(0, 1)]);
    expect(
      results.filter((result) => result.status === "fulfilled"),
    ).toHaveLength(1);
    expect(
      results.filter((result) => result.status === "rejected"),
    ).toHaveLength(1);
    expect(await models.Meeting.countDocuments({ status: "confirmed" })).toBe(
      1,
    );
  });
  it("rejects concurrent same-host bookings and allows two hosts at the same time", async () => {
    const f = await fixture();
    const results = await Promise.allSettled([f.create(), f.create()]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(results.filter((r) => r.status === "rejected")).toHaveLength(1);
    await expect(f.create(1)).resolves.toMatchObject({ status: "confirmed" });
    expect(await models.Meeting.countDocuments({ status: "confirmed" })).toBe(
      2,
    );
    expect(await models.OutboxJob.countDocuments()).toBe(4);
  });
  it("reschedules and changes host by PATCHing the same event with new attendees", async () => {
    const f = await fixture(),
      original = await f.create();
    expect(f.events.get(original!.googleEventId!)?.summary).toBe(
      meetingTitle(f.lead.companyName, original!.startUtc.toISOString()),
    );
    const result = await f.service.update(original!._id, {
      action: "update",
      hostId: f.hosts[1]._id,
      startUtc: f.slots[3].startUtc,
      notes: "Updated notes",
    });
    expect(result!.googleEventId).toBe(original!.googleEventId);
    expect(result!.hostId).toBe(f.hosts[1]._id);
    expect(f.patches[0].id).toBe(original!.googleEventId);
    expect(f.patches[0].body.summary).toBe(
      meetingTitle(f.lead.companyName, f.slots[3].startUtc),
    );
    expect(f.patches[0].body.attendees).toEqual([
      { email: f.lead.email, displayName: f.lead.fullName },
      { email: f.hosts[1].email, displayName: f.hosts[1].name },
    ]);
    expect(f.insertions()).toBe(1);
    expect(f.removed).toHaveLength(0);
  });
  it("cancels, frees the slot and soft deletes only after removing Google event", async () => {
    const f = await fixture(),
      original = await f.create();
    await f.service.update(original!._id, { action: "cancel" });
    expect((await models.Lead.findById(f.lead._id))!.status).toBe("CANCELLED");
    expect(f.patches[0].body).toEqual({ status: "cancelled" });
    await expect(f.create()).resolves.toMatchObject({ status: "confirmed" });
    await f.service.update(original!._id, { action: "delete" });
    expect(f.removed).toContain(original!.googleEventId);
    expect(
      (await models.Meeting.findById(original!._id))!.deletedAt,
    ).toBeInstanceOf(Date);
  });
  it("recovers a lost insert response without a duplicate event", async () => {
    const f = await fixture(),
      key = randomUUID();
    f.loseNext();
    await expect(f.create(0, 0, key)).rejects.toMatchObject({
      code: "GOOGLE_UNAVAILABLE",
    });
    const pending = await models.Meeting.findOne({
      status: "pending",
    }).orFail();
    expect(pending.recoveryRequired).toBe(true);
    expect(await models.MeetingOperation.countDocuments()).toBe(1);
    await expect(f.create(0, 0, key)).resolves.toMatchObject({
      status: "confirmed",
    });
    expect(f.insertions()).toBe(1);
    expect(await models.MeetingOperation.countDocuments()).toBe(0);
  });
  it("holds old and new slots during an ambiguous reschedule", async () => {
    const f = await fixture(),
      original = await f.create();
    f.calendar.patch = async () => {
      throw new AdminError(503, "GOOGLE_UNAVAILABLE", "Timeout", true);
    };
    await expect(
      f.service.update(original!._id, {
        action: "update",
        startUtc: f.slots[3].startUtc,
      }),
    ).rejects.toMatchObject({ code: "GOOGLE_UNAVAILABLE" });
    await expect(f.create(0, 3)).rejects.toMatchObject({ code: "SLOT_TAKEN" });
    const old = await models.Meeting.findById(original!._id).orFail();
    expect(old.startUtc.toISOString()).toBe(original!.startUtc.toISOString());
    expect(await models.MeetingOperation.countDocuments()).toBe(1);
  });
  it("returns booked times separately and leaves another host bookable at the same time", async () => {
    const f = await fixture();
    await f.create();
    const date = f.slots[0].startUtc.slice(0, 10);
    const result = await new AdminAvailability(connection, f.calendar).list(
      date,
      date,
    );
    expect(result.bookedSlots).toContainEqual(
      expect.objectContaining({
        startUtc: f.slots[0].startUtc,
        hostId: f.hosts[0]._id,
      }),
    );
    expect(result.slots).not.toContainEqual(
      expect.objectContaining({
        startUtc: f.slots[0].startUtc,
        hostId: f.hosts[0]._id,
      }),
    );
    expect(result.slots).toContainEqual(
      expect.objectContaining({
        startUtc: f.slots[0].startUtc,
        hostId: f.hosts[1]._id,
      }),
    );
  });
  it("reads changed host duration and time-off settings without redeploy", async () => {
    const f = await fixture(),
      date = f.slots[0].startUtc.slice(0, 10),
      availability = new AdminAvailability(connection, f.calendar);
    // Existing Phase 1 hosts predate the optional timeOff field.
    await models.Host.updateOne(
      { _id: f.hosts[0]._id },
      { $unset: { timeOff: "" } },
    );
    const before = await availability.list(date, date, f.hosts[0]._id);
    expect(before.slots.length).toBeGreaterThan(0);
    f.hosts[0].availability.slotDuration = 60;
    await f.hosts[0].save();
    const after = await availability.list(date, date, f.hosts[0]._id);
    expect(
      after.slots.every(
        (s) => Date.parse(s.endUtc) - Date.parse(s.startUtc) === 3600000,
      ),
    ).toBe(true);
    f.hosts[0].timeOff.push({
      startUtc: new Date(`${date}T00:00:00Z`),
      endUtc: new Date(`${date}T23:59:59Z`),
    });
    await f.hosts[0].save();
    expect(
      (await availability.list(date, date, f.hosts[0]._id)).slots,
    ).toHaveLength(0);
  });
  it("returns no slots for an inaccessible host while retaining another host's slots", async () => {
    const f = await fixture();
    f.calendar.busy = async (calendarId) => {
      if (calendarId === f.hosts[0].calendarId)
        throw new AdminError(422, "CALENDAR_NOT_SHARED", "notFound");
      return [];
    };
    const date = f.slots[0].startUtc.slice(0, 10),
      result = await new AdminAvailability(connection, f.calendar).list(
        date,
        date,
      );
    expect(result.slots.every((s) => s.hostId === f.hosts[1]._id)).toBe(true);
    expect(result.slots.length).toBeGreaterThan(0);
    expect(result.issues[0].code).toBe("CALENDAR_NOT_SHARED");
  });
});

describe("Sales-account Google adapter", () => {
  const key = "a".repeat(64),
    email = "sales@example.test";
  async function token() {
    await models.OAuthToken.create({
      email,
      encryptedRefreshToken: encryptRefreshToken("test-refresh", key),
      scopes: [
        "https://www.googleapis.com/auth/calendar.events",
        "https://www.googleapis.com/auth/calendar.freebusy",
      ],
    });
  }
  const config = {
    salesEmail: email,
    clientId: "test",
    clientSecret: "test",
    tokenKey: key,
  };
  it("fails closed for missing calendars or busy data and preserves Google's error reason", async () => {
    await token();
    for (const body of [
      { calendars: {} },
      { calendars: { host: { errors: [{ reason: "notFound" }] } } },
      { calendars: { host: {} } },
    ]) {
      const http = vi.fn(
        async (url: string | URL | Request) =>
          new Response(
            JSON.stringify(
              String(url).includes("oauth2")
                ? { access_token: "test-access" }
                : body,
            ),
            { status: 200 },
          ),
      );
      await expect(
        new SalesCalendar(connection, config, http).busy(
          "host",
          "2030-01-07T00:00:00Z",
          "2030-01-08T00:00:00Z",
          true,
        ),
      ).rejects.toMatchObject({ code: "CALENDAR_NOT_SHARED" });
    }
  });
  it("flags invalid_grant for reconnect", async () => {
    await token();
    const http = vi.fn(
      async () =>
        new Response(JSON.stringify({ error: "invalid_grant" }), {
          status: 400,
        }),
    );
    await expect(
      new SalesCalendar(connection, config, http).busy(
        "host",
        "2030-01-07T00:00:00Z",
        "2030-01-08T00:00:00Z",
      ),
    ).rejects.toMatchObject({ code: "CALENDAR_NOT_CONNECTED" });
    expect((await models.OAuthToken.findOne({ email }))!.needsReconnect).toBe(
      true,
    );
  });
  it("uses a deterministic Google ID, Meet request ID and fetches after a 409", async () => {
    await token();
    const id = randomUUID(),
      calls: { url: string; init?: RequestInit }[] = [];
    const http = vi.fn(
      async (url: string | URL | Request, init?: RequestInit) => {
        calls.push({ url: String(url), init });
        if (String(url).includes("oauth2"))
          return Response.json({ access_token: "test" });
        if (init?.method === "POST")
          return Response.json(
            { error: { message: "Exists", errors: [{ reason: "duplicate" }] } },
            { status: 409 },
          );
        return Response.json({
          id: deterministicEventId(id),
          status: "confirmed",
        });
      },
    );
    const result = await new SalesCalendar(connection, config, http).create(
      id,
      {},
    );
    expect(result.id).toBe(deterministicEventId(id));
    const call = calls.find((c) => c.url.includes("sendUpdates=all"))!;
    const body = JSON.parse(String(call.init!.body));
    expect(body.id).toBe(deterministicEventId(id));
    expect(body.conferenceData.createRequest.requestId).toBe(id);
    expect(call.url).toContain("conferenceDataVersion=1");
  });
});

describe("Atomic MongoDB outbox leases", () => {
  it("allows one claimant and reclaims expired jobs without stale completion", async () => {
    const job = await models.OutboxJob.create({
      type: "NOTIFY_TEAM",
      payload: { leadId: randomUUID() },
      idempotencyKey: randomUUID(),
    });
    const a = new MongoOutboxRepository(connection),
      b = new MongoOutboxRepository(connection),
      results = await Promise.all([a.claim(1), b.claim(1)]);
    expect(results.flat()).toHaveLength(1);
    const first = results.flat()[0];
    await models.OutboxJob.updateOne(
      { _id: job._id },
      { $set: { leaseExpiresAt: new Date(Date.now() - 1000) } },
    );
    const [second] = await b.claim(1);
    expect(second.leaseToken).not.toBe(first.leaseToken);
    await a.complete(first);
    expect((await models.OutboxJob.findById(job._id))!.status).toBe(
      "processing",
    );
    await b.complete(second);
    expect((await models.OutboxJob.findById(job._id))!.status).toBe("done");
  });
});
