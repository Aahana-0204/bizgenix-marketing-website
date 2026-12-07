import { randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import type { PrismaClient, CalendarReservation, Prisma } from "@prisma/client";
import { AppError } from "./CreateOrUpdateLead";
import {
  candidateSlots,
  indiaDate,
  isFree,
  BOOKING_TIMEZONE,
  type SchedulingRules,
} from "@/domain/scheduling";
import {
  GoogleApiError,
  GoogleRefreshError,
  googleMeetingUrl,
  type GoogleCalendar,
  type GoogleEvent,
} from "@/infrastructure/google/calendar";
import { hash } from "@/lib/security";
import { logger } from "@/infrastructure/logger";

const holdDuration = 5 * 60_000;
const slotTaken =
  "That time was just taken. Please choose another available slot.";
const holdExpired = "Your time hold expired. Please choose an available time.";

export class GoogleScheduling {
  constructor(
    private db: PrismaClient,
    private google: GoogleCalendar,
    private rules: SchedulingRules,
    private hosts: string[],
  ) {}
  private async connections(email?: string) {
    const connections = await this.db.googleCalendarConnection.findMany({
      where: {
        email: {
          in: email ? this.hosts.filter((host) => host === email) : this.hosts,
        },
      },
    });
    if (!connections.length)
      throw new AppError(
        503,
        "We can’t check demo times right now. Please try again later.",
      );
    return connections;
  }
  private activeReservations(): Prisma.CalendarReservationWhereInput {
    return {
      OR: [
        { status: { in: ["PENDING", "CONFIRMED"] } },
        { status: "HELD", holdExpiresAt: { gt: new Date() } },
      ],
    };
  }
  private async withSlotLock<T>(
    action: (tx: Prisma.TransactionClient) => Promise<T>,
  ) {
    return this.db.$transaction(async (tx) => {
      // Use one lock for holds and bookings, including overlapping starts.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('bizgenix-google-scheduling'))`;
      return action(tx);
    });
  }
  private overlapping(startAt: Date, endAt: Date) {
    const buffer = this.rules.bufferMinutes * 60_000;
    return {
      startAt: { lt: new Date(endAt.getTime() + buffer) },
      endAt: { gt: new Date(startAt.getTime() - buffer) },
    };
  }
  private async assertSlotFree(
    tx: Prisma.TransactionClient,
    presenter: string,
    startAt: Date,
    endAt: Date,
    holdId?: string,
  ) {
    const conflict = await tx.calendarReservation.findFirst({
      where: {
        ...this.activeReservations(),
        ...this.overlapping(startAt, endAt),
        presenter,
        ...(holdId ? { id: { not: holdId } } : {}),
      },
      select: { id: true },
    });
    if (conflict) throw new AppError(409, slotTaken);
  }
  private assertCandidate(start: string, presenter: string) {
    if (!this.hosts.includes(presenter))
      throw new AppError(422, "Please choose an available host.");
    if (!candidateSlots(indiaDate(new Date(start)), this.rules).includes(start))
      throw new AppError(422, "Please choose an available appointment time.");
  }
  private async checkGoogleAvailability(start: string, presenter: string) {
    const hosts = await this.hostAvailability(
      indiaDate(new Date(start)),
      presenter,
    );
    const host = hosts.find((candidate) => candidate.email === presenter);
    if (!host) throw new AppError(409, "That host is no longer available.");
    if (!isFree(start, host.busy, this.rules))
      throw new AppError(409, slotTaken);
  }
  private selectionExpiry(
    hold: CalendarReservation | null,
    start: string,
    presenter: string,
  ) {
    if (
      hold?.status !== "HELD" ||
      !hold.holdExpiresAt ||
      hold.holdExpiresAt <= new Date() ||
      hold.presenter !== presenter ||
      hold.startAt.toISOString() !== start
    )
      throw new AppError(409, holdExpired);
    return hold.holdExpiresAt;
  }
  async holdSlot(holdToken: string, start: string, presenter: string) {
    const id = hash(`google-hold:${holdToken}`);
    const existing = await this.db.calendarReservation.findUnique({
      where: { id },
    });
    if (existing)
      return { expiresAt: this.selectionExpiry(existing, start, presenter) };
    this.assertCandidate(start, presenter);
    await this.checkGoogleAvailability(start, presenter);
    return this.withSlotLock(async (tx) => {
      const existing = await tx.calendarReservation.findUnique({
        where: { id },
      });
      if (existing)
        return { expiresAt: this.selectionExpiry(existing, start, presenter) };
      this.assertCandidate(start, presenter);
      const startAt = new Date(start);
      const endAt = new Date(
        startAt.getTime() + this.rules.durationMinutes * 60_000,
      );
      await this.assertSlotFree(tx, presenter, startAt, endAt);
      const expiresAt = new Date(
        Math.min(Date.now() + holdDuration, startAt.getTime()),
      );
      await tx.calendarReservation.create({
        data: {
          id,
          requestKey: id,
          presenter,
          eventId: hash(randomUUID()),
          startAt,
          endAt,
          status: "HELD",
          holdExpiresAt: expiresAt,
        },
      });
      return { expiresAt };
    });
  }
  async releaseSlot(holdToken: string) {
    const id = hash(`google-hold:${holdToken}`);
    await this.withSlotLock((tx) =>
      tx.calendarReservation.deleteMany({ where: { id, status: "HELD" } }),
    );
  }
  private async hostAvailability(date: string, email?: string) {
    const connections = await this.connections(email);
    const start = new Date(`${date}T00:00:00+05:30`);
    const end = new Date(start.getTime() + 86400000);
    const pad = this.rules.bufferMinutes * 60000;
    const checks = await Promise.allSettled(
      connections.map(async (host) => {
        const token = await this.google.accessToken(host.encryptedRefreshToken);
        return {
          email: host.email,
          busy: await this.google.busy(
            token,
            host.email,
            new Date(start.getTime() - pad).toISOString(),
            new Date(end.getTime() + pad).toISOString(),
          ),
        };
      }),
    );
    const available = checks.flatMap((check, index) => {
      if (check.status === "fulfilled") return [check.value];
      logger.warn(
        {
          code:
            check.reason instanceof GoogleRefreshError
              ? check.reason.code
              : "GOOGLE_CALENDAR_HOST_CHECK_FAILED",
          hostIndex: this.hosts.indexOf(connections[index].email) + 1,
        },
        "Host excluded from availability",
      );
      return [];
    });
    if (!available.length)
      throw new AppError(
        503,
        "We can’t check demo times right now. Please try again later.",
      );
    return available;
  }
  async availability(date: string) {
    const candidates = candidateSlots(date, this.rules);
    if (!candidates.length) return [];
    const hosts = await this.hostAvailability(date);
    const start = new Date(`${date}T00:00:00+05:30`);
    const end = new Date(start.getTime() + 86400000);
    const holds = await this.db.calendarReservation.findMany({
      where: {
        ...this.activeReservations(),
        ...this.overlapping(start, end),
      },
    });
    return hosts
      .flatMap((host) => {
        const hostHolds = holds
          .filter((reservation) => reservation.presenter === host.email)
          .map((reservation) => ({
            start: reservation.startAt.toISOString(),
            end: reservation.endAt.toISOString(),
          }));
        return candidates
          .filter((slot) =>
            isFree(slot, [...host.busy, ...hostHolds], this.rules),
          )
          .map((startAt) => ({ startAt, presenter: host.email }));
      })
      .sort(
        (a, b) =>
          Date.parse(a.startAt) - Date.parse(b.startAt) ||
          a.presenter.localeCompare(b.presenter),
      );
  }
  async reconcilePending() {
    await this.withSlotLock((tx) =>
      tx.calendarReservation.deleteMany({
        where: { status: "HELD", holdExpiresAt: { lte: new Date() } },
      }),
    );
    // Recover abandoned/ambiguous requests without expiring a potentially real booking.
    const pending = await this.db.calendarReservation.findMany({
      where: {
        status: "PENDING",
        updatedAt: { lt: new Date(Date.now() - 120000) },
        OR: [
          { processingUntil: null },
          { processingUntil: { lt: new Date() } },
        ],
      },
      orderBy: { updatedAt: "asc" },
      take: 2,
    });
    const results = await Promise.allSettled(
      pending.map(async (reservation) => {
        const lead =
          reservation.leadId &&
          (await this.db.lead.findUnique({
            where: { id: reservation.leadId },
          }));
        if (!lead) {
          await this.db.calendarReservation.update({
            where: { id: reservation.id },
            data: { status: "FAILED" },
          });
          return;
        }
        await this.complete(reservation, lead);
      }),
    );
    return {
      checked: pending.length,
      failed: results.filter((r) => r.status === "rejected").length,
    };
  }
  async book(
    leadId: string,
    attempt: string,
    start: string,
    presenter: string,
    holdToken?: string,
  ) {
    const lead = await this.db.lead.findUnique({ where: { id: leadId } });
    if (!lead || lead.kind !== "DEMO_BOOKING")
      throw new AppError(404, "Enquiry not found.");
    if (!this.hosts.includes(presenter))
      throw new AppError(422, "Please choose an available host.");
    const requestKey = hash(`google:${leadId}:${attempt}`);
    let reservation = await this.db.calendarReservation.findUnique({
      where: { requestKey },
    });
    // Recover an earlier successful/ambiguous insert before checking availability again.
    if (!reservation || reservation.status === "FAILED") {
      const holdId = holdToken ? hash(`google-hold:${holdToken}`) : undefined;
      if (!holdId) {
        this.assertCandidate(start, presenter);
        await this.checkGoogleAvailability(start, presenter);
      }
      reservation = await this.withSlotLock(async (tx) => {
        const existing = await tx.calendarReservation.findUnique({
          where: { requestKey },
        });
        if (existing && existing.status !== "FAILED") return existing;
        const hold = holdId
          ? await tx.calendarReservation.findUnique({ where: { id: holdId } })
          : null;
        if (holdId) this.selectionExpiry(hold, start, presenter);
        else this.assertCandidate(start, presenter);
        const contact = {
          OR: [{ email: lead.email }, { phoneE164: lead.phoneE164 }],
        };
        const contacts = await tx.lead.findMany({
          where: contact,
          select: { id: true },
        });
        const now = new Date();
        const anotherHold = await tx.calendarReservation.findFirst({
          where: {
            status: { in: ["PENDING", "CONFIRMED"] },
            leadId: { in: contacts.map(({ id }) => id) },
            requestKey: { not: requestKey },
            endAt: { gt: now },
          },
        });
        const upcomingBooking = await tx.booking.findFirst({
          where: {
            lead: contact,
            status: { in: ["CONFIRMED", "RESCHEDULED"] },
            endAt: { gt: now },
          },
        });
        if (anotherHold || upcomingBooking)
          throw new AppError(
            409,
            "You already have an upcoming demo. Please contact Bizgenix to change that booking.",
          );
        const startAt = new Date(start);
        const endAt =
          hold?.endAt ??
          new Date(startAt.getTime() + this.rules.durationMinutes * 60_000);
        await this.assertSlotFree(tx, presenter, startAt, endAt, hold?.id);
        if (existing)
          await tx.calendarReservation.delete({ where: { id: existing.id } });
        if (hold) {
          this.selectionExpiry(hold, start, presenter);
          return tx.calendarReservation.update({
            where: { id: hold.id },
            data: {
              requestKey,
              leadId,
              status: "PENDING",
              holdExpiresAt: null,
            },
          });
        }
        return tx.calendarReservation.create({
          data: {
            id: randomUUID(),
            requestKey,
            leadId,
            presenter,
            eventId: hash(randomUUID()),
            startAt,
            endAt,
          },
        });
      });
    }
    if (
      reservation.presenter !== presenter ||
      reservation.startAt.toISOString() !== start
    )
      throw new AppError(
        409,
        "This booking attempt already uses a different appointment.",
      );
    return this.complete(reservation, lead);
  }
  private async complete(
    reservation: CalendarReservation,
    lead: {
      id: string;
      fullName: string;
      email: string;
      interestedIn: string | null;
      marketingConsent: boolean;
    },
  ) {
    const processingUntil = new Date(Date.now() + 90000);
    const lease = await this.db.calendarReservation.updateMany({
      where: {
        id: reservation.id,
        OR: [
          { processingUntil: null },
          { processingUntil: { lt: new Date() } },
        ],
      },
      data: { processingUntil },
    });
    if (!lease.count)
      throw new AppError(
        423,
        "Your booking is still being checked. Please wait a moment and retry the same time.",
      );
    try {
      const current = await this.db.calendarReservation.findUnique({
        where: { id: reservation.id },
      });
      if (!current || current.status === "FAILED")
        throw new AppError(
          409,
          "That time is no longer available. Please choose another slot.",
        );
      return await this.completeLocked(current, lead);
    } finally {
      await this.db.calendarReservation.updateMany({
        where: { id: reservation.id, processingUntil },
        data: { processingUntil: null },
      });
    }
  }
  private async completeLocked(
    reservation: CalendarReservation,
    lead: {
      id: string;
      fullName: string;
      email: string;
      interestedIn: string | null;
      marketingConsent: boolean;
    },
  ) {
    const connections = await this.connections(reservation.presenter);
    const connection = connections.find(
      (c) => c.email === reservation.presenter,
    );
    if (!connection)
      throw new AppError(
        503,
        "The assigned calendar needs attention. Please try again later.",
      );
    const host = {
      email: connection.email,
      token: await this.google.accessToken(connection.encryptedRefreshToken),
    };
    let event = await this.google.event(
      host.token,
      host.email,
      reservation.eventId,
    );
    if (!event) {
      if (reservation.status === "CONFIRMED")
        throw new AppError(
          409,
          "This appointment has changed. Please contact the organizer.",
        );
      const busy = await this.google.busy(
        host.token,
        host.email,
        new Date(
          reservation.startAt.getTime() - this.rules.bufferMinutes * 60000,
        ).toISOString(),
        new Date(
          reservation.endAt.getTime() + this.rules.bufferMinutes * 60000,
        ).toISOString(),
      );
      const durationMinutes =
        (reservation.endAt.getTime() - reservation.startAt.getTime()) / 60_000;
      if (
        reservation.startAt.getTime() <= Date.now() ||
        !isFree(reservation.startAt.toISOString(), busy, {
          ...this.rules,
          durationMinutes,
        })
      ) {
        await this.db.calendarReservation.update({
          where: { id: reservation.id },
          data: { status: "FAILED" },
        });
        throw new AppError(
          409,
          "That time is no longer available. Please choose another slot.",
        );
      }
      try {
        event = await this.google.create(host.token, host.email, {
          eventId: reservation.eventId,
          leadId: lead.id,
          fullName: lead.fullName,
          email: lead.email,
          topic: lead.interestedIn,
          start: reservation.startAt.toISOString(),
          end: reservation.endAt.toISOString(),
        });
      } catch (error) {
        if (error instanceof GoogleApiError && error.status === 409)
          event = await this.google.event(
            host.token,
            host.email,
            reservation.eventId,
          );
        else {
          // Definite rejection can release the hold; ambiguous network/5xx results retain it.
          if (
            error instanceof GoogleApiError &&
            [400, 401, 403].includes(error.status)
          ) {
            await this.db.calendarReservation.update({
              where: { id: reservation.id },
              data: { status: "FAILED" },
            });
            throw new AppError(
              409,
              "The host’s calendar couldn’t accept this booking. Please choose another time or host.",
            );
          }
          throw error;
        }
      }
    }
    if (
      event?.status === "confirmed" &&
      event.extendedProperties?.private?.inviteWithMeet === "true" &&
      reservation.status !== "CONFIRMED" &&
      !googleMeetingUrl(event) &&
      event.conferenceData?.createRequest?.status?.statusCode !== "failure"
    ) {
      await delay(750);
      event = await this.google.event(
        host.token,
        host.email,
        reservation.eventId,
      );
    }
    if (event?.status === "cancelled") {
      await this.db.calendarReservation.update({
        where: { id: reservation.id },
        data: { status: "FAILED" },
      });
      await this.db.booking.updateMany({
        where: { calBookingUid: `google:${event.id}` },
        data: { status: "CANCELLED", eventAt: new Date() },
      });
      throw new AppError(
        409,
        "This appointment was cancelled. Please choose a new time.",
      );
    }
    if (
      !event ||
      event.status !== "confirmed" ||
      !event.start?.dateTime ||
      !event.end?.dateTime ||
      event.extendedProperties?.private?.leadId !== lead.id
    )
      throw new AppError(
        503,
        "This booking needs to be checked. Please retry your original time or contact the organizer.",
      );
    if (
      event.extendedProperties.private.inviteWithMeet === "true" &&
      reservation.status !== "CONFIRMED"
    ) {
      if (!googleMeetingUrl(event))
        throw new AppError(
          503,
          event.conferenceData?.createRequest?.status?.statusCode === "failure"
            ? "Google couldn’t create the meeting link. Please contact Bizgenix about this demo."
            : "Google is still creating your meeting link. Please retry in a moment.",
        );
      // A lost invitation response is recoverable from the saved attendee list.
      if (
        !event.attendees?.some(
          ({ email }) => email?.toLowerCase() === lead.email.toLowerCase(),
        )
      )
        await this.google.inviteGuest(host.token, host.email, event, {
          email: lead.email,
          displayName: lead.fullName,
        });
    }
    return this.persist(reservation, event, lead);
  }
  private async persist(
    reservation: CalendarReservation,
    event: GoogleEvent,
    lead: { id: string; marketingConsent: boolean },
  ) {
    const uid = `google:${event.id}`;
    const booking = await this.db.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${reservation.requestKey}))`;
      const existing = await tx.booking.findUnique({
        where: { calBookingUid: uid },
      });
      if (existing) return existing;
      const now = new Date();
      const booking = await tx.booking.create({
        data: {
          provider: "google",
          calBookingUid: uid,
          leadId: lead.id,
          status: "CONFIRMED",
          startAt: new Date(event.start!.dateTime!),
          endAt: new Date(event.end!.dateTime!),
          timezone: BOOKING_TIMEZONE,
          presenter: reservation.presenter,
          meetingUrl: googleMeetingUrl(event),
          eventAt: now,
          rawPayload: { id: event.id, htmlLink: event.htmlLink || "" },
        },
      });
      await tx.calendarReservation.update({
        where: { id: reservation.id },
        data: {
          status: "CONFIRMED",
          startAt: booking.startAt,
          endAt: booking.endAt,
        },
      });
      await tx.lead.update({
        where: { id: lead.id },
        data: { status: "BOOKED", assignedOwner: reservation.presenter },
      });
      for (const type of [
        "CRM_UPDATE_BOOKING",
        "NOTIFY_TEAM",
        ...(lead.marketingConsent ? ["META_CAPI"] : []),
      ])
        await tx.outboxJob.upsert({
          where: { idempotencyKey: `${type}:${uid}` },
          create: {
            type,
            payload: {
              leadId: lead.id,
              bookingUid: uid,
              ...(type === "META_CAPI" ? { conversion: true } : {}),
            },
            idempotencyKey: `${type}:${uid}`,
          },
          update: {},
        });
      return booking;
    });
    return {
      status: booking.status,
      uid: booking.calBookingUid,
      startAt: booking.startAt.toISOString(),
      timezone: booking.timezone,
      presenter: booking.presenter,
      meetingUrl: booking.meetingUrl || undefined,
    };
  }
}
