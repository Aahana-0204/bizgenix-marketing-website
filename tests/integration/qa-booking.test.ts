/* eslint-disable @typescript-eslint/no-explicit-any -- QA harness inspects dynamic HTTP/provider payloads and mutable test-only dependency mocks. */
// QA-only probes. Application code is deliberately unchanged.
import { randomUUID } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import mongoose, { type Connection } from "mongoose";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import { hash as bcryptHash } from "bcryptjs";
import { beforeAll, beforeEach, afterAll, it, expect, vi } from "vitest";
import {
  ensureMongoIndexes,
  mongoModels,
} from "@/infrastructure/mongodb/models";
import {
  SalesCalendar,
  clearSalesBusyCache,
} from "@/infrastructure/google/sales-calendar";
import { encryptRefreshToken } from "@/infrastructure/google/security";
import { AdminMeetings } from "@/application/admin/meetings";
import {
  AdminAvailability,
  candidates,
} from "@/application/admin/availability";
import { authenticate, ADMIN_COOKIE } from "@/application/admin/auth";
import {
  MongoLeadRepository,
  MongoOutboxRepository,
} from "@/infrastructure/mongodb/repositories";
import { CreateOrUpdateLead } from "@/application/CreateOrUpdateLead";
import { ProcessOutbox } from "@/application/ProcessOutbox";
import { indiaDate } from "@/domain/scheduling";
import { defaultHost } from "@/shared/admin";

const state = vi.hoisted(() => ({
  services: null as any,
  context: null as any,
  cookie: "",
  jar: null as any,
  env: {
    MONGODB_URI: "QA-isolated-replica",
    NEXT_PUBLIC_SITE_URL: "http://qa.test",
    ADMIN_JWT_SECRET: "QA-admin-secret-longer-than-thirty-two-characters",
    SALES_EMAIL: "qa-sales@example.test",
  },
  logs: [] as unknown[],
  after: [] as (() => Promise<void>)[],
}));
vi.mock("server-only", () => ({}));
vi.mock("@/config/server", () => ({ env: state.env }));
vi.mock("next/headers", () => ({ cookies: async () => state.jar }));
vi.mock("next/server", () => ({
  after: (fn: () => Promise<void>) => state.after.push(fn),
}));
vi.mock("@/composition/mongo", () => ({
  mongoServices: async () => state.services,
}));
vi.mock("@/composition/container", () => ({
  container: () => {
    throw Error("QA: legacy path unexpectedly used");
  },
}));
vi.mock("@/composition/google-calendar", () => ({
  googleScheduling: () => {
    throw Error("QA: legacy Google unexpectedly used");
  },
}));
vi.mock("@/infrastructure/mongodb/client", () => ({
  mongoConnection: async () => state.context.connection,
}));
vi.mock("@/infrastructure/admin/context", () => ({
  salesCalendar: () => state.context.calendar,
  requireAdmin: async () => ({
    ...state.context,
    admin: await authenticate(
      state.context.connection,
      state.cookie,
      state.env.ADMIN_JWT_SECRET,
    ),
  }),
}));
vi.mock("@/infrastructure/logger", () => ({
  logger: {
    error: (...args: unknown[]) => state.logs.push(args),
    warn: (...args: unknown[]) => state.logs.push(args),
  },
  reportFailure: (...args: unknown[]) => state.logs.push(args),
}));
import { POST as capture } from "@/app/api/leads/route";
import { POST as book } from "@/app/api/bookings/route";
import { GET as availability } from "@/app/api/availability/route";
import * as adminRoutes from "@/app/api/admin/[...path]/route";

let replica: MongoMemoryReplSet,
  connection: Connection,
  m: ReturnType<typeof mongoModels>;
let calendar: SalesCalendar,
  events: Map<string, any>,
  calls: any[],
  hosts: any[],
  date: string,
  slot: string;
let mode = "",
  busyByHost: Record<string, any>,
  failedHost = "";
const key = "ab".repeat(32),
  secret = "QA-booking-secret-longer-than-thirty-two-characters";
