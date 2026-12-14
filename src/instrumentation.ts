export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { parseEnv } = await import("./config/env");
    const env = parseEnv(process.env);
    if (
      env.LOCAL_OUTBOX_WORKER === "true" &&
      !process.env.VERCEL &&
      process.env.NEXT_PHASE !== "phase-production-build" &&
      env.MONGODB_URI &&
      env.CRON_SECRET &&
      env.NEXT_PUBLIC_SITE_URL
    ) {
      const runtime = globalThis as typeof globalThis & {
        localOutboxStop?: () => void;
      };
      if (!runtime.localOutboxStop) {
        const { startLocalOutboxWorker } =
          await import("./infrastructure/local-outbox-worker");
        runtime.localOutboxStop = startLocalOutboxWorker(
          env.NEXT_PUBLIC_SITE_URL,
          env.CRON_SECRET,
        );
      }
    }
    if (process.env.SENTRY_DSN) {
      const Sentry = await import("@sentry/nextjs");
      Sentry.init({
        dsn: process.env.SENTRY_DSN,
        tracesSampleRate: 0,
        beforeSend(event) {
          delete event.request;
          delete event.user;
          delete event.breadcrumbs;
          return event;
        },
      });
    }
  }
}
export async function onRequestError() {
  const Sentry = await import("@sentry/nextjs");
  Sentry.captureMessage("Unhandled Next.js request error", { level: "error" });
}
