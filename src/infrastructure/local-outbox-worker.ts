// For a long-running local Next server only. Hosted/serverless uses external cron.
export function startLocalOutboxWorker(
  baseUrl: string,
  secret: string,
  http: typeof fetch = fetch,
) {
  const url = new URL("/api/cron/outbox", baseUrl);
  if (!["localhost", "127.0.0.1", "[::1]"].includes(url.hostname))
    throw new Error("Local outbox worker requires a loopback site URL.");
  let running = false,
    stopped = false;
  const tick = async () => {
    if (running || stopped) return;
    running = true;
    try {
      const response = await http(url, {
        method: "POST",
        headers: { authorization: `Bearer ${secret}` },
        redirect: "error",
        signal: AbortSignal.timeout(55000),
      });
      if (!response.ok)
        console.error("LOCAL_OUTBOX_HTTP_ERROR", response.status);
    } catch {
      console.error("LOCAL_OUTBOX_UNAVAILABLE");
    } finally {
      running = false;
    }
  };
  const first = setTimeout(() => void tick(), 5000);
  const interval = setInterval(() => void tick(), 60000);
  first.unref();
  interval.unref();
  return () => {
    stopped = true;
    clearTimeout(first);
    clearInterval(interval);
  };
}
