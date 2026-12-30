// Full website E2E uses a disposable replica set and never production providers.
import { spawn } from "node:child_process";
import { MongoMemoryReplSet } from "mongodb-memory-server";
const replica = await MongoMemoryReplSet.create({
  replSet: { count: 1, storageEngine: "wiredTiger" },
});
const server = spawn(
  process.execPath,
  ["node_modules/next/dist/bin/next", "start", "--port", "3100"],
  {
    windowsHide: true,
    stdio: "inherit",
    env: {
      ...process.env,
      LOCAL_OUTBOX_WORKER: "false",
      APP_ENV: "preview",
      MONGODB_URI: replica.getUri("QA_full_website_e2e"),
      DATABASE_URL: "",
      DIRECT_URL: "",
      NEXT_PUBLIC_SITE_URL: "http://localhost:3100",
      ADMIN_JWT_SECRET: "QA-e2e-admin-secret-at-least-thirty-two-characters",
      CRON_SECRET: "QA-e2e-cron-secret-at-least-thirty-two-characters",
      GOOGLE_CLIENT_ID: "",
      GOOGLE_CLIENT_SECRET: "",
      GOOGLE_CALENDAR_TOKEN_KEY: "",
      GOOGLE_REDIRECT_URI: "http://localhost:3100/auth/google/callback",
      SALES_EMAIL: "qa-sales@example.test",
      CRM_ADAPTER: "mock",
      // Never copy test leads into the real marketing Google Sheet.
      LEADS_SHEET_WEBHOOK_URL: "",
      LEADS_SHEET_SECRET: "",
      CRM_BASE_URL: "",
      CRM_API_KEY: "",
      RESEND_API_KEY: "",
      EMAIL_FROM: "",
      FATHOM_API_KEY: "",
      FATHOM_WEBHOOK_SECRET: "",
      LLM_API_KEY: "",
      LLM_MODEL: "",
      SENTRY_DSN: "",
      NEXT_PUBLIC_SENTRY_DSN: "",
      SENTRY_AUTH_TOKEN: "",
      META_CAPI_ACCESS_TOKEN: "",
      META_CAPI_TOKEN: "",
      META_PIXEL_ID: "",
      UPSTASH_REDIS_REST_URL: "",
      UPSTASH_REDIS_REST_TOKEN: "",
      CALCOM_WEBHOOK_SECRET: "",
      NEXT_TELEMETRY_DISABLED: "1",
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
for (const signal of ["SIGINT", "SIGTERM"])
  process.on(signal, () => {
    void stop().then(() => process.exit(0));
  });
server.on("exit", (code) => {
  void stop().then(() => process.exit(code || 0));
});
