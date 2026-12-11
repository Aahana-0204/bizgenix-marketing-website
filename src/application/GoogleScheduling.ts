import { randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import type {
  Booking,
  PrismaClient,
  CalendarReservation,
  Prisma,
} from "@prisma/client";
import { AppError } from "./CreateOrUpdateLead";
import {
  candidateSlots,
  indiaDate,
  indiaDayRange,
  isFree,
  BOOKING_TIMEZONE,
  type BusyPeriod,
  type SchedulingRules,
} from "@/domain/scheduling";
import {
  GoogleApiError,
  GoogleRefreshError,
  googleMeetingUrl,
  type GoogleCalendar,
  type GoogleEvent,
} from "@/infrastructure/google/calendar";
import { hash, safeMeetingUrl } from "@/lib/security";
import { logger } from "@/infrastructure/logger";

const holdDuration = 5 * 60_000;
const dailyDemoLimit = 6;
const slotTaken =
  "That time was just taken. Please choose another available slot.";
const holdExpired = "Your time hold expired. Please choose an available time.";
// The Google event IDs are hexadecimal. Keep manual holds in their own namespace.
const manualPrefix = "manual-";

type HostAvailability = {
  email: string;
  busy: BusyPeriod[];
  provider: "manual" | "google";
};

function manualAvailability(email: string): HostAvailability {
  return { email, busy: [], provider: "manual" };
}

function reservationProvider(eventId: string) {
  return eventId.startsWith(manualPrefix) ? "manual" : "google";
}

function newEventId(provider: "manual" | "google") {
  const id = hash(randomUUID());
  return provider === "manual" ? `${manualPrefix}${id}` : id;
}

function bookingPayload(booking: Pick<Booking, "rawPayload">) {
  const { rawPayload } = booking;
  return rawPayload &&
    typeof rawPayload === "object" &&
    !Array.isArray(rawPayload)
    ? rawPayload
    : {};
}

export class GoogleScheduling {
  constructor(
    private db: PrismaClient,
    private google: GoogleCalendar | null,
    private rules: SchedulingRules,
    private hosts: string[],
  ) {}
  private connections(email?: string) {
    return this.db.googleCalendarConnection.findMany({
      where: {
        email: {
          in: email ? this.hosts.filter((host) => host === email) : this.hosts,
        },
      },
    });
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
      // Serialize checks for overlapping slots and per-host daily capacity.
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
  private async assertSlotAvailable(
    tx: Prisma.TransactionClient,
    presenter: string,
    startAt: Date,
    endAt: Date,
    holdId?: string,
  ) {
    const active = {
      ...this.activeReservations(),
      ...(holdId ? { id: { not: holdId } } : {}),
    };
    const { start, end } = indiaDayRange(indiaDate(startAt));
    const count = await tx.calendarReservation.count({
      where: { ...active, presenter, startAt: { gte: start, lt: end } },
    });
    if (count >= dailyDemoLimit)
      throw new AppError(
        409,
        "This host is fully booked for the day. Please choose another host or date.",
        "DEMO_HOST_DAY_FULL",
      );
    const conflict = await tx.calendarReservation.findFirst({
      where: { ...active, ...this.overlapping(startAt, endAt), presenter },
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
  private async checkSlotAvailability(start: string, presenter: string) {
    const hosts = await this.hostAvailability(
      indiaDate(new Date(start)),
      presenter,
    );
    const host = hosts.find((candidate) => candidate.email === presenter);
    if (!host)
      throw new AppError(503, "We can’t check this host’s calendar right now.");
    if (!isFree(start, host.busy, this.rules))
      throw new AppError(409, slotTaken);
    return host.provider;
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
      return {
        expiresAt: this.selectionExpiry(existing, start, presenter),
        provider: reservationProvider(existing.eventId),
      };
    this.assertCandidate(start, presenter);
    const provider = await this.checkSlotAvailability(start, presenter);
    return this.withSlotLock(async (tx) => {
      const existing = await tx.calendarReservation.findUnique({
        where: { id },
      });
      if (existing)
        return {
          expiresAt: this.selectionExpiry(existing, start, presenter),
          provider: reservationProvider(existing.eventId),
        };
      this.assertCandidate(start, presenter);
      const startAt = new Date(start);
      const endAt = new Date(
        startAt.getTime() + this.rules.durationMinutes * 60_000,
      );
      await this.assertSlotAvailable(tx, presenter, startAt, endAt);
      const expiresAt = new Date(
        Math.min(Date.now() + holdDuration, startAt.getTime()),
      );
      await tx.calendarReservation.create({
        data: {
          id,
          requestKey: id,
          presenter,
          eventId: newEventId(provider),
          startAt,
          endAt,
          status: "HELD",
          holdExpiresAt: expiresAt,
        },
      });
      return { expiresAt, provider };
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
    const requested = email ? [email] : this.hosts;
    const manual = requested
      .filter(
        (host) => !connections.some((connection) => connection.email === host),
      )
      .map(manualAvailability);
    const google = this.google;
    if (!google) return manual;
    const { start, end } = indiaDayRange(date);
    const pad = this.rules.bufferMinutes * 60000;
    const checks = await Promise.allSettled(
      connections.map(async (host) => {
        const token = await google.accessToken(host.encryptedRefreshToken);
        return {
          email: host.email,
          provider: "google" as const,
          busy: await google.busy(
            token,
            host.email,
            new Date(start.getTime() - pad).toISOString(),
            new Date(end.getTime() + pad).toISOString(),
          ),
        };
      }),
    );
    const connected = checks.flatMap<HostAvailability>((check, index) => {
      if (check.status === "fulfilled") return [check.value];
      logger.warn(
        {
          code:
            check.reason instanceof GoogleRefreshError
              ? check.reason.code
              : "GOOGLE_CALENDAR_HOST_CHECK_FAILED",
          hostIndex: this.hosts.indexOf(connections[index].email) + 1,
        },
        "Google Calendar check failed",
      );
      if (
        check.reason instanceof GoogleRefreshError &&
        check.reason.code === "GOOGLE_REFRESH_RECONNECT"
      )
        return [manualAvailability(connections[index].email)];
      return [];
    });
    return [...connected, ...manual];
  }
  async availability(
    date: string,
    presenter?: string,
    excludeReservationId?: string,
  ) {
    if (presenter && !this.hosts.includes(presenter))
      throw new AppError(422, "Please choose an available host.");
    const candidates = candidateSlots(date, this.rules);
    if (!candidates.length)
      return { slots: [], unavailableHosts: [], manualHosts: [] };
    const { start, end } = indiaDayRange(date);
    const reservations = await this.db.calendarReservation.findMany({
      where: {
        ...this.activeReservations(),
        ...this.overlapping(start, end),
        ...(presenter ? { presenter } : {}),
        ...(excludeReservationId ? { id: { not: excludeReservationId } } : {}),
      },
      select: { presenter: true, startAt: true, endAt: true },
    });
    const hosts = await this.hostAvailability(date, presenter);
    if (!hosts.length)
      throw new AppError(
        503,
        "We can’t check demo times right now. Please try again later.",
      );
    const unavailableHosts = (presenter ? [presenter] : this.hosts).filter(
      (email) => !hosts.some((host) => host.email === email),
    );
    const slots = hosts
      .flatMap((host) => {
        const hostReservations = reservations.filter(
          (reservation) => reservation.presenter === host.email,
        );
        const dayCount = hostReservations.filter(
          ({ startAt }) => startAt >= start && startAt < end,
        ).length;
        if (dayCount >= dailyDemoLimit) return [];
        const busy = [
          ...host.busy,
          ...hostReservations.map(({ startAt, endAt }) => ({
            start: startAt.toISOString(),
            end: endAt.toISOString(),
          })),
        ];
        return candidates
          .filter((slot) => isFree(slot, busy, this.rules))
          .map((startAt) => ({ startAt, presenter: host.email }));
      })
      .sort(
        (a, b) =>
          Date.parse(a.startAt) - Date.parse(b.startAt) ||
          a.presenter.localeCompare(b.presenter),
      );
    const manualHosts = hosts
      .filter(({ provider }) => provider === "manual")
      .map(({ email }) => email);
    return { slots, unavailableHosts, manualHosts };
  }

  async adminCalendar(
    date: string,
    month: string,
    presenter: string,
    editingUid?: string,
  ) {
    if (!this.hosts.includes(presenter))
      throw new AppError(422, "Please choose a demo host.");
    const { start, end } = indiaDayRange(date);
    const monthStart = indiaDayRange(`${month}-01`).start;
    const [year, monthNumber] = month.split("-").map(Number);
    const nextMonth = new Date(Date.UTC(year, monthNumber, 1))
      .toISOString()
      .slice(0, 10);
    const monthEnd = indiaDayRange(nextMonth).start;
    const editing = editingUid
      ? await this.editableBooking(this.db, editingUid)
      : null;
    const excluded = editing
      ? await this.db.calendarReservation.findUnique({
          where: { eventId: editing.calBookingUid.slice("manual:".length) },
          select: { id: true },
        })
      : null;
    const schedule = { presenter, provider: { in: ["google", "manual"] } };
    const [bookings, monthBookings, availability] = await Promise.all([
      this.db.booking.findMany({
        where: { ...schedule, startAt: { gte: start, lt: end } },
        orderBy: { startAt: "asc" },
        select: {
          calBookingUid: true,
          provider: true,
          status: true,
          startAt: true,
          endAt: true,
          updatedAt: true,
          rawPayload: true,
          lead: {
            select: {
              fullName: true,
              companyName: true,
              email: true,
              interestedIn: true,
            },
          },
        },
      }),
      this.db.booking.findMany({
        where: {
          ...schedule,
          startAt: { gte: monthStart, lt: monthEnd },
          status: { in: ["CONFIRMED", "RESCHEDULED"] },
        },
        select: { startAt: true },
      }),
      this.availability(date, presenter, excluded?.id).catch(
        (error: unknown) => {
          if (error instanceof AppError && error.status === 503) return null;
          throw error;
        },
      ),
    ]);
    const now = Date.now();
    return {
      slots: availability?.slots ?? [],
      calendarCheckFailed: availability === null,
      bookedDates: [
        ...new Set(monthBookings.map(({ startAt }) => indiaDate(startAt))),
      ],
      bookings: bookings.map(
        ({
          rawPayload,
          calBookingUid,
          startAt,
          endAt,
          updatedAt,
          ...booking
        }) => {
          const payload = bookingPayload({ rawPayload });
          return {
            ...booking,
            uid: calBookingUid,
            startAt: startAt.toISOString(),
            endAt: endAt.toISOString(),
            updatedAt: updatedAt.toISOString(),
            canManage:
              booking.provider === "manual" &&
              startAt.getTime() > now &&
              ["CONFIRMED", "RESCHEDULED"].includes(booking.status),
            invitationSent: typeof payload.invitationSentAt === "string",
            calendarUrl:
              booking.provider === "google" &&
              typeof payload.htmlLink === "string"
                ? safeMeetingUrl(payload.htmlLink)
                : undefined,
          };
        },
      ),
    };
  }

  private async editableBooking(
    db: Prisma.TransactionClient,
    uid: string,
    updatedAt?: string,
  ) {
    const booking = await db.booking.findUnique({
      where: { calBookingUid: uid },
    });
    if (!booking || booking.provider !== "manual")
      throw new AppError(404, "Manual booking not found.");
    if (
      booking.startAt.getTime() <= Date.now() ||
      !["CONFIRMED", "RESCHEDULED"].includes(booking.status)
    )
      throw new AppError(409, "Only upcoming manual bookings can be changed.");
    if (updatedAt && booking.updatedAt.toISOString() !== updatedAt)
      throw new AppError(
        409,
        "This booking changed. Refresh the calendar and try again.",
      );
    return booking;
  }

  async markInvitationSent(uid: string, updatedAt: string) {
    await this.withSlotLock(async (tx) => {
      const booking = await this.editableBooking(tx, uid, updatedAt);
      const payload = bookingPayload(booking);
      if (payload.invitationSentAt) return;
      await tx.booking.update({
        where: { id: booking.id },
        data: {
          rawPayload: {
            ...payload,
            invitationSentAt: new Date().toISOString(),
          },
        },
      });
    });
  }

  async rescheduleManual(
    uid: string,
    updatedAt: string,
    presenter: string,
    start: string,
  ) {
    const original = await this.editableBooking(this.db, uid, updatedAt);
    if (
      original.presenter === presenter &&
      original.startAt.toISOString() === start
    )
      throw new AppError(422, "Choose a different appointment time or host.");
    this.assertCandidate(start, presenter);
    await this.checkSlotAvailability(start, presenter);
    await this.withSlotLock(async (tx) => {
      const booking = await this.editableBooking(tx, uid, updatedAt);
      const reservation = await tx.calendarReservation.findUnique({
        where: { eventId: uid.slice("manual:".length) },
      });
      if (!reservation || reservation.status !== "CONFIRMED")
        throw new AppError(
          409,
          "This booking does not have an active reservation.",
        );
      this.assertCandidate(start, presenter);
      const startAt = new Date(start);
      const endAt = new Date(
        startAt.getTime() + this.rules.durationMinutes * 60_000,
      );
      await this.assertSlotAvailable(
        tx,
        presenter,
        startAt,
        endAt,
        reservation.id,
      );
      const eventAt = new Date();
      await tx.calendarReservation.update({
        where: { id: reservation.id },
        data: { presenter, startAt, endAt },
      });
      await tx.booking.update({
        where: { id: booking.id },
        data: {
          status: "RESCHEDULED",
          presenter,
          startAt,
          endAt,
          eventAt,
          rawPayload: {},
        },
      });
      if (booking.leadId) {
        await tx.lead.update({
          where: { id: booking.leadId },
          data: { assignedOwner: presenter },
        });
        await tx.outboxJob.createMany({
          data: ["CRM_UPDATE_BOOKING", "NOTIFY_TEAM", "NOTIFY_GUEST"].map(
            (type) => ({
              type,
              payload: {
                leadId: booking.leadId,
                bookingUid: uid,
                ...(type === "NOTIFY_GUEST"
                  ? { bookingEventAt: eventAt.toISOString() }
                  : {}),
              },
              idempotencyKey: `${type}:${uid}:reschedule:${eventAt.toISOString()}`,
            }),
          ),
        });
      }
    });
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
      let provider: "manual" | "google" = "google";
      if (!holdId) {
        this.assertCandidate(start, presenter);
        provider = await this.checkSlotAvailability(start, presenter);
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
        await this.assertSlotAvailable(tx, presenter, startAt, endAt, hold?.id);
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
            eventId: newEventId(provider),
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
    if (reservationProvider(reservation.eventId) === "manual") {
      if (reservation.status === "PENDING") {
        try {
          if (reservation.startAt.getTime() <= Date.now())
            throw new AppError(409, slotTaken);
          // A host can connect Google after the visitor starts a manual hold.
          await this.checkSlotAvailability(
            reservation.startAt.toISOString(),
            reservation.presenter,
          );
        } catch (error) {
          if (error instanceof AppError && error.status === 409) {
            await this.db.calendarReservation.update({
              where: { id: reservation.id },
              data: { status: "FAILED" },
            });
          }
          throw error;
        }
      }
      return this.persist(reservation, null, lead);
    }
    const google = this.google;
    const connections = await this.connections(reservation.presenter);
    const connection = connections.find(
      (c) => c.email === reservation.presenter,
    );
    if (!connection || !google)
      throw new AppError(
        503,
        "The assigned calendar needs attention. Please try again later.",
      );
    const host = {
      email: connection.email,
      token: await google.accessToken(connection.encryptedRefreshToken),
    };
    let event = await google.event(host.token, host.email, reservation.eventId);
    if (!event) {
      if (reservation.status === "CONFIRMED")
        throw new AppError(
          409,
          "This appointment has changed. Please contact the organizer.",
        );
      const busy = await google.busy(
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
        event = await google.create(host.token, host.email, {
          eventId: reservation.eventId,
          leadId: lead.id,
          topic: lead.interestedIn,
          start: reservation.startAt.toISOString(),
          end: reservation.endAt.toISOString(),
        });
      } catch (error) {
        if (error instanceof GoogleApiError && error.status === 409)
          event = await google.event(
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
    for (const waitMs of [750, 1500]) {
      if (
        event?.status !== "confirmed" ||
        event.extendedProperties?.private?.inviteWithMeet !== "true" ||
        reservation.status === "CONFIRMED" ||
        googleMeetingUrl(event) ||
        event.conferenceData?.createRequest?.status?.statusCode === "failure"
      )
        break;
      await delay(waitMs);
      event = await google.event(host.token, host.email, reservation.eventId);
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
        await google.inviteGuest(host.token, host.email, event, {
          email: lead.email,
          displayName: lead.fullName,
        });
    }
    return this.persist(reservation, event, lead);
  }
  private async persist(
    reservation: CalendarReservation,
    event: GoogleEvent | null,
    lead: { id: string; marketingConsent: boolean },
  ) {
    const provider = reservationProvider(reservation.eventId);
    const uid = `${provider}:${event?.id ?? reservation.eventId}`;
    const booking = await this.db.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${reservation.requestKey}))`;
      const existing = await tx.booking.findUnique({
        where: { calBookingUid: uid },
      });
      if (existing) return existing;
      const now = new Date();
      const booking = await tx.booking.create({
        data: {
          provider,
          calBookingUid: uid,
          leadId: lead.id,
          status: "CONFIRMED",
          startAt: event?.start?.dateTime
            ? new Date(event.start.dateTime)
            : reservation.startAt,
          endAt: event?.end?.dateTime
            ? new Date(event.end.dateTime)
            : reservation.endAt,
          timezone: BOOKING_TIMEZONE,
          presenter: reservation.presenter,
          meetingUrl: event ? googleMeetingUrl(event) : undefined,
          eventAt: now,
          rawPayload: event
            ? { id: event.id, htmlLink: event.htmlLink || "" }
            : {},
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
        "NOTIFY_GUEST",
        ...(lead.marketingConsent ? ["META_CAPI"] : []),
      ])
        await tx.outboxJob.upsert({
          where: { idempotencyKey: `${type}:${uid}` },
          create: {
            type,
            payload: {
              leadId: lead.id,
              bookingUid: uid,
              ...(type === "NOTIFY_GUEST"
                ? { bookingEventAt: booking.eventAt.toISOString() }
                : {}),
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
      provider: booking.provider,
      uid: booking.calBookingUid,
      startAt: booking.startAt.toISOString(),
      timezone: booking.timezone,
      presenter: booking.presenter,
      meetingUrl: booking.meetingUrl || undefined,
    };
  }
}
