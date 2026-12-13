import { randomUUID } from "node:crypto";
import mongoose, { type Connection } from "mongoose";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import { beforeAll, beforeEach, afterAll, it, expect, vi } from "vitest";
import {
  ensureMongoIndexes,
  mongoModels,
} from "@/infrastructure/mongodb/models";
const state = vi.hoisted(() => ({
  connection: null as unknown,
  models: null as unknown,
}));
vi.mock("server-only", () => ({}));
vi.mock("@/config/server", () => ({
  env: { MONGODB_URI: "QA-replica", NEXT_PUBLIC_SITE_URL: "http://qa.test" },
}));
vi.mock("@/infrastructure/admin/context", () => ({
  requireAdmin: async () => ({
    admin: { _id: "QA-admin" },
    connection: state.connection,
    models: state.models,
    calendar: {},
  }),
}));
import { GET } from "@/app/api/admin/[...path]/route";
let c: Connection,
  m: ReturnType<typeof mongoModels>,
  replica: MongoMemoryReplSet;
beforeAll(async () => {
  replica = await MongoMemoryReplSet.create({
    replSet: { count: 1, storageEngine: "wiredTiger" },
  });
  c = await mongoose
    .createConnection(replica.getUri("QA_lead_filters"), {
      autoIndex: false,
    })
    .asPromise();
  m = await ensureMongoIndexes(c);
  state.connection = c;
  state.models = m;
}, 90000);
beforeEach(async () => {
  for (const model of Object.values(m)) await model.collection.deleteMany({});
});
afterAll(async () => {
  await c?.dropDatabase();
  await c?.close();
  await replica?.stop();
});
async function list(query: string) {
  const r = await GET(new Request("http://qa.test/api/admin/leads?" + query), {
    params: Promise.resolve({ path: ["leads"] }),
  });
  return { status: r.status, body: await r.json() };
}
async function lead(
  createdAt: string,
  status: "NEW" | "BOOKED" = "NEW",
  companyName = "QA-Company",
) {
  const record = await m.Lead.create({
    dedupeKey: "QA-" + randomUUID(),
    kind: "DEMO_BOOKING",
    fullName: "QA-Buyer",
    companyName,
    email: `qa-${randomUUID()}@example.test`,
    phoneE164: "+919876543210",
    consentAt: new Date(createdAt),
    createdAt: new Date(createdAt),
    consentSource: "QA-test",
    status,
  });
  return record;
}
it("filters creation dates at inclusive IST boundaries with accurate totals", async () => {
  await lead("2026-12-11T18:29:59.999Z");
  const first = await lead("2026-12-11T18:30:00.000Z");
  const last = await lead("2026-12-12T18:29:59.999Z");
  await lead("2026-12-12T18:30:00.000Z");
  const result = await list("from=2026-12-12&to=2026-12-12");
  expect(result.status).toBe(200);
  expect(result.body.total).toBe(2);
  expect(
    result.body.leads.map((entry: { _id: string }) => entry._id).sort(),
  ).toEqual([first._id, last._id].sort());
  expect((await list("from=2026-12-12")).body.total).toBe(3);
  expect((await list("to=2026-12-12")).body.total).toBe(3);
});
it("combines status, search and creation date before counting and pagination", async () => {
  for (let i = 0; i < 31; i++)
    await lead("2026-12-12T05:00:00Z", "BOOKED", "QA-Match");
  await lead("2026-12-13T05:00:00Z", "BOOKED", "QA-Match");
  await lead("2026-12-12T05:00:00Z", "NEW", "QA-Match");
  await lead("2026-12-12T05:00:00Z", "BOOKED", "QA-Other");
  const query = "from=2026-12-12&to=2026-12-12&status=BOOKED&search=QA-Match";
  const first = await list(query),
    second = await list(query + "&page=2");
  expect(first.body.total).toBe(31);
  expect(first.body.leads).toHaveLength(30);
  expect(second.body.total).toBe(31);
  expect(second.body.leads).toHaveLength(1);
});
it("rejects invalid or reversed creation ranges", async () => {
  const result = await list("from=2026-12-13&to=2026-12-12");
  expect(result.status).toBe(422);
  expect(result.body.code).toBe("INVALID_RANGE");
  expect((await list("from=2026-99-12")).status).toBe(422);
});
it("keeps linked meetings while excluding deleted records and private transcript data", async () => {
  const record = await lead("2026-12-12T05:00:00Z");
  for (const deletedAt of [null, new Date()])
    await m.Meeting.create({
      leadId: record._id,
      hostId: "QA-host",
      requestKey: randomUUID(),
      startUtc: new Date(
        deletedAt ? "2026-12-15T05:00:00Z" : "2026-12-14T05:00:00Z",
      ),
      endUtc: new Date(
        deletedAt ? "2026-12-15T05:30:00Z" : "2026-12-14T05:30:00Z",
      ),
      status: "confirmed",
      deletedAt,
      transcript: "QA-private-transcript-sentinel",
    });
  const result = await list("from=2026-12-12&to=2026-12-12");
  expect(result.body.leads[0].meetings).toHaveLength(1);
  expect(JSON.stringify(result.body)).not.toContain(
    "QA-private-transcript-sentinel",
  );
});
