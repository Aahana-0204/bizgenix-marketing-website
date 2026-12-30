// Disposable QA server; never uses the application's Mongo URI or providers.
import { spawn } from "node:child_process";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import mongoose from "mongoose";
import { hash } from "bcryptjs";
import { ensureMongoIndexes } from "../src/infrastructure/mongodb/models.ts";
const replica = await MongoMemoryReplSet.create({
  replSet: { count: 1, storageEngine: "wiredTiger" },
});
const uri = replica.getUri("QA_browser_audit");
const connection = await mongoose
  .createConnection(uri, { autoIndex: false })
  .asPromise();
const m = await ensureMongoIndexes(connection);
await m.AdminUser.create({
  email: "qa-admin@example.test",
  passwordHash: await hash("QA-browser-password", 4),
});
await m.Host.create(
  ["Khushi", "Pranesh"].map((name) => ({
    name: `QA-${name}`,
    email: `qa-${name.toLowerCase()}@example.test`,
    calendarId: `qa-${name.toLowerCase()}@example.test`,
  })),
);
await connection.close();
const server = spawn(
  process.execPath,
  ["node_modules/next/dist/bin/next", "start", "--port", "3112"],
  {
    stdio: "inherit",
    windowsHide: true,
    env: {
      ...process.env,
      LOCAL_OUTBOX_WORKER: "false",
      APP_ENV: "preview",
      MONGODB_URI: uri,
      ADMIN_JWT_SECRET: "QA-browser-admin-secret-at-least-32-characters",
      CRON_SECRET: "QA-cron-secret-at-least-thirty-two-characters",
      NEXT_PUBLIC_SITE_URL: "http://localhost:3112",
      SALES_EMAIL: "qa-sales@example.test",
      GOOGLE_CLIENT_ID: "",
      GOOGLE_CLIENT_SECRET: "",
      GOOGLE_CALENDAR_TOKEN_KEY: "",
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
      FATHOM_WEBHOOK_SECRET: "",
      LLM_API_KEY: "",
      LLM_MODEL: "",
    },
  },
);
let stopping = false;
async function stop() {
  if (stopping) return;
  stopping = true;
  server.kill();
  await replica.stop();
  console.log("QA-cleanup: disposable browser Mongo removed");
}
for (const signal of ["SIGINT", "SIGTERM"])
  process.on(signal, () => {
    void stop().then(() => process.exit(0));
  });
server.on("exit", (code) => {
  void stop().then(() => process.exit(code || 0));
});
