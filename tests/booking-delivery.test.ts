import type { PrismaClient } from "@prisma/client";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { CrmGateway, Job } from "@/domain/models";
import { ExternalDelivery } from "@/infrastructure/delivery";

const { sendEmail } = vi.hoisted(() => ({ sendEmail: vi.fn() }));
vi.mock("resend", () => ({
  Resend: class {
    emails = { send: sendEmail };
  },
}));
vi.mock("@/config/server", () => ({
  env: {
    GOOGLE_CALENDAR_HOST_EMAILS: "khushi@example.test,pranesh@example.test",
    ROUTE_QUALIFIER_EMAIL: "qualifier@example.test",
    RESEND_API_KEY: "test-key",
    EMAIL_FROM: "demos@example.test",
  },
}));

const guest = {
  id: "lead-id",
  fullName: "Demo Guest",
  email: "guest@example.test",
  interestedIn: "WhatsApp Workflows",
};
const meetingUrl = "https://meet.google.com/abc-defg-hij";
const booking = {
  provider: "google",
  presenter: "pranesh@example.test",
  status: "CONFIRMED",
  meetingUrl,
  startAt: new Date("2099-12-10T05:00:00Z"),
  endAt: new Date("2099-12-10T05:30:00Z"),
  eventAt: new Date("2099-12-09T05:00:00Z"),
  timezone: "Asia/Kolkata",
};

function deliveryFor(
  row: Omit<typeof booking, "meetingUrl"> & {
    meetingUrl: string | null;
  },
) {
  return new ExternalDelivery(
    {
      lead: { findUniqueOrThrow: async () => guest },
      booking: { findUniqueOrThrow: async () => row },
    } as unknown as PrismaClient,
    {} as CrmGateway,
  );
}

function job(type: string): Job {
  return {
    id: "notify-id",
    type,
    idempotencyKey: `${type}:booking-id`,
    payload: {
      leadId: guest.id,
      bookingUid: "booking-id",
      bookingEventAt: booking.eventAt.toISOString(),
    },
    attempts: 1,
    leaseToken: "lease",
  };
}

describe("direct booking notifications", () => {
  beforeEach(() => {
    sendEmail.mockReset().mockResolvedValue({ error: null });
  });

  it("sends the client the Meet link and IST time with a stable retry key", async () => {
    const delivery = deliveryFor(booking);
    const notification = job("NOTIFY_GUEST");
    await delivery.send(notification);
    await delivery.send(notification);
    const [message, options] = sendEmail.mock.calls[0];
    expect(message.to).toBe(guest.email);
    expect(message.text).toContain(meetingUrl);
    expect(message.text).toMatch(/10:30\s*am \(India Standard Time\)/i);
    expect(message.text).toContain("Host: Pranesh");
    expect(sendEmail.mock.calls[1][1]).toEqual(options);
  });

  it("confirms a manual booking and lets the client know the invitation will follow", async () => {
    await deliveryFor({
      ...booking,
      provider: "manual",
      meetingUrl: null,
    }).send(job("NOTIFY_GUEST"));
    expect(sendEmail.mock.calls[0][0].text).toContain(
      "Your host will send the calendar invitation and meeting link separately.",
    );
  });

  it("skips an obsolete client confirmation after a reschedule", async () => {
    await deliveryFor({
      ...booking,
      status: "RESCHEDULED",
      eventAt: new Date("2099-12-09T06:00:00Z"),
    }).send(job("NOTIFY_GUEST"));
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it.each(["pranesh@example.test", "khushi@example.test"])(
    "notifies the selected host %s even if the qualifier delivery fails",
    async (presenter) => {
      sendEmail.mockResolvedValueOnce({ error: { name: "validation_error" } });
      await expect(
        deliveryFor({ ...booking, presenter }).send(job("NOTIFY_TEAM")),
      ).rejects.toThrow("EMAIL_DELIVERY_FAILED");
      expect(sendEmail.mock.calls.map(([message]) => message.to)).toEqual([
        "qualifier@example.test",
        presenter,
      ]);
    },
  );
});
