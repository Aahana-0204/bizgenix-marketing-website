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
    it("books a disconnected host and moves the same reservation from the admin calendar", async () => {
      const tag = randomUUID();
      const presenters = [
        `manual-${tag}@example.test`,
        `other-${tag}@example.test`,
      ];
      const rules: SchedulingRules = {
        durationMinutes: 30,
        bufferMinutes: 10,
        noticeMinutes: 0,
        horizonDays: 30,
        startHour: 10,
        endHour: 18,
        weekdays: [0, 1, 2, 3, 4, 5, 6],
      };
      const scheduler = new GoogleScheduling(db, null, rules, presenters);
      const date = indiaDate(new Date(Date.now() + 86400000));
      const month = date.slice(0, 7);
      const [start, , newStart] = candidateSlots(date, rules);
      const lead = await db.lead.create({
        data: {
          dedupeKey: tag,
          kind: "DEMO_BOOKING",
          fullName: "Manual Test",
          companyName: "Test",
          email: `manual-${tag}@example.test`,
          phoneE164: "+919800034229",
          consentAt: new Date(),
          consentSource: "test",
        },
      });
      try {
        const [original, destination] = presenters;
        const holdToken = randomUUID();
        expect(
          (await scheduler.availability(date, original)).slots,
        ).toContainEqual({ startAt: start, presenter: original });
        expect(
          await scheduler.holdSlot(holdToken, start, original),
        ).toMatchObject({ provider: "manual" });
        await expect(
          scheduler.holdSlot(randomUUID(), start, original),
        ).rejects.toMatchObject({ status: 409 });
        const booking = await scheduler.book(
          lead.id,
          tag,
          start,
          original,
          holdToken,
        );
        expect(booking).toMatchObject({
          status: "CONFIRMED",
          provider: "manual",
          startAt: start,
          presenter: original,
        });
        expect(booking.meetingUrl).toBeUndefined();
        expect(
          await scheduler.book(lead.id, tag, start, original, holdToken),
        ).toEqual(booking);
        expect(
          await db.outboxJob.count({
            where: {
              type: "NOTIFY_GUEST",
              payload: { path: ["leadId"], equals: lead.id },
            },
          }),
        ).toBe(1);
        const day = await scheduler.adminCalendar(date, month, original);
        expect(day.bookedDates).toContain(date);
        expect(day.bookings).toHaveLength(1);
        expect(day.bookings[0].invitationSent).toBe(false);
        expect(day.slots).not.toContainEqual({
          startAt: start,
          presenter: original,
        });
        await scheduler.markInvitationSent(
          booking.uid,
          day.bookings[0].updatedAt,
        );
        const sent = (await scheduler.adminCalendar(date, month, original))
          .bookings[0];
        expect(sent.invitationSent).toBe(true);
        await expect(
          scheduler.rescheduleManual(
            booking.uid,
            day.bookings[0].updatedAt,
            destination,
            newStart,
          ),
        ).rejects.toMatchObject({ status: 409 });
        await scheduler.rescheduleManual(
          booking.uid,
          sent.updatedAt,
          destination,
          newStart,
        );
        expect(
          (await scheduler.availability(date, original)).slots,
        ).toContainEqual({ startAt: start, presenter: original });
        const moved = await scheduler.adminCalendar(date, month, destination);
        expect(moved.slots).not.toContainEqual({
          startAt: newStart,
          presenter: destination,
        });
        expect(moved.bookings).toMatchObject([
          {
            uid: booking.uid,
            startAt: newStart,
            status: "RESCHEDULED",
            invitationSent: false,
          },
        ]);
        expect(
          await db.outboxJob.count({
            where: {
              type: "NOTIFY_GUEST",
              payload: { path: ["leadId"], equals: lead.id },
            },
          }),
        ).toBe(2);
      } finally {
        await db.outboxJob.deleteMany({
          where: { payload: { path: ["leadId"], equals: lead.id } },
        });
        await db.booking.deleteMany({ where: { leadId: lead.id } });
        await db.calendarReservation.deleteMany({
          where: { presenter: { in: presenters } },
        });
        await db.lead.delete({ where: { id: lead.id } });
      }
    });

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
      let pendingMeetReads = 2;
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
        event: async (_token: string, email: string, id: string) => {
          const event = events.get(`${email}:${id}`);
          if (event && pendingMeetReads > 0) {
            pendingMeetReads--;
            return {
              ...event,
              hangoutLink: undefined,
              conferenceData: {
                createRequest: { status: { statusCode: "pending" } },
              },
            };
          }
          return event || null;
        },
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
          expect(event.hangoutLink).toBe(
            "https://meet.google.com/abc-defg-hij",
          );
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
        const { slots: availabilityWithHold } =
          await scheduler.availability(date);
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
        expect((await scheduler.availability(date)).slots).toContainEqual({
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
        expect((await scheduler.availability(date)).slots).toContainEqual({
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
        expect([...events.values()][0].attendees).toEqual([
          { email: `guest-${tag}-0@example.test`, displayName: "Test Guest" },
        ]);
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
        const { slots: sameTimeAvailability } =
          await scheduler.availability(date);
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
        // The first host has one confirmation and four holds, leaving one opening.
        for (const time of ["11:00", "12:00", "13:00", "14:30"]) {
          await scheduler.holdSlot(
            randomUUID(),
            new Date(`${date}T${time}:00+05:30`).toISOString(),
            hosts[0],
          );
        }
        const finalSlots = ["15:30", "16:30"].map((time) => ({
          token: randomUUID(),
          start: new Date(`${date}T${time}:00+05:30`).toISOString(),
          presenter: hosts[0],
        }));
        const results = await Promise.allSettled(
          finalSlots.map(({ token, start, presenter }) =>
            scheduler.holdSlot(token, start, presenter),
          ),
        );
        const winnerIndex = results.findIndex((r) => r.status === "fulfilled");
        expect(winnerIndex).toBeGreaterThanOrEqual(0);
        const winner = finalSlots[winnerIndex];
        const loser = finalSlots[1 - winnerIndex];
        expect(results[1 - winnerIndex]).toMatchObject({
          status: "rejected",
          reason: { status: 409, code: "DEMO_HOST_DAY_FULL" },
        });
        expect((await scheduler.availability(date, hosts[0])).slots).toEqual(
          [],
        );
        expect(
          (await scheduler.availability(date, hosts[1])).slots,
        ).toContainEqual({
          presenter: hosts[1],
          startAt: winner.start,
        });
        await expect(
          scheduler.book(
            leadIds[3],
            "over-limit",
            loser.start,
            loser.presenter,
          ),
        ).rejects.toMatchObject({ status: 409, code: "DEMO_HOST_DAY_FULL" });

        await db.calendarReservation.updateMany({
          where: {
            presenter: winner.presenter,
            startAt: new Date(winner.start),
            status: "HELD",
          },
          data: { holdExpiresAt: new Date(Date.now() - 1000) },
        });
        expect(
          (await scheduler.availability(date, loser.presenter)).slots,
        ).toContainEqual({
          presenter: loser.presenter,
          startAt: loser.start,
        });
        await scheduler.holdSlot(loser.token, loser.start, loser.presenter);
        await expect(
          scheduler.book(
            leadIds[2],
            "final-demo",
            loser.start,
            loser.presenter,
            loser.token,
          ),
        ).resolves.toMatchObject({ status: "CONFIRMED" });
        expect(inserts).toBe(3);
        const assigned = await db.calendarReservation.findMany({
          where: { leadId: { in: leadIds } },
        });
        expect(new Set(assigned.map((r) => r.presenter)).size).toBe(2);
        expect(
          (await scheduler.availability(date)).slots.every(
            ({ presenter }) => presenter === hosts[1],
          ),
        ).toBe(true);
        const followingDate = indiaDate(new Date(Date.now() + 2 * 86400000));
        expect(
          (await scheduler.availability(followingDate, hosts[0])).slots,
        ).not.toHaveLength(0);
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
