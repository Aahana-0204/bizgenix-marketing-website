import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
let consent: string | null;
const append = vi.fn();
beforeEach(() => {
  vi.resetModules();
  append.mockClear();
  consent = null;
  vi.stubGlobal("window", { dataLayer: [], dispatchEvent: vi.fn() });
  vi.stubGlobal("document", {
    cookie: "",
    createElement: () => ({}),
    head: { append },
  });
  vi.stubGlobal("localStorage", {
    getItem: () => consent,
    setItem: (_key: string, value: string) => (consent = value),
  });
  vi.stubGlobal("sessionStorage", { getItem: () => null, setItem: vi.fn() });
});
afterEach(() => vi.unstubAllGlobals());
describe("Meta pixel", () => {
  it("sends standard events once, with the server's event ID", async () => {
    const { track } = await import("@/lib/tracking");
    const { loadMetaPixel } = await import("@/lib/meta-pixel");
    consent = "accepted";
    loadMetaPixel("1234567890");
    loadMetaPixel("1234567890");
    expect(append).toHaveBeenCalledOnce();
    track("demo_booking_confirmed", { event_id: "google:1" }, "booking:1");
    track("demo_booking_confirmed", { event_id: "google:1" }, "booking:1");
    track("get_started_click");
    const events = window.fbq!.queue.filter(([kind]) => kind === "track");
    expect(events).toEqual([
      ["track", "PageView"],
      ["track", "Schedule", {}, { eventID: "google:1" }],
    ]);
  });
  it("reports a WhatsApp click as a Contact event", async () => {
    const { track } = await import("@/lib/tracking");
    const { loadMetaPixel } = await import("@/lib/meta-pixel");
    consent = "accepted";
    loadMetaPixel("1234567890");
    track("whatsapp_click", { surface: "hero" });
    expect(window.fbq!.queue.at(-1)).toEqual([
      "track",
      "Contact",
      {},
      undefined,
    ]);
  });
  it("sends nothing without consent and revokes on rejection", async () => {
    const { track, changeConsent } = await import("@/lib/tracking");
    const { loadMetaPixel } = await import("@/lib/meta-pixel");
    track("generate_lead", { event_id: "lead:1" });
    expect(window.fbq).toBeUndefined();
    consent = "accepted";
    loadMetaPixel("1234567890");
    vi.stubGlobal("location", { protocol: "https:" });
    vi.stubGlobal("Event", class {});
    changeConsent("rejected");
    track("generate_lead", { event_id: "lead:2" });
    expect(window.fbq!.queue.at(-1)).toEqual(["consent", "revoke"]);
  });
});
