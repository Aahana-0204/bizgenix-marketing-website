import { describe, expect, it, vi } from "vitest";
import {
  candidateSlots,
  nextCandidateDate,
  indiaDate,
  isFree,
  workingHoursSlots,
  type SchedulingRules,
} from "@/domain/scheduling";
import {
  encryptRefreshToken,
  decryptRefreshToken,
  oauthState,
  verifyOAuthState,
} from "@/infrastructure/google/security";
import {
  GoogleCalendar,
  GoogleRefreshError,
  googleMeetingUrl,
} from "@/infrastructure/google/calendar";
import { GoogleScheduling } from "@/application/GoogleScheduling";
import type { PrismaClient } from "@prisma/client";

const rules: SchedulingRules = {
  durationMinutes: 30,
  bufferMinutes: 10,
  noticeMinutes: 120,
  horizonDays: 30,
  startHour: 10.5,
  endHour: 18,
  weekdays: [1, 2, 3, 4, 5],
};
describe("automatic slots for a connected host", () => {
  it("offers slots only from a verified host when the other connection fails", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-10-25T00:00:00Z"));
    try {
      const hosts = ["pranesh@bizgenix.ai", "khushi@bizgenix.ai"];
      const db = {
        googleCalendarConnection: {
          findMany: vi.fn().mockResolvedValue(
            hosts.map((email) => ({
              email,
              encryptedRefreshToken: email,
            })),
          ),
        },
        calendarReservation: { findMany: vi.fn().mockResolvedValue([]) },
      } as unknown as PrismaClient;
      const accessToken = vi
        .fn()
        .mockRejectedValueOnce(new Error("revoked"))
        .mockResolvedValue("test-access");
      const busy = vi.fn().mockResolvedValue([]);
      const google = { accessToken, busy } as unknown as GoogleCalendar;
      const scheduler = new GoogleScheduling(db, google, rules, hosts);
      const { slots, unavailableHosts } =
        await scheduler.availability("2026-10-26");
      expect(slots).toHaveLength(13);
      expect(new Set(slots.map(({ presenter }) => presenter))).toEqual(
        new Set([hosts[1]]),
      );
      expect(unavailableHosts).toEqual([hosts[0]]);
      expect(busy).toHaveBeenCalledTimes(1);
      busy.mockRejectedValue(new Error("provider unavailable"));
      await expect(scheduler.availability("2026-10-26")).rejects.toMatchObject({
        status: 503,
      });
      accessToken.mockRejectedValueOnce(
        new GoogleRefreshError("GOOGLE_REFRESH_RECONNECT"),
      );
      const disconnected = await scheduler.availability("2026-10-26");
      expect(disconnected.manualHosts).toEqual([hosts[0]]);
      expect(disconnected.unavailableHosts).toEqual([hosts[1]]);
      expect(disconnected.slots).toHaveLength(13);
    } finally {
      vi.useRealTimers();
    }
  });
  it("offers website slots for a disconnected host and applies Google busy periods to a connected host", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-10-25T00:00:00Z"));
    try {
      const busy = vi.fn().mockResolvedValue([]);
      const db = {
        googleCalendarConnection: {
          findMany: vi
            .fn()
            .mockResolvedValue([
              { email: "pranesh@bizgenix.ai", encryptedRefreshToken: "test" },
            ]),
        },
        calendarReservation: { findMany: vi.fn().mockResolvedValue([]) },
      } as unknown as PrismaClient;
      const google = {
        accessToken: vi.fn().mockResolvedValue("test-access"),
        busy,
      } as unknown as GoogleCalendar;
      const scheduler = new GoogleScheduling(db, google, rules, [
        "pranesh@bizgenix.ai",
        "khushi@bizgenix.ai",
      ]);
      const availability = await scheduler.availability("2026-10-26");
      expect(availability.slots).toHaveLength(26);
      expect(availability.unavailableHosts).toEqual([]);
      expect(
        availability.slots.filter(
          ({ presenter }) => presenter === "khushi@bizgenix.ai",
        ),
      ).toHaveLength(13);
      busy.mockResolvedValue([
        { start: "2026-10-26T07:30:00Z", end: "2026-10-26T08:00:00Z" },
      ]);
      const { slots } = await scheduler.availability(
        "2026-10-26",
        "pranesh@bizgenix.ai",
      );
      expect(db.googleCalendarConnection.findMany).toHaveBeenLastCalledWith({
        where: { email: { in: ["pranesh@bizgenix.ai"] } },
      });
      expect(slots).toContainEqual({
        startAt: "2026-10-26T05:00:00.000Z",
        presenter: "pranesh@bizgenix.ai",
      });
      expect(slots).not.toContainEqual({
        startAt: "2026-10-26T07:30:00.000Z",
        presenter: "pranesh@bizgenix.ai",
      });
      expect(slots).not.toContainEqual({
        startAt: "2026-10-26T07:00:00.000Z",
        presenter: "pranesh@bizgenix.ai",
      });
      expect(slots).toHaveLength(11);
    } finally {
      vi.useRealTimers();
    }
  });
});
describe("Google booking availability rules", () => {
  it("opens the first upcoming working day instead of an empty weekend or elapsed day", () => {
    expect(nextCandidateDate(rules, new Date("2026-10-24T10:00:00Z"))).toBe(
      "2026-10-26",
    );
    expect(nextCandidateDate(rules, new Date("2026-10-26T12:00:00Z"))).toBe(
      "2026-10-27",
    );
  });
  it("offers half-hour appointments from 10:30am to 6pm IST around lunch", () => {
    const slots = candidateSlots(
      "2026-10-26",
      rules,
      new Date("2026-10-25T00:00:00Z"),
    );
    expect(slots).toHaveLength(13);
    expect(workingHoursSlots("2026-10-26", rules)).toEqual(slots);
    expect(slots[0]).toBe("2026-10-26T05:00:00.000Z");
    expect(slots.at(-1)).toBe("2026-10-26T12:00:00.000Z");
    expect(Date.parse(slots.at(-1)!) + rules.durationMinutes * 60000).toBe(
      Date.parse("2026-10-26T18:00:00+05:30"),
    );
    expect(slots).toContain("2026-10-26T07:30:00.000Z"); // 1:00 pm IST.
    expect(slots).not.toContain("2026-10-26T08:00:00.000Z"); // 1:30 pm IST.
    expect(slots).not.toContain("2026-10-26T08:30:00.000Z"); // 2:00 pm IST.
    expect(slots).toContain("2026-10-26T09:00:00.000Z"); // 2:30 pm IST.
    expect(
      workingHoursSlots("2026-10-26", { ...rules, durationMinutes: 60 }),
    ).not.toContain("2026-10-26T07:30:00.000Z");
  });
  it("uses Indian local dates at a UTC day boundary", () => {
    expect(indiaDate(new Date("2026-10-25T20:00:00Z"))).toBe("2026-10-26");
  });
  it("opens same-day slots at noon for morning visitors", () => {
    const now = new Date("2026-10-26T06:29:00Z"); // Monday 11:59 IST.
    const slots = candidateSlots("2026-10-26", rules, now);
    expect(slots.slice(0, 4)).toEqual([
      "2026-10-26T06:30:00.000Z", // 12:00 pm IST.
      "2026-10-26T07:00:00.000Z",
      "2026-10-26T07:30:00.000Z",
      "2026-10-26T09:00:00.000Z", // 2:30 pm IST.
    ]);
  });
  it("respects notice after noon, working days, horizon and half-hour starts", () => {
    const now = new Date("2026-10-26T06:31:00Z"); // Monday 12:01 IST.
    const slots = candidateSlots("2026-10-26", rules, now);
    expect(slots[0]).toBe("2026-10-26T09:00:00.000Z"); // 2:30 pm IST.
    expect(slots.at(-1)).toBe("2026-10-26T12:00:00.000Z"); // Ends at 18:00 IST.
    expect(candidateSlots("2026-10-31", rules, now)).toEqual([]);
    expect(candidateSlots("2026-10-25", rules, now)).toEqual([]);
    expect(candidateSlots("2026-11-25", rules, now)).toEqual([]);
    expect(candidateSlots("2026-02-30", rules, now)).toEqual([]);
    expect(slots).not.toContain("2026-10-26T08:15:00.000Z");
  });
  it("blocks overlaps and buffers while accepting exact buffer boundaries", () => {
    const slot = "2026-10-26T05:00:00.000Z";
    expect(
      isFree(
        slot,
        [{ start: "2026-10-26T05:15:00Z", end: "2026-10-26T06:00:00Z" }],
        rules,
      ),
    ).toBe(false);
    expect(
      isFree(
        slot,
        [{ start: "2026-10-26T05:35:00Z", end: "2026-10-26T06:00:00Z" }],
        rules,
      ),
    ).toBe(false);
    expect(
      isFree(
        slot,
        [{ start: "2026-10-26T05:40:00Z", end: "2026-10-26T06:00:00Z" }],
        rules,
      ),
    ).toBe(true);
    expect(
      isFree(
        slot,
        [{ start: "2026-10-26T04:00:00Z", end: "2026-10-26T04:50:00Z" }],
        rules,
      ),
    ).toBe(true);
    expect(
      isFree(
        slot,
        [
          {
            start: "2026-10-26T00:00:00+05:30",
            end: "2026-10-27T00:00:00+05:30",
          },
        ],
        rules,
      ),
    ).toBe(false);
  });
});
describe("calendar connection security", () => {
  const key = "ab".repeat(32);
  it("encrypts refresh tokens with authenticated randomized ciphertext", () => {
    const token = encryptRefreshToken("private-refresh-token", key);
    expect(token).not.toContain("private-refresh-token");
    expect(decryptRefreshToken(token, key)).toBe("private-refresh-token");
    expect(encryptRefreshToken("private-refresh-token", key)).not.toBe(token);
    const tampered = Buffer.from(token, "base64url");
    tampered[30] ^= 1;
    expect(() =>
      decryptRefreshToken(tampered.toString("base64url"), key),
    ).toThrow();
    expect(() => decryptRefreshToken(token, "bc".repeat(32))).toThrow();
  });
  it("binds OAuth state to the host, browser nonce, secret and expiry", () => {
    const { nonce, state } = oauthState("host@example.test", key, 1000);
    expect(verifyOAuthState(state, nonce, key, 2000)).toBe("host@example.test");
    expect(verifyOAuthState(state, "another-browser", key, 2000)).toBeNull();
    expect(verifyOAuthState(state, nonce, "wrong-secret", 2000)).toBeNull();
    expect(verifyOAuthState(state, nonce, key, 601000)).toBeNull();
    expect(verifyOAuthState(`${state}extra`, nonce, key, 2000)).toBeNull();
  });
});
describe("Google Calendar API contracts", () => {
  const config = {
    clientId: "client",
    clientSecret: "secret",
    tokenKey: "ab".repeat(32),
  };
  it("distinguishes revoked authorization from a transient refresh failure", async () => {
    const http = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        Response.json({ error: "invalid_grant" }, { status: 400 }),
      )
      .mockResolvedValueOnce(new Response("", { status: 503 }));
    const google = new GoogleCalendar(config, http);
    const token = encryptRefreshToken("refresh", config.tokenKey);
    await expect(google.accessToken(token)).rejects.toMatchObject({
      code: "GOOGLE_REFRESH_RECONNECT",
    });
    await expect(google.accessToken(token)).rejects.toMatchObject({
      code: "GOOGLE_REFRESH_FAILED",
    });
  });
  it("refreshes authorization on the server without exposing the refresh token", async () => {
    const http = vi
      .fn<typeof fetch>()
      .mockResolvedValue(Response.json({ access_token: "access" }));
    const google = new GoogleCalendar(config, http);
    expect(
      await google.accessToken(encryptRefreshToken("refresh", config.tokenKey)),
    ).toBe("access");
    const [url, init] = http.mock.calls[0];
    expect(url).toBe("https://oauth2.googleapis.com/token");
    expect((init?.body as URLSearchParams).get("refresh_token")).toBe(
      "refresh",
    );
  });
  it("fails closed on partial free/busy errors rather than offering false slots", async () => {
    const http = vi.fn<typeof fetch>().mockResolvedValue(
      Response.json({
        calendars: {
          "host@example.test": { busy: [], errors: [{ reason: "notFound" }] },
        },
      }),
    );
    await expect(
      new GoogleCalendar(config, http).busy(
        "access",
        "host@example.test",
        "2026-10-26T00:00:00Z",
        "2026-10-27T00:00:00Z",
      ),
    ).rejects.toThrow("temporarily unavailable");
  });
  it("waits for a meeting link before requesting an invitation email", async () => {
    const http = vi.fn<typeof fetch>();
    await expect(
      new GoogleCalendar(config, http).inviteGuest(
        "access",
        "host@example.test",
        { id: "abc123", status: "confirmed" },
        { email: "guest@example.test", displayName: "Guest" },
      ),
    ).rejects.toThrow("still creating your meeting link");
    expect(http).not.toHaveBeenCalled();
  });
  it("creates a Meet event for the chosen topic, then invites the guest", async () => {
    const event = {
      id: "abc123",
      status: "confirmed",
      description: "Demo topic: WhatsApp Workflows",
    };
    const http = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json(event))
      .mockResolvedValueOnce(
        Response.json({
          ...event,
          conferenceData: {
            entryPoints: [
              {
                entryPointType: "video",
                uri: "https://meet.google.com/abc-defg-hij",
              },
            ],
          },
        }),
      )
      .mockResolvedValueOnce(Response.json(event));
    const google = new GoogleCalendar(config, http);
    const guest = { email: "guest@example.test", displayName: "Guest" };
    const calendar = "khushi@bizgenix.ai";
    await google.create("access", calendar, {
      eventId: event.id,
      leadId: "lead",
      topic: "WhatsApp Workflows",
      start: "2026-10-26T05:00:00Z",
      end: "2026-10-26T05:30:00Z",
    });
    const [createUrl, createInit] = http.mock.calls[0];
    expect(createUrl).toContain(
      "calendars/khushi%40bizgenix.ai/events?sendUpdates=none&conferenceDataVersion=1",
    );
    const body = JSON.parse(createInit?.body as string);
    expect(body).toMatchObject({
      id: event.id,
      transparency: "opaque",
      summary: "Bizgenix demo: WhatsApp Workflows",
      description: expect.stringContaining("Demo topic: WhatsApp Workflows"),
      conferenceData: {
        createRequest: {
          requestId: event.id,
          conferenceSolutionKey: { type: "hangoutsMeet" },
        },
      },
      extendedProperties: {
        private: { leadId: "lead", inviteWithMeet: "true" },
      },
    });
    expect(body).not.toHaveProperty("attendees");

    const ready = await google.event("access", calendar, event.id);
    expect(googleMeetingUrl(ready!)).toBe(
      "https://meet.google.com/abc-defg-hij",
    );
    await google.inviteGuest("access", calendar, ready!, guest);
    const [inviteUrl, inviteInit] = http.mock.calls[2];
    expect(inviteUrl).toContain(
      "calendars/khushi%40bizgenix.ai/events/abc123?sendUpdates=all&conferenceDataVersion=1",
    );
    expect(inviteInit?.method).toBe("PATCH");
    expect(JSON.parse(inviteInit?.body as string)).toEqual({
      attendees: [guest],
      description:
        "Demo topic: WhatsApp Workflows\n\nJoin with Google Meet\nhttps://meet.google.com/abc-defg-hij",
    });
  });
  it("distinguishes absent events from provider errors for safe retry recovery", async () => {
    const http = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response("", { status: 404 }))
      .mockResolvedValueOnce(new Response("", { status: 503 }));
    const google = new GoogleCalendar(config, http);
    expect(await google.event("access", "host", "event")).toBeNull();
    await expect(google.event("access", "host", "event")).rejects.toThrow();
  });
});
