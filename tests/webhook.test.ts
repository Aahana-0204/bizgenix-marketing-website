import { beforeEach, describe, expect, it, vi } from "vitest";
import { createHmac } from "node:crypto";
import { bookingStatus } from "@/domain/booking";
import { webhookSchema } from "@/shared/schemas";
import { createCalReference } from "@/lib/cal-booking-reference";
const { apply, env } = vi.hoisted(() => ({
  apply: vi.fn(),
  env: {
    CALCOM_WEBHOOK_SECRET: "test-webhook-secret",
    SCHEDULING_PROVIDER: "google",
    CALCOM_PRESENTERS: [
      {
        id: "host",
        name: "Test Host",
        email: "host@example.test",
        organizerUsername: undefined,
        eventTypeId: 17,
        calLink: "host/demo",
      },
      {
        id: "shivam",
        name: "Shivam",
        email: undefined,
        organizerUsername: "shivam-chakwa-wyamec",
        eventTypeId: 8074109,
        calLink: "shivam-chakwa-wyamec/getcrm-demo",
      },
    ],
  },
}));
vi.mock("@/config/server", () => ({
  env,
}));
vi.mock("@/composition/container", () => ({
  container: () => ({
    bookings: { apply },
    outbox: { execute: vi.fn() },
    secret: "test-reference-secret",
  }),
}));
vi.mock("@/infrastructure/logger", () => ({ reportFailure: vi.fn() }));
vi.mock("next/server", () => ({ after: vi.fn() }));
import { POST } from "@/app/api/webhooks/calcom/route";
const base = {
  triggerEvent: "BOOKING_CREATED",
  createdAt: "2026-10-23T10:00:00.000Z",
  payload: {
    uid: "booking-test",
    startTime: "2026-10-24T10:00:00.000Z",
    endTime: "2026-10-24T10:20:00.000Z",
    attendees: [{ email: "test@example.test" }],
  },
};
beforeEach(() => {
  vi.clearAllMocks();
  env.SCHEDULING_PROVIDER = "google";
});
describe("booking lifecycle", () => {
  it("does not treat a requested booking as confirmed", () =>
    expect(
      bookingStatus(
        webhookSchema.parse({ ...base, triggerEvent: "BOOKING_REQUESTED" }),
      ),
    ).toBe("PENDING"));
  it("accepts explicit confirmation even if the event type requires approval", () =>
    expect(
      bookingStatus(
        webhookSchema.parse({
          ...base,
          triggerEvent: "BOOKING_CONFIRMED",
          payload: { ...base.payload, requiresConfirmation: true },
        }),
      ),
    ).toBe("CONFIRMED"));
  it.each([
    ["BOOKING_CANCELLED", "CANCELLED"],
    ["BOOKING_RESCHEDULED", "RESCHEDULED"],
    ["BOOKING_CREATED", "CONFIRMED"],
  ])("maps %s", (trigger, status) =>
    expect(
      bookingStatus(webhookSchema.parse({ ...base, triggerEvent: trigger })),
    ).toBe(status),
  );
});
describe("webhook transport", () => {
  it("rejects a forged request before touching persistence", async () => {
    const response = await POST(
      new Request("https://example.test/api/webhooks/calcom", {
        method: "POST",
        body: JSON.stringify(base),
        headers: { "x-cal-signature-256": "invalid" },
      }),
    );
    expect(response.status).toBe(401);
    expect(apply).not.toHaveBeenCalled();
  });
  it("accepts a signed valid event", async () => {
    const body = JSON.stringify(base),
      signature = createHmac("sha256", "test-webhook-secret")
        .update(body)
        .digest("hex");
    const response = await POST(
      new Request("https://example.test/api/webhooks/calcom", {
        method: "POST",
        body,
        headers: { "x-cal-signature-256": signature },
      }),
    );
    expect(response.status).toBe(200);
    expect(apply).toHaveBeenCalledOnce();
  });
  it("accepts only configured organizer and event pairs for the website booking reference", async () => {
    env.SCHEDULING_PROVIDER = "calcom";
    const reference = createCalReference(
      "website-lead",
      17,
      new Date(base.createdAt),
      "test-reference-secret",
    );
    const send = (eventTypeId: number, email: string) => {
      const body = JSON.stringify({
        ...base,
        payload: {
          ...base.payload,
          eventTypeId,
          organizer: { email },
          metadata: { bookingReference: reference },
          status: "ACCEPTED",
        },
      });
      return POST(
        new Request("https://example.test/api/webhooks/calcom", {
          method: "POST",
          body,
          headers: {
            "x-cal-signature-256": createHmac(
              "sha256",
              env.CALCOM_WEBHOOK_SECRET,
            )
              .update(body)
              .digest("hex"),
          },
        }),
      );
    };
    expect((await send(18, "host@example.test")).status).toBe(200);
    expect((await send(17, "other@example.test")).status).toBe(200);
    expect(apply).not.toHaveBeenCalled();
    expect((await send(17, "host@example.test")).status).toBe(200);
    expect(apply).toHaveBeenCalledWith(expect.anything(), {
      presenter: "host@example.test",
      reference: expect.objectContaining({
        leadId: "website-lead",
        eventTypeId: 17,
      }),
    });
  });
  it("uses the organizer email from the signed Shivam event when the configured username matches", async () => {
    env.SCHEDULING_PROVIDER = "calcom";
    const reference = createCalReference(
      "shivam-fixture-lead",
      8074109,
      new Date(base.createdAt),
      "test-reference-secret",
    );
    const send = async (username: string) => {
      const body = JSON.stringify({
        ...base,
        payload: {
          ...base.payload,
          status: "ACCEPTED",
          eventTypeId: 8074109,
          organizer: { username, email: "confirmed-organizer@example.test" },
          metadata: { bookingReference: reference },
        },
      });
      return POST(
        new Request("https://example.test/api/webhooks/calcom", {
          method: "POST",
          body,
          headers: {
            "x-cal-signature-256": createHmac(
              "sha256",
              env.CALCOM_WEBHOOK_SECRET,
            )
              .update(body)
              .digest("hex"),
          },
        }),
      );
    };
    expect((await send("another-organizer")).status).toBe(200);
    expect(apply).not.toHaveBeenCalled();
    expect((await send("shivam-chakwa-wyamec")).status).toBe(200);
    expect(apply).toHaveBeenCalledWith(expect.anything(), {
      presenter: "confirmed-organizer@example.test",
      reference: expect.objectContaining({ leadId: "shivam-fixture-lead" }),
    });
  });
});
