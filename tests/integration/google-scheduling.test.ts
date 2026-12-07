import { randomUUID } from "node:crypto";
import { PrismaClient } from "@prisma/client";
import { afterAll, describe, expect, it } from "vitest";
import { GoogleScheduling } from "@/application/GoogleScheduling";
import type {
  GoogleCalendar,
  GoogleEvent,
} from "@/infrastructure/google/calendar";
import {
  candidateSlots,
  indiaDate,
  type SchedulingRules,
} from "@/domain/scheduling";
const db = new PrismaClient({
  datasourceUrl:
    process.env.TEST_DATABASE_URL ||
    "postgresql://unused:unused@localhost:5433/unused",
});
afterAll(() => db.$disconnect());
describe.skipIf(!process.env.TEST_DATABASE_URL)(
  "Google booking allocation on PostgreSQL",
  () => {
    it("allocates slot holds atomically, recovers booking retries and rejects duplicate guests", async () => {
      const tag = randomUUID();
      const hosts = [`a-${tag}@example.test`, `b-${tag}@example.test`];
      const rules: SchedulingRules = {
        durationMinutes: 30,
        bufferMinutes: 10,
        noticeMinutes: 0,
        horizonDays: 30,
        startHour: 10,
        endHour: 18,
        weekdays: [0, 1, 2, 3, 4, 5, 6],
      };
      const date = indiaDate(new Date(Date.now() + 86400000));
      const start = candidateSlots(date, rules)[0];
      const secondStart = new Date(
        Date.parse(start) + 120 * 60_000,
      ).toISOString();
      const events = new Map<string, GoogleEvent>();
      const externalBusy = new Map<string, { start: string; end: string }[]>();
      let loseResponse = true;
      let loseInviteResponse = true;
      let inserts = 0;
      let invitations = 0;
      const fake = {
        accessToken: async () => "test-access",
        busy: async (_token: string, email: string) => [
          ...(externalBusy.get(email) || []),
          ...[...events.entries()]
            .filter(([key]) => key.startsWith(`${email}:`))
            .map(([, e]) => ({
              start: e.start!.dateTime!,
              end: e.end!.dateTime!,
            })),
        ],
        event: async (_token: string, email: string, id: string) =>
          events.get(`${email}:${id}`) || null,
        create: async (
          _token: string,
          email: string,
          data: { eventId: string; leadId: string; start: string; end: string },
        ) => {
          inserts++;
          const event: GoogleEvent = {
            id: data.eventId,
            status: "confirmed",
            start: { dateTime: data.start },
            end: { dateTime: data.end },
            hangoutLink: "https://meet.google.com/abc-defg-hij",
            extendedProperties: {
              private: { leadId: data.leadId, inviteWithMeet: "true" },
            },
          };
          events.set(`${email}:${data.eventId}`, event);
          if (loseResponse) {
            loseResponse = false;
            throw new Error("response lost after insert");
          }
          return event;
        },
        inviteGuest: async (
          _token: string,
          email: string,
          event: GoogleEvent,
          guest: { email: string; displayName: string },
        ) => {
          invitations++;
          events.set(`${email}:${event.id}`, { ...event, attendees: [guest] });
          if (loseInviteResponse) {
            loseInviteResponse = false;
            throw new Error("response lost after invite");
          }
        },
      } as unknown as GoogleCalendar;
      const scheduler = new GoogleScheduling(db, fake, rules, hosts);
      const leadIds: string[] = [];
      try {
        await db.googleCalendarConnection.createMany({
          data: hosts.map((email) => ({
            email,
            encryptedRefreshToken: "test-token",
          })),
        });
        for (let i = 0; i < 5; i++) {
          const lead = await db.lead.create({
            data: {
              dedupeKey: `${tag}:${i}`,
              kind: "DEMO_BOOKING",
              fullName: "Test Guest",
              companyName: "Test",
              email: `guest-${tag}-${i}@example.test`,
              phoneE164: `+9198765432${String(i === 4 ? 0 : i).padStart(2, "0")}`,
              consentAt: new Date(),
              consentSource: "test",
            },
          });
          leadIds.push(lead.id);
        }
        const contenders = [randomUUID(), randomUUID()];
        const holds = await Promise.allSettled(
          contenders.map((token) => scheduler.holdSlot(token, start, hosts[0])),
        );
        expect(
          holds.filter((result) => result.status === "fulfilled"),
        ).toHaveLength(1);
        expect(
          holds.filter((result) => result.status === "rejected"),
        ).toHaveLength(1);
        const token =
          contenders[
            holds.findIndex((result) => result.status === "fulfilled")
          ];
        const retryHold = await scheduler.holdSlot(token, start, hosts[0]);
        expect(await scheduler.holdSlot(token, start, hosts[0])).toEqual(
          retryHold,
        );
        const secondHalfHour = new Date(
          Date.parse(start) + 30 * 60_000,
        ).toISOString();
        await expect(
          scheduler.holdSlot(randomUUID(), secondHalfHour, hosts[0]),
        ).rejects.toMatchObject({ status: 409 });
        await expect(
          scheduler.book(leadIds[1], "without-token", start, hosts[0]),
        ).rejects.toMatchObject({ status: 409 });
        const availabilityWithHold = await scheduler.availability(date);
        expect(availabilityWithHold).not.toContainEqual({
          startAt: start,
          presenter: hosts[0],
        });
        expect(availabilityWithHold).toContainEqual({
          startAt: start,
          presenter: hosts[1],
        });

        const otherHostToken = randomUUID();
        await scheduler.holdSlot(otherHostToken, start, hosts[1]);
        await scheduler.releaseSlot(otherHostToken);
        expect(await scheduler.availability(date)).toContainEqual({
          startAt: start,
          presenter: hosts[1],
        });
        const expiredToken = randomUUID();
        await scheduler.holdSlot(expiredToken, start, hosts[1]);
        await db.calendarReservation.updateMany({
          where: { presenter: hosts[1], status: "HELD" },
          data: { holdExpiresAt: new Date(Date.now() - 1000) },
        });
        await expect(
          scheduler.book(leadIds[1], "expired", start, hosts[1], expiredToken),
        ).rejects.toThrow("hold expired");
        expect(await scheduler.availability(date)).toContainEqual({
          startAt: start,
          presenter: hosts[1],
        });
        const freshToken = randomUUID();
        await scheduler.holdSlot(freshToken, start, hosts[1]);
        await expect(
          scheduler.book(leadIds[1], "wrong-host", start, hosts[0], freshToken),
        ).rejects.toMatchObject({ status: 409 });
        await scheduler.releaseSlot(freshToken);

        const calendarConflictToken = randomUUID();
        await scheduler.holdSlot(calendarConflictToken, secondStart, hosts[1]);
        externalBusy.set(hosts[1], [
          {
            start: secondStart,
            end: new Date(Date.parse(secondStart) + 30 * 60_000).toISOString(),
          },
        ]);
        await expect(
          scheduler.book(
            leadIds[1],
            "calendar-conflict",
            secondStart,
            hosts[1],
            calendarConflictToken,
          ),
        ).rejects.toMatchObject({ status: 409 });
        expect(inserts).toBe(0);
        externalBusy.clear();
        const releasedAfterConflict = randomUUID();
        await scheduler.holdSlot(releasedAfterConflict, secondStart, hosts[1]);
        await scheduler.releaseSlot(releasedAfterConflict);

        await expect(
          scheduler.book(leadIds[0], "attempt", start, hosts[0], token),
        ).rejects.toThrow("response lost");
        await scheduler.releaseSlot(token);
        await expect(
          scheduler.book(leadIds[4], "duplicate-phone", secondStart, hosts[1]),
        ).rejects.toThrow("already have an upcoming demo");
        await expect(
          scheduler.book(leadIds[0], "attempt", start, hosts[0], token),
        ).rejects.toThrow("response lost after invite");
        const recovered = await scheduler.book(
          leadIds[0],
          "attempt",
          start,
          hosts[0],
          token,
        );
        expect(recovered.status).toBe("CONFIRMED");
        expect(recovered.meetingUrl).toBe(
          "https://meet.google.com/abc-defg-hij",
        );
        expect(inserts).toBe(1);
        expect(invitations).toBe(1);
        await expect(
          scheduler.book(leadIds[0], "second-attempt", secondStart, hosts[1]),
        ).rejects.toThrow("already have an upcoming demo");
        // Confirmed reservations remain blocked on the selected host.
        await db.calendarReservation.updateMany({
          where: { leadId: leadIds[0] },
          data: { updatedAt: new Date(Date.now() - 3600000) },
        });
        await expect(
          scheduler.book(leadIds[1], "attempt", start, hosts[0]),
        ).rejects.toThrow("just taken");
        expect(inserts).toBe(1);
        const sameTimeAvailability = await scheduler.availability(date);
        expect(sameTimeAvailability).not.toContainEqual({
          startAt: start,
          presenter: hosts[0],
        });
        expect(sameTimeAvailability).toContainEqual({
          startAt: start,
          presenter: hosts[1],
        });
        const otherHostBooking = await scheduler.book(
          leadIds[1],
          "other-host",
          start,
          hosts[1],
        );
        expect(otherHostBooking.status).toBe("CONFIRMED");
        expect(inserts).toBe(2);
        const results = await Promise.allSettled([
          scheduler.book(leadIds[2], "attempt", secondStart, hosts[0]),
          scheduler.book(leadIds[3], "attempt", secondStart, hosts[0]),
        ]);
        expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
        expect(results.filter((r) => r.status === "rejected")).toHaveLength(1);
        expect(inserts).toBe(3);
        const assigned = await db.calendarReservation.findMany({
          where: { leadId: { in: leadIds } },
        });
        expect(new Set(assigned.map((r) => r.presenter)).size).toBe(2);
        const remainingAvailability = await scheduler.availability(date);
        expect(remainingAvailability).not.toContainEqual({
          startAt: start,
          presenter: hosts[0],
        });
        expect(remainingAvailability).not.toContainEqual({
          startAt: secondStart,
          presenter: hosts[0],
        });
        expect(
          (await scheduler.book(leadIds[0], "attempt", start, hosts[0])).uid,
        ).toBe(recovered.uid);
        expect(inserts).toBe(3);
        expect(
          await db.booking.count({ where: { leadId: { in: leadIds } } }),
        ).toBe(3);
      } finally {
        for (const leadId of leadIds)
          await db.outboxJob.deleteMany({
            where: { payload: { path: ["leadId"], equals: leadId } },
          });
        await db.calendarReservation.deleteMany({
          where: { presenter: { in: hosts } },
        });
        await db.booking.deleteMany({ where: { leadId: { in: leadIds } } });
        await db.lead.deleteMany({ where: { id: { in: leadIds } } });
        await db.googleCalendarConnection.deleteMany({
          where: { email: { in: hosts } },
        });
      }
    });
  },
);
