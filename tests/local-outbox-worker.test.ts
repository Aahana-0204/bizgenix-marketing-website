import { afterEach, describe, expect, it, vi } from "vitest";
import { startLocalOutboxWorker } from "@/infrastructure/local-outbox-worker";
afterEach(() => vi.useRealTimers());
describe("local automatic outbox worker", () => {
  it("runs automatically, authorizes the cron, repeats and stops", async () => {
    vi.useFakeTimers();
    const http = vi.fn<typeof fetch>(async () => new Response("{}"));
    const stop = startLocalOutboxWorker(
      "http://localhost:7005",
      "QA-secret",
      http,
    );
    await vi.advanceTimersByTimeAsync(5000);
    expect(http).toHaveBeenCalledTimes(1);
    expect(String(http.mock.calls[0][0])).toBe(
      "http://localhost:7005/api/cron/outbox",
    );
    expect(http.mock.calls[0][1]).toMatchObject({
      method: "POST",
      headers: { authorization: "Bearer QA-secret" },
      redirect: "error",
    });
    await vi.advanceTimersByTimeAsync(55000);
    expect(http).toHaveBeenCalledTimes(2);
    stop();
    await vi.advanceTimersByTimeAsync(120000);
    expect(http).toHaveBeenCalledTimes(2);
  });
  it("never overlaps slow runs or sends the secret to an external site", async () => {
    vi.useFakeTimers();
    const http = vi.fn<typeof fetch>(() => new Promise(() => {}));
    const stop = startLocalOutboxWorker(
      "http://127.0.0.1:7005",
      "QA-secret",
      http,
    );
    await vi.advanceTimersByTimeAsync(180000);
    expect(http).toHaveBeenCalledTimes(1);
    stop();
    expect(() =>
      startLocalOutboxWorker("https://example.test", "QA-secret", http),
    ).toThrow("loopback");
  });
});
