import { afterEach, describe, expect, it, vi } from "vitest";
import { withLeadsSheet } from "@/infrastructure/crm/sheet-mirror";
import type { Booking, CrmGateway, Lead } from "@/domain/models";
import { parseEnv } from "../src/config/env";
const lead = {
  id: "lead-1",
  createdAt: new Date("2026-12-24T10:00:00Z"),
  fullName: "Test Person",
  companyName: "Test Company",
  phoneE164: "+919876543210",
  email: "test@example.test",
  kind: "DEMO_BOOKING",
  attribution: { utm_source: "meta", utm_content: "video_a" },
} as unknown as Lead;
const booking = {
  status: "CONFIRMED",
  startAt: new Date("2026-12-25T10:00:00Z"),
} as Booking;
const config = {
  LEADS_SHEET_WEBHOOK_URL: "https://script.google.test/exec",
  LEADS_SHEET_SECRET: "s".repeat(32),
};
const crm = () => ({
  upsertLead: vi.fn<CrmGateway["upsertLead"]>().mockResolvedValue({ id: "c1" }),
  attachBooking: vi.fn<CrmGateway["attachBooking"]>().mockResolvedValue(),
});
const respond = (body: unknown, status = 200) => {
  const mock = vi.fn<(url: string, init: RequestInit) => Promise<Response>>(
    async () => Response.json(body, { status }),
  );
  vi.stubGlobal("fetch", mock);
  return mock;
};
afterEach(() => vi.unstubAllGlobals());
describe("leads sheet mirror", () => {
  it("leaves the CRM gateway alone when it is not configured", () => {
    const inner = crm();
    expect(withLeadsSheet(inner, {})).toBe(inner);
  });
  it("sends the lead, campaign and booking and keeps the CRM identity", async () => {
    const fetch = respond({ ok: true });
    const gateway = withLeadsSheet(crm(), config);
    expect(await gateway.upsertLead(lead, "k")).toEqual({ id: "c1" });
    await gateway.attachBooking(lead, booking, "k");
    const body = JSON.parse(String(fetch.mock.calls[1][1].body));
    expect(body).toMatchObject({
      secret: config.LEADS_SHEET_SECRET,
      lead: { lead_id: "lead-1", utm_source: "meta", utm_campaign: "" },
      booking: { status: "CONFIRMED", start_at: "2026-12-25T10:00:00.000Z" },
    });
  });
  it("still writes the sheet when the CRM is down, and retries the job", async () => {
    const fetch = respond({ ok: true });
    const inner = crm();
    inner.upsertLead.mockRejectedValue(new Error("CRM_HTTP_503"));
    await expect(
      withLeadsSheet(inner, config).upsertLead(lead, "k"),
    ).rejects.toThrow("CRM_HTTP_503");
    expect(fetch).toHaveBeenCalledOnce();
  });
  it("treats a refused script response as a failure", async () => {
    respond({ ok: false });
    await expect(
      withLeadsSheet(crm(), config).upsertLead(lead, "k"),
    ).rejects.toThrow("LEADS_SHEET_REJECTED");
  });
  it("requires the URL and secret together and a numeric pixel ID", () => {
    expect(() =>
      parseEnv({ LEADS_SHEET_WEBHOOK_URL: config.LEADS_SHEET_WEBHOOK_URL }),
    ).toThrow("LEADS_SHEET_SECRET");
    expect(() => parseEnv({ META_PIXEL_ID: "abc');" })).toThrow(
      "META_PIXEL_ID",
    );
  });
});
