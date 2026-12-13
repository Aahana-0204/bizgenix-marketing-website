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
    .createConnection(replica.getUri("QA_verdict_filters"), {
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
  const r = await GET(
    new Request("http://qa.test/api/admin/meetings?" + query),
    { params: Promise.resolve({ path: ["meetings"] }) },
  );
  return { status: r.status, body: await r.json() };
}
async function fixture(
  verdict?: "interested" | "not_interested" | "unclear",
  index = 0,
) {
  const hostId = "QA-host",
    lead = await m.Lead.create({
      dedupeKey: "QA-" + randomUUID(),
      kind: "DEMO_BOOKING",
      fullName: "QA-Buyer",
      companyName: "QA-Company",
      email: `qa-${randomUUID()}@example.test`,
      phoneE164: "+919876543210",
      consentAt: new Date(),
      consentSource: "QA-test",
    });
  const startUtc = new Date(
    Date.parse("2026-12-14T05:00:00Z") + index * 3600000,
  );
  const meeting = await m.Meeting.create({
    leadId: lead._id,
    hostId,
    requestKey: "QA-" + randomUUID(),
    startUtc,
    endUtc: new Date(startUtc.getTime() + 1800000),
    status: verdict ? "analyzed" : "confirmed",
  });
  if (verdict) {
    const a = await m.Analysis.create({
      runId: "QA-" + randomUUID(),
      meetingId: meeting._id,
      promptVersion: 1,
      revision: 1,
      verdict,
      score: 50,
      reasons: ["QA evidence"],
      summary: "QA summary",
      nextStep: "QA next",
      rawResponse: "{}",
    });
    await m.Meeting.updateOne(
      { _id: meeting._id },
      { $set: { currentAnalysisId: a._id } },
    );
  }
  return meeting;
}
it("filters each current verdict, unanalysed and combined host/date/search with accurate totals", async () => {
  const a = await fixture("interested", 0);
  await fixture("not_interested", 1);
  await fixture("unclear", 2);
  await fixture(undefined, 3);
  for (const verdict of [
    "interested",
    "not_interested",
    "unclear",
    "unanalyzed",
  ]) {
    const r = await list(`verdict=${verdict}`);
    expect(r.status).toBe(200);
    expect(r.body.total).toBe(1);
    expect(r.body.meetings).toHaveLength(1);
    if (verdict !== "unanalyzed")
      expect(r.body.meetings[0].analysis.verdict).toBe(verdict);
  }
  const combo = await list(
    "verdict=interested&host=QA-host&status=analyzed&from=2026-12-14&to=2026-12-14&search=QA-Company",
  );
  expect(combo.body.meetings[0]._id).toBe(a._id);
  expect(combo.body.total).toBe(1);
  expect((await list("verdict=maybe")).status).toBe(422);
});
it("uses the latest analysis only and applies filtering before count and pagination", async () => {
  const first = await fixture("not_interested", 0);
  await m.Analysis.create({
    runId: "QA-old",
    meetingId: first._id,
    promptVersion: 1,
    revision: 0,
    verdict: "interested",
    score: 95,
    reasons: ["QA outdated"],
    summary: "QA old",
    nextStep: "QA old",
    rawResponse: "{}",
  });
  for (let i = 1; i <= 31; i++) await fixture("interested", i);
  const page1 = await list("verdict=interested&page=1"),
    page2 = await list("verdict=interested&page=2");
  expect(page1.body.total).toBe(31);
  expect(page1.body.meetings).toHaveLength(30);
  expect(page2.body.meetings).toHaveLength(1);
  expect(
    page1.body.meetings.every((x: { _id: string }) => x._id !== first._id),
  ).toBe(true);
});
