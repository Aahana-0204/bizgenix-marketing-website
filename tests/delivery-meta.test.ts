import { afterEach, describe, expect, it, vi } from "vitest";
import { ExternalDelivery } from "@/infrastructure/delivery";
import type { Booking, CrmGateway, Job, Lead } from "@/domain/models";

vi.mock("server-only", () => ({}));
afterEach(() => vi.unstubAllGlobals());

describe("Meta server event", () => {
  it("is skipped, not retried, while the Meta values are empty", async () => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    const delivery = new ExternalDelivery(
      {
        getLead: async () =>
          ({ id: "lead-1", marketingConsent: true, attribution: {} }) as Lead,
        getBooking: async () =>
          ({ calBookingUid: "booking-1", eventAt: new Date() }) as Booking,
        setCrmId: async () => {},
      },
      {} as CrmGateway,
    );
    await expect(
      delivery.send({
        type: "META_CAPI",
        payload: { leadId: "lead-1", bookingUid: "booking-1" },
      } as Job),
    ).resolves.toBeUndefined();
    expect(fetch).not.toHaveBeenCalled();
  });
});
