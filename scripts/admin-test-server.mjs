import { spawn } from "node:child_process";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import mongoose from "mongoose";
import { hash } from "bcryptjs";
import { ensureMongoIndexes } from "../src/infrastructure/mongodb/models.ts";
import { seedHosts } from "./seed-mongodb.mjs";

const replica = await MongoMemoryReplSet.create({
  replSet: { count: 1, storageEngine: "wiredTiger" },
});
const uri = replica.getUri("admin_browser_tests");
const connection = await mongoose
  .createConnection(uri, { autoIndex: false })
  .asPromise();
const models = await ensureMongoIndexes(connection);
await seedHosts(connection, {});
await models.AdminUser.create({
  email: "admin@example.test",
  passwordHash: await hash("browser-test-password", 4),
});
const lead = await models.Lead.create({
  dedupeKey: "browser-fixture",
  kind: "DEMO_BOOKING",
  fullName: "Browser Test Lead",
  companyName: "Example Company",
  email: "guest@example.test",
  phoneE164: "+919876543210",
  consentAt: new Date(),
  consentSource: "browser-test",
});
const host = await models.Host.findOne({ name: "Khushi" });
await models.Meeting.create({
  _id: "browser-meeting",
  leadId: lead._id,
  hostId: host._id,
  requestKey: "browser-meeting",
  startUtc: new Date(Date.now() + 86400000),
  endUtc: new Date(Date.now() + 88200000),
  status: "confirmed",
  googleEventId: "test-event",
  meetLink: "https://meet.google.com/test",
  notes: "Browser fixture notes",
});
const analyzedLead = await models.Lead.create({
  dedupeKey: "analysis-browser-fixture",
  kind: "DEMO_BOOKING",
  fullName: "Analyzed Test Lead",
  companyName: "Analyzed Example Company",
  email: "analyzed@example.test",
  phoneE164: "+919876543211",
  consentAt: new Date(),
  consentSource: "browser-test",
  status: "BOOKED",
});
await models.Prompt.create({
  text: "Judge budget, urgency, decision maker and product fit. Return an evidence-based verdict.",
  version: 1,
  isActive: true,
  updatedBy: "system",
});
await models.Setting.create({
  _id: "post-meeting-prompt-counter",
  key: "postMeetingPromptCounter",
  value: 1,
});
const pastStart = new Date(Date.now() - 86400000),
  pastEnd = new Date(Date.now() - 84600000);
const analyzed = await models.Meeting.create({
  _id: "analyzed-meeting",
  leadId: analyzedLead._id,
  hostId: host._id,
  requestKey: "analyzed-browser-fixture",
  startUtc: pastStart,
  endUtc: pastEnd,
  status: "analyzed",
  googleEventId: "analyzed-event",
  meetLink: "https://meet.google.com/xyz-test-abc",
  fathomMeetingId: "700001",
  completedAt: pastEnd,
  transcript: "[00:01:00] Buyer: We have budget and need a CRM this month.",
  transcriptHash: "browser-test-hash",
  transcribedAt: pastEnd,
  analysisRevision: 1,
  currentAnalysisRevision: 1,
});
const analysis = await models.Analysis.create({
  meetingId: analyzed._id,
  runId: "browser-analysis-run",
  promptVersion: 1,
  revision: 1,
  verdict: "interested",
  score: 85,
  reasons: ["Confirmed budget and urgent CRM need."],
  summary: "Buyer is evaluating CRM now.",
  nextStep: "Send a proposal.",
  rawResponse: "test-only",
  provider: "test",
  model: "test",
});
await models.AnalysisRun.create({
  _id: "browser-analysis-run",
  meetingId: analyzed._id,
  requestKey: "browser-analysis",
  promptVersion: 1,
  promptText: "Test prompt",
  transcript: analyzed.transcript,
  transcriptHash: analyzed.transcriptHash,
  revision: 1,
  requestedBy: "system",
  status: "succeeded",
});
await models.Meeting.updateOne(
  { _id: analyzed._id },
  { $set: { currentAnalysisId: analysis._id } },
);
await models.FathomRecording.create({
  _id: "700002",
  title: "Unmatched Browser Recording",
  meetingUrl: null,
  fathomUrl: "https://fathom.video/calls/test-unmatched",
  scheduledStartUtc: pastStart,
  scheduledEndUtc: pastEnd,
  recordingEndUtc: pastEnd,
  payload: {},
  state: "unmatched",
  reason: "NO_GOOGLE_MEET_LINK",
});
await connection.close();
const server = spawn(
  process.execPath,
  ["node_modules/next/dist/bin/next", "start", "--port", "3110"],
  {
    stdio: "inherit",
    windowsHide: true,
    env: {
      ...process.env,
      LOCAL_OUTBOX_WORKER: "false",
      APP_ENV: "preview",
      MONGODB_URI: uri,
      ADMIN_JWT_SECRET: "browser-only-admin-secret-at-least-32-characters",
      CRON_SECRET: "browser-only-cron-secret-at-least-32-characters",
      NEXT_PUBLIC_SITE_URL: "http://localhost:3110",
      SALES_EMAIL: "sales@example.test",
      GOOGLE_CLIENT_ID: "",
      GOOGLE_CLIENT_SECRET: "",
      GOOGLE_CALENDAR_TOKEN_KEY: "",
      GOOGLE_REDIRECT_URI: "http://localhost:3110/auth/google/callback",
      CRM_ADAPTER: "mock",
      // Never copy test leads into the real marketing Google Sheet.
      LEADS_SHEET_WEBHOOK_URL: "",
      LEADS_SHEET_SECRET: "",
      RESEND_API_KEY: "",
      EMAIL_FROM: "",
      UPSTASH_REDIS_REST_URL: "",
      UPSTASH_REDIS_REST_TOKEN: "",
      SCHEDULING_PROVIDER: "google",
      FATHOM_API_KEY: "",
      FATHOM_WEBHOOK_SECRET: `whsec_${Buffer.from("browser-fathom-signing-secret-only").toString("base64")}`,
      LLM_API_KEY: "",
      LLM_MODEL: "",
      LLM_PROVIDER: "openai",
    },
  },
);
let stopping = false;
async function stop() {
  if (stopping) return;
  stopping = true;
  server.kill();
  await replica.stop();
}
process.on("SIGTERM", () => {
  void stop().then(() => process.exit(0));
});
process.on("SIGINT", () => {
  void stop().then(() => process.exit(0));
});
server.on("exit", (code) => {
  void stop().then(() => process.exit(code || 0));
});