const evidence: Record<string, unknown> = {};
function record(label: string, value: unknown) {
  evidence[label] = value;
}
function request(path: string, method = "GET", body?: unknown, token?: string) {
  return new Request(`http://qa.test${path}`, {
    method,
    headers: {
      origin: "http://qa.test",
      "content-type": "application/json",
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    ...(body && method !== "GET" && method !== "HEAD"
      ? { body: JSON.stringify(body) }
      : {}),
  });
}
async function admin(path: string, method = "GET", body?: unknown) {
  return (adminRoutes as any)[method](
    request(`/api/admin/${path}`, method, body),
    { params: Promise.resolve({ path: path.split("?")[0].split("/") }) },
  );
}
async function payload(r: Response) {
  return { status: r.status, body: await r.json() };
}
async function lead(tag: string = randomUUID(), mobile = "9876543210") {
  const r = await capture(
    request("/api/leads", "POST", {
      kind: "DEMO_BOOKING",
      full_name: `QA-${tag}`,
      company_name: "QA-Company",
      work_email: `qa-${tag}@example.test`,
      mobile,
      consent: true,
      analytics_consent: false,
      attribution: { utm_source: "QA-source", utm_campaign: "QA-campaign" },
    }),
  );
  expect(r.status).toBe(200);
  return r.json();
}
async function booking(l: any, host = 0, start = slot) {
  return book(
    request(
      "/api/bookings",
      "POST",
      { leadId: l.leadId, startAt: start, presenter: hosts[host].email },
      l.statusToken,
    ),
  );
}
async function list(host?: string, fresh = false, ignore?: string) {
  return new AdminAvailability(connection, calendar).list(
    date,
    date,
    host,
    ignore,
    fresh,
  );
}
async function http(url: string | URL | Request, init?: RequestInit) {
  const u = String(url),
    method = init?.method || "GET",
    body = init?.body
      ? JSON.parse(String(init.body).startsWith("{") ? String(init.body) : "{}")
      : null;
  if (u.includes("oauth2.googleapis.com")) {
    if (mode === "invalid_grant")
      return Response.json({ error: "invalid_grant" }, { status: 400 });
    return Response.json({ access_token: "QA-test-access" });
  }
  calls.push({ url: u, method, body });
  if (mode === "full-down")
    return Response.json(
      {
        error: {
          message: "QA-all calendar operations down",
          errors: [{ reason: "backendError" }],
        },
      },
      { status: 503 },
    );
  if (u.endsWith("/freeBusy")) {
    const id = body.items[0].id;
    return Response.json({
      calendars: {
        [id]:
          id === failedHost
            ? { errors: [{ reason: "notFound" }] }
            : { busy: busyByHost[id] || [] },
      },
    });
  }
  if (mode === "lookup-down" && method === "GET" && u.includes("/events/"))
    return Response.json(
      {
        error: {
          message: "QA lookup unavailable",
          errors: [{ reason: "backendError" }],
        },
      },
      { status: 503 },
    );
  const id = decodeURIComponent(new URL(u).pathname.split("/").at(-1)!);
  if (method === "POST") {
    if (mode === "down")
      return Response.json(
        {
          error: {
            message: "QA-backend down",
            errors: [{ reason: "backendError" }],
          },
        },
        { status: 503 },
      );
    if (mode === "rate")
      return Response.json(
        {
          error: {
            message: "QA-quota",
            errors: [{ reason: "rateLimitExceeded" }],
          },
        },
        { status: 403 },
      );
    if (events.has(body.id))
      return Response.json(
        { error: { errors: [{ reason: "duplicate" }] } },
        { status: 409 },
      );
    const event = {
      ...body,
      status: "confirmed",
      hangoutLink: "https://meet.google.com/qa-test-room",
      iCalUID: `${body.id}@QA-test`,
      organizer: { email: "qa-sales@example.test" },
    };
    events.set(body.id, event);
    record(
      "pending-before-google-create",
      await m.Meeting.findOne({ googleEventId: body.id })
        .select("status startUtc endUtc")
        .lean(),
    );
    if (mode === "lost") {
      mode = "";
      throw new TypeError("QA-lost response after insert");
    }
    return Response.json(event);
  }
  if (method === "PATCH") {
    const e = { ...events.get(id), ...body, id };
    events.set(id, e);
    return Response.json(e);
  }
  if (method === "DELETE") {
    events.delete(id);
    return new Response(null, { status: 204 });
  }
  if (id === "events")
    return Response.json({ items: busyByHost["QA-events"] || [] });
  return events.has(id)
    ? Response.json(events.get(id))
    : Response.json(
        { error: { errors: [{ reason: "notFound" }] } },
        { status: 404 },
      );
}
beforeAll(async () => {
  replica = await MongoMemoryReplSet.create({
    replSet: { count: 1, storageEngine: "wiredTiger" },
  });
  connection = await mongoose
    .createConnection(replica.getUri("QA_booking_audit"), { autoIndex: false })
    .asPromise();
  m = await ensureMongoIndexes(connection);
}, 180000);
beforeEach(async () => {
  for (const model of Object.values(m)) await model.collection.deleteMany({});
  clearSalesBusyCache();
  state.logs = [];
  state.after = [];
  state.cookie = "";
  mode = "";
  failedHost = "";
  busyByHost = {};
  events = new Map();
  calls = [];
  state.jar = {
    get: (name: string) =>
      name === ADMIN_COOKIE && state.cookie
        ? { value: state.cookie }
        : undefined,
    set: (_name: string, value: string, options: unknown) => {
      state.cookie = value;
      record("admin-cookie-options", options);
    },
  };
  calendar = new SalesCalendar(
    connection,
    {
      salesEmail: "qa-sales@example.test",
      clientId: "QA-client",
      clientSecret: "QA-client-secret",
      tokenKey: key,
    },
    http as typeof fetch,
  );
  await m.OAuthToken.create({
    email: "qa-sales@example.test",
    encryptedRefreshToken: encryptRefreshToken("QA-refresh", key),
    scopes: [
      "https://www.googleapis.com/auth/calendar.events",
      "https://www.googleapis.com/auth/calendar.freebusy",
    ],
  });
  hosts = await m.Host.create(
    ["Khushi", "Pranesh"].map((name) => ({
      name: `QA-${name}`,
      email: `qa-${name.toLowerCase()}@example.test`,
      calendarId: `qa-${name.toLowerCase()}@example.test`,
    })),
  );
  date = "";
  for (let d = 1; d < 8 && !date; d++) {
    const v = indiaDate(new Date(Date.now() + d * 86400000));
    if (candidates(hosts[0].toObject(), v).length) date = v;
  }
  slot = candidates(hosts[0].toObject(), date)[0].startUtc;
  const repo = new MongoLeadRepository(connection),
    jobs = new MongoOutboxRepository(connection);
  state.context = { connection, models: m, calendar };
  state.services = {
    connection,
    models: m,
    leads: repo,
    jobs,
    secret,
    limiter: { allowAvailability: async () => true },
    createLead: new CreateOrUpdateLead(repo, { allow: async () => true }),
    outbox: { execute: async () => ({ processed: 0, completed: 0 }) },
  };
});
afterAll(async () => {
  if (connection) {
    for (const model of Object.values(m)) await model.collection.deleteMany({});
    record("cleanup", {
      database: connection.name,
      remaining:
        (await m.Meeting.countDocuments()) +
        (await m.Lead.countDocuments()) +
        (await m.Host.countDocuments()),
    });
    await connection.dropDatabase();
    await connection.close();
  }
  await replica?.stop();
  mkdirSync("audit/qa-2026-12-12", { recursive: true });
  writeFileSync(
    "audit/qa-2026-12-12/probe-evidence.json",
    JSON.stringify(evidence, null, 2),
  );
});

it("QA-01 login cookie and anonymous guards across all admin route families and methods", async () => {
  await m.AdminUser.create({
    email: "qa-admin@example.test",
    passwordHash: await bcryptHash("QA-test-password", 4),
  });
  const paths = [
    "auth/me",
    "auth/logout",
    "hosts",
    "hosts/QA-host",
    "hosts/QA-host/test-calendar",
    "meetings",
    "meetings/QA-meeting",
    "meetings/QA-meeting/retry",
    "leads",
    "availability",
    "google/status",
    "prompts",
    "settings/post-meeting",
    "recordings",
    "dashboard",
    "unknown",
  ];
  const statuses = [];
  for (const path of paths)
    for (const method of ["GET", "POST", "PATCH", "DELETE"]) {
      const r = await admin(path, method, {});
      statuses.push([method, path, r.status]);
      expect(r.status).toBe(401);
    }
  record("01-anonymous-guards", statuses);
  const response = await payload(
    await admin("auth/login", "POST", {
      email: "qa-admin@example.test",
      password: "QA-test-password",
    }),
  );
  record("01-login", response);
  expect(response.status).toBe(200);
  expect((await admin("auth/me")).status).toBe(200);
});
async function signIn() {
  const a = await m.AdminUser.create({
    email: "qa-admin@example.test",
    passwordHash: await bcryptHash("QA-test-password", 4),
  });
  const { signAdmin } = await import("@/application/admin/auth");
  state.cookie = await signAdmin(a._id, 0, state.env.ADMIN_JWT_SECRET);
}
it("QA-02/03 add engineer and real adapter fail-closed responses", async () => {
  await signIn();
  const input = {
    ...defaultHost,
    name: "QA-Engineer",
    email: "qa-engineer@example.test",
    calendarId: "QA-calendar",
  };
  const added = await payload(await admin("hosts", "POST", input));
  expect(added.status).toBe(201);
  const success = await payload(
    await admin(`hosts/${added.body._id}/test-calendar`, "POST", {}),
  );
  expect(success.status).toBe(200);
  failedHost = "QA-calendar";
  const failure = await payload(
    await admin(`hosts/${added.body._id}/test-calendar`, "POST", {}),
  );
  expect(failure.body.code).toBe("CALENDAR_NOT_SHARED");
  const slots = await list(added.body._id, true);
  expect(slots.slots).toEqual([]);
  expect(slots.issues[0].code).toBe("CALENDAR_NOT_SHARED");
  record("02-03-calendar-access", {
    success,
    failure,
    slots,
    logs: state.logs,
  });
});
it("QA-04 host settings immediately affect slots without redeploy", async () => {
  await signIn();
  const id = hosts[0]._id;
  const apply = async (av: any) => {
    const input = {
      ...hosts[0].toObject(),
      timeOff: [],
      availability: { ...hosts[0].toObject().availability, ...av },
    };
    expect((await admin(`hosts/${id}`, "PATCH", input)).status).toBe(200);
    return list(id);
  };
  const baseline = (await list(id)).slots;
  const sixty = (await apply({ slotDuration: 60 })).slots;
  expect(
    sixty.every(
      (s) => Date.parse(s.endUtc) - Date.parse(s.startUtc) === 3600000,
    ),
  ).toBe(true);
  const thirty = (await apply({ slotDuration: 30, breaks: [] })).slots;
  expect(thirty.length).toBeGreaterThan(baseline.length);
  const noNotice = (await apply({ minNoticeHours: 168 })).slots;
  expect(noNotice).toEqual([]);
  const horizon = (await apply({ maxDaysAhead: 1 })).slots;
  expect(horizon).toEqual([]);
  busyByHost[hosts[0].calendarId] = [
    { start: slot, end: new Date(Date.parse(slot) + 1800000).toISOString() },
  ];
  clearSalesBusyCache();
  const buffer = (await apply({ bufferMinutes: 60 })).slots;
  expect(buffer.length).toBeLessThan(baseline.length);
  const hours = (
    await apply({ workingHours: { start: "16:00", end: "18:00" }, breaks: [] })
  ).slots;
  expect(
    hours.every(
      (s) => Date.parse(s.startUtc) >= Date.parse(`${date}T16:00:00+05:30`),
    ),
  ).toBe(true);
  const weekendOnly = (await apply({ workingDays: [0, 6] })).slots;
  expect(weekendOnly).toEqual([]);
  record("04-settings", {
    baseline: baseline.length,
    sixty: sixty.length,
    thirty: thirty.length,
    notice: noNotice.length,
    horizon: horizon.length,
    buffer: buffer.length,
  });
});
it("QA-05 deactivate removes slots and preserves existing meeting", async () => {
  const l = await lead();
  expect((await booking(l)).status).toBe(200);
  const before = await m.Meeting.findOne().lean();
  await m.Host.updateOne({ _id: hosts[0]._id }, { $set: { isActive: false } });
  expect((await list(hosts[0]._id)).slots).toEqual([]);
  expect((await m.Meeting.findOne().orFail())._id).toBe(before!._id);
  record("05-deactivation", {
    meetingId: before!._id,
    status: (await m.Meeting.findOne().orFail()).status,
    slots: 0,
  });
});
it("QA-06/07/08/09/12 exact weekday break notice horizon and UTC boundaries", async () => {
  const now = new Date("2026-12-14T03:00:00Z"),
    h = hosts[0].toObject();
  const thirty = candidates(h, "2026-12-14", now);
  expect(thirty).toHaveLength(11);
  expect(thirty.map((s) => s.startUtc)).toContain("2026-12-14T07:00:00.000Z"); //12:30-13:00
  expect(
    thirty.some(
      (s) =>
        Date.parse(s.startUtc) < Date.parse("2026-12-14T09:30:00Z") &&
        Date.parse(s.endUtc) > Date.parse("2026-12-14T07:30:00Z"),
    ),
  ).toBe(false);
  h.availability.slotDuration = 60;
  const sixty = candidates(h, "2026-12-14", now);
  expect(sixty.map((s) => s.startUtc)).not.toContain(
    "2026-12-14T07:00:00.000Z",
  );
  expect(
    sixty.every(
      (s) => Date.parse(s.endUtc) <= Date.parse("2026-12-14T12:30:00Z"),
    ),
  ).toBe(true);
  expect(candidates(h, "2026-12-19", now)).toEqual([]);
  expect(candidates(h, "2026-12-20", now)).toEqual([]);
  expect(candidates(h, "2027-01-13", now)).toEqual([]);
  expect(candidates(h, "2027-01-12", now).length).toBeGreaterThan(0);
  expect(
    candidates(h, "2026-12-14", new Date("2026-12-14T05:01:00Z")).every(
      (s) => Date.parse(s.startUtc) >= Date.parse("2026-12-14T07:01:00Z"),
    ),
  ).toBe(true);
  expect(indiaDate(new Date("2026-12-13T18:29:59Z"))).toBe("2026-12-13");
  expect(indiaDate(new Date("2026-12-13T18:30:00Z"))).toBe("2026-12-14");
  record("06-12-boundaries", {
    thirty,
    sixty,
    midnight: "18:30Z = next day 00:00 IST",
    notice: "07:01Z cutoff respected",
    horizon: "day30 excluded",
  });
});
it("QA-10/11 busy blocks plus buffers and all-day blocking (mock Google)", async () => {
  const busyStart = new Date(Date.parse(slot) + 3600000).toISOString();
  busyByHost[hosts[0].calendarId] = [
    {
      start: busyStart,
      end: new Date(Date.parse(busyStart) + 1800000).toISOString(),
    },
  ];
  const result = await list(hosts[0]._id, true);
  expect(result.slots.some((s) => s.startUtc === busyStart)).toBe(false);
  const neighbour = new Date(Date.parse(busyStart) + 1800000).toISOString(),
    previous = new Date(Date.parse(busyStart) - 1800000).toISOString();
  expect(
    result.slots.some(
      (s) => s.startUtc === neighbour || s.startUtc === previous,
    ),
  ).toBe(false);
  busyByHost[hosts[0].calendarId] = [
    {
      start: `${date}T00:00:00+05:30`,
      end: new Date(
        Date.parse(`${date}T00:00:00+05:30`) + 86400000,
      ).toISOString(),
    },
  ];
  expect((await list(hosts[0]._id, true)).slots).toEqual([]);
  record("10-11-busy", {
    blockedStart: busyStart,
    blockedPrevious: previous,
    blockedNext: neighbour,
    allDaySlots: 0,
  });
});
it("QA-13/14/15/17 happy path HTTP DB organizer payload outbox and two host grouping", async () => {
  const a = await payload(
    await availability(request(`/api/availability?date=${date}`)),
  );
  expect(a.status).toBe(200);
  expect(a.body.groups[0].hosts).toHaveLength(2);
  const l = await lead("happy");
  const again = await lead("happy");
  expect(again.leadId).toBe(l.leadId);
  const res = await payload(await booking(l));
  expect(res.status).toBe(200);
  const meeting = await m.Meeting.findOne().lean(),
    saved = await m.Lead.findById(l.leadId).lean();
  expect(meeting!.status).toBe("confirmed");
  expect(saved!.status).toBe("BOOKED");
  expect(saved!.assignedHostId).toBe(hosts[0]._id);
  expect(saved!.consentAt).toBeInstanceOf(Date);
  expect((saved!.attribution as any).utm_source).toBe("QA-source");
  const created = calls.find(
    (c) => c.method === "POST" && c.url.includes("/events?"),
  );
  expect(created.url).toContain(
    "/calendars/primary/events?sendUpdates=all&conferenceDataVersion=1",
  );
  expect(created.body.attendees.map((a: any) => a.email)).toEqual([
    saved!.email,
    hosts[0].email,
  ]);
  expect(created.body.summary).toContain("QA-");
  expect(meeting!.meetLink).toBe("https://meet.google.com/qa-test-room");
  const delivered: string[] = [];
  const worker = new ProcessOutbox(
    new MongoOutboxRepository(connection),
    {
      send: async (j) => {
        delivered.push(j.idempotencyKey);
      },
    },
    () => {},
  );
  const first = await worker.execute(),
    second = await worker.execute();
  expect(first.completed).toBe(4);
  expect(second.completed).toBe(0);
  expect(new Set(delivered).size).toBe(4);
  record("13-17-happy", {
    group: a.body.groups[0],
    response: res,
    meeting,
    lead: {
      id: saved!._id,
      status: saved!.status,
      assignedHostId: saved!.assignedHostId,
      consentAt: saved!.consentAt,
      attribution: saved!.attribution,
    },
    created,
    worker: { first, second, delivered },
  });
});
it("QA-19 cache hit still removes DB holds and buffers; cancellation clears cache", async () => {
  await list();
  const before = calls.filter((c) => c.url.endsWith("/freeBusy")).length;
  const l = await lead();
  await booking(l);
  await list();
  const warm = calls.filter((c) => c.url.endsWith("/freeBusy")).length;
  const repeated = await list();
  expect(calls.filter((c) => c.url.endsWith("/freeBusy")).length).toBe(warm);
  expect(
    repeated.slots
      .filter((s) => s.hostId === hosts[0]._id)
      .some(
        (s) =>
          s.startUtc === slot ||
          s.startUtc === new Date(Date.parse(slot) + 1800000).toISOString(),
      ),
  ).toBe(false);
  const clock = vi.spyOn(Date, "now").mockReturnValue(Date.now() + 46000);
  try {
    await list();
    expect(
      calls.filter((c) => c.url.endsWith("/freeBusy")).length,
    ).toBeGreaterThan(warm);
  } finally {
    clock.mockRestore();
  }
  const id = (await m.Meeting.findOne())!._id;
  await new AdminMeetings(connection, calendar).update(id, {
    action: "cancel",
  });
  expect(
    (await list()).slots.some(
      (s) => s.hostId === hosts[0]._id && s.startUtc === slot,
    ),
  ).toBe(true);
  record("19-cache", {
    before,
    warm,
    afterCancelFreeBusyCalls: calls.filter((c) => c.url.endsWith("/freeBusy"))
      .length,
    slotReopened: true,
  });
});
it("QA-20/22/24 concurrent same-host, different-host, and sequential retry", async () => {
  const a = await lead(),
    b = await lead();
  const results = await Promise.all([booking(a), booking(b)]);
  const data = await Promise.all(results.map(payload));
  expect(data.map((r) => r.status).sort()).toEqual([200, 409]);
  expect(data.find((r) => r.status === 409)!.body.code).toBe("SLOT_TAKEN");
  const winner = data[0].status === 200 ? a : b;
  expect((await booking(winner)).status).toBe(200);
  expect((await booking(await lead(), 1)).status).toBe(200);
  expect(events.size).toBe(2);
  expect(
    calls.filter((c) => c.method === "POST" && c.url.includes("/events?")),
  ).toHaveLength(2);
  record("20-22-24-concurrency", {
    responses: data,
    eventCount: events.size,
    meetings: await m.Meeting.find().select("hostId status startUtc").lean(),
  });
});
it("QA-21 overlapping changed durations for one host rejected", async () => {
  await m.Host.updateOne(
    { _id: hosts[0]._id },
    { $set: { "availability.slotDuration": 60 } },
  );
  expect((await booking(await lead())).status).toBe(200);
  await m.Host.updateOne(
    { _id: hosts[0]._id },
    { $set: { "availability.slotDuration": 30 } },
  );
  const second = await payload(
    await booking(
      await lead(),
      0,
      new Date(Date.parse(slot) + 1800000).toISOString(),
    ),
  );
  expect(second.status).toBe(409);
  expect(second.body.code).toBe("SLOT_TAKEN");
  record("21-overlap", second);
});
it("QA-25 lost response retains pending hold and retry reuses ONE event", async () => {
  const l = await lead();
  mode = "lost";
  const first = await payload(await booking(l));
  expect(first.status).toBe(503);
  const held = await m.Meeting.findOne().lean();
  expect(held!.status).toBe("pending");
  expect(held!.recoveryRequired).toBe(true);
  expect(
    (await list(hosts[0]._id, true)).slots.some((s) => s.startUtc === slot),
  ).toBe(false);
  const retry = await payload(await booking(l));
  expect(retry.status).toBe(200);
  expect(events.size).toBe(1);
  expect(
    calls.filter((c) => c.method === "POST" && c.url.includes("/events?")),
  ).toHaveLength(1);
  record("25-timeout", { first, held, retry, eventCount: events.size });
});
it("QA-26 ambiguous Google insert503 retains the hold and tells the client to retry the saved operation", async () => {
  const l = await lead();
  mode = "down";
  const response = await payload(await booking(l));
  const meeting = await m.Meeting.findOne().lean();
  const offered = (await list(hosts[0]._id, true)).slots.some(
    (s) => s.startUtc === slot,
  );
  record("26-down", {
    response,
    meeting,
    offered,
    events: events.size,
    leadSaved: Boolean(await m.Lead.findById(l.leadId)),
  });
  expect(response.body.code).toBe("GOOGLE_UNAVAILABLE");
  expect(response.body.retryable).toBe(true);
  expect(response.body.bookingPending).toBe(true);
  expect(meeting!.status).toBe("pending");
  expect(offered).toBe(false);
  expect(events.size).toBe(0);
});
it("QA-26 a pre-write outage records a failed attempt, saves the lead and frees the slot", async () => {
  const l = await lead();
  mode = "full-down";
  const response = await payload(await booking(l));
  expect(response.body.code).toBe("GOOGLE_UNAVAILABLE");
  expect(response.body.retryable).toBe(true);
  expect(response.body.bookingPending).toBe(false);
  expect(await m.Meeting.countDocuments({ status: "failed" })).toBe(1);
  expect(await m.MeetingOperation.countDocuments()).toBe(0);
  expect(await m.Lead.countDocuments()).toBe(1);
  mode = "";
  clearSalesBusyCache();
  expect(
    (await list(hosts[0]._id, true)).slots.some((s) => s.startUtc === slot),
  ).toBe(true);
  record("26-full-outage", {
    response,
    meetingCount: 1,
    leadCount: 1,
    slotFreeAfterRecovery: true,
  });
});
it("QA-26 failure during event lookup before any write frees the hold and retries safely", async () => {
  const l = await lead();
  mode = "lookup-down";
  const response = await payload(await booking(l));
  expect(response.body).toMatchObject({
    code: "GOOGLE_UNAVAILABLE",
    retryable: true,
    bookingPending: false,
  });
  expect((await m.Meeting.findOne().orFail()).status).toBe("failed");
  expect(await m.MeetingOperation.countDocuments()).toBe(0);
  expect(events.size).toBe(0);
  mode = "";
  clearSalesBusyCache();
  expect(
    (await list(hosts[0]._id, true)).slots.some((s) => s.startUtc === slot),
  ).toBe(true);
  expect((await booking(l)).status).toBe(200);
  expect(await m.Meeting.countDocuments()).toBe(1);
  expect(events.size).toBe(1);
});
it("QA-27 rate limit reconnect and actual Google reason without tokens", async () => {
  mode = "rate";
  const r = await payload(await booking(await lead()));
  expect(r.status).toBe(429);
  expect(r.body.code).toBe("RATE_LIMITED");
  expect(r.body.bookingPending).toBe(false);
  expect((await m.Meeting.findOne().orFail()).status).toBe("failed");
  expect(await m.MeetingOperation.countDocuments()).toBe(0);
  mode = "invalid_grant";
  clearSalesBusyCache();
  const revoked = await payload(
    await availability(request(`/api/availability?date=${date}`)),
  );
  expect(revoked.body.code).toBe("CALENDAR_NOT_CONNECTED");
  expect((await m.OAuthToken.findOne().orFail()).needsReconnect).toBe(true);
  const status = await calendar.status();
  expect(status.needsReconnect).toBe(true);
  expect(JSON.stringify(state.logs)).toContain("rateLimitExceeded");
  expect(JSON.stringify(state.logs)).not.toContain("QA-refresh");
  expect(JSON.stringify(state.logs)).not.toContain("QA-test-access");
  record("27-errors", { rate: r, revoked, status, logs: state.logs });
});
it("QA-28 list filter search and detail show correct joined records", async () => {
  await signIn();
  await booking(await lead("filters"));
  const meeting = await m.Meeting.findOne();
  const filters = await payload(
    await admin(
      `meetings?status=confirmed&host=${hosts[0]._id}&from=${date}&to=${date}&search=QA-filters`,
    ),
  );
  expect(filters.body.total).toBe(1);
  const empty = await payload(
    await admin("meetings?search=QA-no-such-company"),
  );
  expect(empty.body.total).toBe(0);
  const detail = await payload(await admin(`meetings/${meeting!._id}`));
  expect(detail.body.lead.companyName).toBe("QA-Company");
  expect(detail.body.host.name).toBe("QA-Khushi");
  expect(detail.body.meetLink).toBeTruthy();
  record("28-admin-reads", { filters, empty, detail });
});
it("QA-29/30 reschedule and change host PATCH same id; unavailable/break reject", async () => {
  await booking(await lead());
  const old = (await m.Meeting.findOne())!,
    service = new AdminMeetings(connection, calendar);
  const next = candidates(hosts[1].toObject(), date)[3].startUtc;
  const updated = await service.update(old._id, {
    action: "update",
    hostId: hosts[1]._id,
    startUtc: next,
    notes: "QA-updated notes",
  });
  expect(updated!.googleEventId).toBe(old.googleEventId);
  expect(updated!.meetLink).toBe(old.meetLink);
  const patch = calls.find((c) => c.method === "PATCH");
  expect(patch.url).toContain(old.googleEventId);
  expect(patch.body.attendees[1].email).toBe(hosts[1].email);
  expect(patch.body.description).toContain("QA-updated notes");
  expect(patch.url).toContain("sendUpdates=all");
  expect(
    (await list(hosts[0]._id, true)).slots.some((s) => s.startUtc === slot),
  ).toBe(true);
  expect(
    (await list(hosts[1]._id, true)).slots.some((s) => s.startUtc === next),
  ).toBe(false);
  await expect(
    service.update(old._id, {
      action: "update",
      startUtc: new Date(`${date}T13:00:00+05:30`).toISOString(),
    }),
  ).rejects.toMatchObject({ code: "SLOT_TAKEN" });
  const taken = new Date(`${date}T15:00:00+05:30`).toISOString();
  expect((await booking(await lead(), 1, taken)).status).toBe(200);
  await expect(
    service.update(old._id, { action: "update", startUtc: taken }),
  ).rejects.toMatchObject({ code: "SLOT_TAKEN" });
  record("29-30-reschedule", {
    patch,
    meeting: updated,
    oldSlotFree: true,
    newSlotBlocked: true,
  });
});
it("QA-31/32 cancel delete then repeat delete has no second external removal", async () => {
  await signIn();
  await booking(await lead());
  const id = (await m.Meeting.findOne())!._id;
  const cancel = await payload(
    await admin(`meetings/${id}`, "PATCH", { action: "cancel" }),
  );
  expect(cancel.body.status).toBe("cancelled");
  expect(
    (await list()).slots.some(
      (s) => s.startUtc === slot && s.hostId === hosts[0]._id,
    ),
  ).toBe(true);
  const first = await payload(await admin(`meetings/${id}`, "DELETE", {})),
    second = await payload(await admin(`meetings/${id}`, "DELETE", {}));
  expect(first.status).toBe(200);
  expect(second.status).toBe(404);
  expect(calls.filter((c) => c.method === "DELETE")).toHaveLength(1);
  expect((await m.Meeting.findById(id))!.deletedAt).toBeInstanceOf(Date);
  record("31-32-cancel-delete", { cancel, first, second, externalDeletes: 1 });
});
it("QA-33 admin and public booking compete in same host transaction", async () => {
  const l1 = await lead(),
    l2 = await lead();
  const adminService = new AdminMeetings(connection, calendar);
  const results = await Promise.allSettled([
    adminService.create({
      leadId: l1.leadId,
      hostId: hosts[0]._id,
      startUtc: slot,
      notes: "QA-admin",
      requestKey: randomUUID(),
    }),
    booking(l2),
  ]);
  expect(await m.Meeting.countDocuments({ status: "confirmed" })).toBe(1);
  expect(events.size).toBe(1);
  record(
    "33-admin-public-race",
    await Promise.all(
      results.map(async (r) =>
        r.status === "rejected"
          ? { error: r.reason.code }
          : r.value instanceof Response
            ? await payload(r.value)
            : { status: r.value?.status },
      ),
    ),
  );
});
it("QA-BUG-EMAIL same email different phone reuses the lead and updates its phone", async () => {
  const first = await lead("repeat-email"),
    second = await lead("repeat-email", "9876543211");
  expect(first.leadId).toBe(second.leadId);
  expect(await m.Lead.countDocuments()).toBe(1);
  expect((await m.Lead.findById(first.leadId).orFail()).phoneE164).toBe(
    "+919876543211",
  );
  record("BUG-email-dedupe", {
    firstId: first.leadId,
    secondId: second.leadId,
    email: "qa-repeat-email@example.test",
    count: 1,
  });
});
it("QA-BUG-EMAIL concurrent repeat email captures create one canonical identity", async () => {
  const results = await Promise.all([
    lead("concurrent-email"),
    lead("concurrent-email", "9876543211"),
  ]);
  expect(results[0].leadId).toBe(results[1].leadId);
  expect(await m.Lead.countDocuments()).toBe(1);
});
it("QA-BUG-EMAIL reuses a legacy identity and preserves its booked meeting", async () => {
  const first = await lead("legacy-email");
  await m.Lead.updateOne(
    { _id: first.leadId },
    { $set: { dedupeKey: "QA-old-email-and-phone-key" } },
  );
  expect((await booking(first)).status).toBe(200);
  const meeting = await m.Meeting.findOne().orFail();
  const repeated = await lead("legacy-email", "9876543211");
  expect(repeated.leadId).toBe(first.leadId);
  expect(await m.Lead.countDocuments()).toBe(1);
  expect((await m.Lead.findById(first.leadId).orFail()).status).toBe("BOOKED");
  expect((await m.Meeting.findById(meeting._id).orFail()).leadId).toBe(
    first.leadId,
  );
});
it("QA-BUG-RECOVERY legacy operations without a write marker retain their hold on reconnect errors", async () => {
  const l = await lead();
  mode = "lost";
  expect((await booking(l)).status).toBe(503);
  await m.MeetingOperation.collection.updateMany(
    {},
    { $unset: { writeState: "" } },
  );
  mode = "invalid_grant";
  const response = await payload(await booking(l));
  expect(response.body.bookingPending).toBe(true);
  expect((await m.Meeting.findOne().orFail()).status).toBe("pending");
  expect(await m.MeetingOperation.countDocuments()).toBe(1);
  expect(events.size).toBe(1);
});
it("QA-BUG-RECOVERY reconnect error keeps an existing ambiguous Google event held until verified", async () => {
  const l = await lead();
  mode = "lost";
  expect((await booking(l)).status).toBe(503);
  expect(events.size).toBe(1);
  mode = "invalid_grant";
  const retry = await payload(await booking(l));
  const after = await m.Meeting.findOne().lean();
  expect(retry.body.code).toBe("CALENDAR_NOT_CONNECTED");
  expect(after!.status).toBe("pending");
  expect(retry.body.bookingPending).toBe(true);
  expect(await m.MeetingOperation.countDocuments()).toBe(1);
  expect((await m.MeetingOperation.findOne().orFail()).writeState).toBe(
    "unknown",
  );
  expect(events.size).toBe(1);
  // Restore access and deliberately omit Google's event from free/busy (e.g. unaccepted invitation).
  mode = "";
  await m.OAuthToken.updateMany({}, { $set: { needsReconnect: false } });
  clearSalesBusyCache();
  const reoffered = (await list(hosts[0]._id, true)).slots.some(
    (s) => s.startUtc === slot,
  );
  expect(reoffered).toBe(false);
  const second = await payload(await booking(await lead()));
  expect(second.status).toBe(409);
  expect(second.body.code).toBe("SLOT_TAKEN");
  const recovered = await payload(await booking(l));
  expect(recovered.status).toBe(200);
  expect(events.size).toBe(1);
  expect(await m.MeetingOperation.countDocuments()).toBe(0);
  record("BUG-recovery-reconnect", {
    retry,
    after,
    googleEventStillExists: true,
    heldDuringReconnect: true,
    reoffered,
    secondBooking: second,
    recovered,
    googleEventCount: events.size,
  });
});
it("QA-BUG-DECLINED OBSERVATION reschedule treats explicitly declined event as busy", async () => {
  const l = await lead();
  await booking(l);
  const meeting = (await m.Meeting.findOne())!;
  busyByHost["QA-events"] = [
    {
      id: "QA-declined",
      status: "confirmed",
      iCalUID: "QA-other@test",
      start: { dateTime: slot },
      end: { dateTime: new Date(Date.parse(slot) + 1800000).toISOString() },
      attendees: [
        { email: hosts[0].email, self: true, responseStatus: "declined" },
      ],
    },
  ];
  const busy = await calendar.busyExcluding(
    hosts[0].calendarId,
    `${date}T00:00:00+05:30`,
    `${date}T23:59:59+05:30`,
    meeting.googleEventId!,
  );
  expect(busy).toHaveLength(1);
  record("BUG-declined-reschedule", {
    input: busyByHost["QA-events"][0],
    busy,
  });
});
