import { meetingTitle } from "@/shared/meeting-title";
import { randomUUID } from "node:crypto";
import type { Connection } from "mongoose";
import { mongoModels } from "@/infrastructure/mongodb/models";
import {
  SalesCalendar,
  clearSalesBusyCache,
  deterministicEventId,
  type SalesEvent,
} from "@/infrastructure/google/sales-calendar";
import { AdminAvailability, candidates } from "./availability";
import { AdminError } from "./errors";
import { indiaDate } from "@/domain/scheduling";
import type { z } from "zod";
import type { meetingInput, updateMeetingInput } from "@/shared/admin";

export class AdminMeetings {
  constructor(
    private connection: Connection,
    private calendar: SalesCalendar,
  ) {}
  async create(input: z.infer<typeof meetingInput>) {
    const { Meeting, Lead } = mongoModels(this.connection);
    const previous = await Meeting.findOne({
      requestKey: `admin:${input.requestKey}`,
    });
    if (previous) {
      if (
        previous.status === "failed" &&
        !(await mongoModels(this.connection).MeetingOperation.exists({
          _id: previous._id,
        }))
      ) {
        await this.prepareCreate(
          previous._id,
          "create",
          input.hostId,
          input.startUtc,
          input.notes,
          input.leadId,
          `admin:${input.requestKey}`,
        );
      }
      return this.resume(previous._id);
    }
    if (!(await Lead.exists({ _id: input.leadId })))
      throw new AdminError(404, "LEAD_NOT_FOUND", "Choose an existing lead.");
    const id = randomUUID();
    await this.prepareCreate(
      id,
      "create",
      input.hostId,
      input.startUtc,
      input.notes,
      input.leadId,
      `admin:${input.requestKey}`,
    );
    return this.resume(id);
  }
  private async prepareCreate(
    id: string,
    action: "create",
    hostId: string,
    start: string,
    notes: string,
    leadId: string,
    requestKey: string,
  ) {
    try {
      await this.prepare(id, action, hostId, start, notes, leadId, requestKey);
    } catch (error) {
      if (
        error instanceof AdminError &&
        [
          "GOOGLE_UNAVAILABLE",
          "CALENDAR_NOT_CONNECTED",
          "CALENDAR_NOT_SHARED",
          "RATE_LIMITED",
        ].includes(error.code)
      ) {
        // No mutation/hold was created: retain a failed attempt for auditing.
        const { Host, Meeting } = mongoModels(this.connection);
        const host = await Host.findById(hostId);
        if (host) {
          const saved = await Meeting.findOneAndUpdate(
            { requestKey },
            {
              $setOnInsert: {
                _id: id,
                leadId,
                hostId,
                requestKey,
                startUtc: new Date(start),
                endUtc: new Date(
                  Date.parse(start) + host.availability.slotDuration * 60000,
                ),
                notes,
                status: "failed",
                failureCode: error.code,
              },
            },
            { upsert: true, runValidators: true, returnDocument: "after" },
          );
          error.bookingPending = saved?.status === "pending";
        }
      }
      throw error;
    }
  }
  async update(id: string, input: z.infer<typeof updateMeetingInput>) {
    const { Meeting, MeetingOperation } = mongoModels(this.connection);
    const current = await Meeting.findOne({ _id: id, deletedAt: null });
    if (!current)
      throw new AdminError(404, "MEETING_NOT_FOUND", "Meeting not found.");
    if (await MeetingOperation.exists({ _id: id }))
      throw new AdminError(
        409,
        "OPERATION_PENDING",
        "Retry the pending calendar operation before making another change.",
        true,
      );
    if (input.action !== "delete" && current.status !== "confirmed")
      throw new AdminError(
        409,
        "INVALID_STATUS",
        "Only confirmed meetings can be edited or cancelled.",
      );
    await this.prepare(
      id,
      input.action,
      input.hostId || current.hostId,
      input.startUtc || current.startUtc.toISOString(),
      input.notes ?? current.notes,
    );
    return this.resume(id);
  }
  private async prepare(
    id: string,
    action: "create" | "update" | "cancel" | "delete",
    hostId: string,
    start: string,
    notes: string,
    leadId?: string,
    requestKey?: string,
  ) {
    const { Host, Meeting, MeetingOperation } = mongoModels(this.connection);
    const old =
      action === "create" ? null : await Meeting.findById(id).orFail();
    const relocating =
      action === "create" ||
      (action === "update" &&
        (old?.hostId !== hostId || old?.startUtc.toISOString() !== start));
    let end = old?.endUtc || new Date(start);
    if (relocating) {
      const date = indiaDate(new Date(start));
      const availability = await new AdminAvailability(
        this.connection,
        this.calendar,
      ).list(date, date, hostId, old?._id, true);
      const slot = availability.slots.find((s) => s.startUtc === start);
      if (!slot) {
        if (availability.issues[0])
          throw new AdminError(
            422,
            availability.issues[0].code,
            availability.issues[0].message,
          );
        throw new AdminError(
          409,
          "SLOT_TAKEN",
          "That time is unavailable. Choose another slot.",
        );
      }
      end = new Date(slot.endUtc);
    }
    const session = await this.connection.startSession();
    try {
      await session.withTransaction(async () => {
        // Touch both host documents in a stable order. Concurrent transactions
        // allocating overlapping intervals must conflict and retry their reads.
        for (const key of [
          ...new Set([hostId, ...(old ? [old.hostId] : [])]),
        ].sort())
          await Host.updateOne(
            { _id: key },
            { $inc: { bookingRevision: 1 } },
            { session },
          );
        if (action !== "create") {
          const latest = await Meeting.findById(id).session(session);
          if (
            !latest ||
            latest.updatedAt.getTime() !== old!.updatedAt.getTime()
          )
            throw new AdminError(
              409,
              "MEETING_CHANGED",
              "This meeting changed. Refresh and try again.",
            );
        }
        if (relocating) {
          const host = await Host.findOne({
            _id: hostId,
            isActive: true,
          }).session(session);
          if (
            !host ||
            !candidates(host.toObject(), indiaDate(new Date(start))).some(
              (s) => s.startUtc === start && s.endUtc === end.toISOString(),
            )
          )
            throw new AdminError(
              409,
              "SLOT_TAKEN",
              "The host's availability changed. Choose another slot.",
            );
          const pad = host.availability.bufferMinutes * 60000;
          const bounds = {
            startUtc: { $lt: new Date(end.getTime() + pad) },
            endUtc: { $gt: new Date(Date.parse(start) - pad) },
            _id: { $ne: id },
          };
          const conflict = await Meeting.exists({
            ...bounds,
            hostId,
            status: { $in: ["pending", "confirmed"] },
          }).session(session);
          const held = await MeetingOperation.exists({
            ...bounds,
            targetHostId: hostId,
            action: { $in: ["create", "update"] },
          }).session(session);
          if (conflict || held)
            throw new AdminError(
              409,
              "SLOT_TAKEN",
              "That time was just taken. Choose another slot.",
            );
        }
        if (action === "create") {
          const data = {
            leadId,
            hostId,
            requestKey,
            startUtc: new Date(start),
            endUtc: end,
            status: "pending" as const,
            notes,
            googleEventId: deterministicEventId(id),
            failureCode: null,
          };
          const failed = await Meeting.findOne({
            _id: id,
            status: "failed",
          }).session(session);
          if (failed)
            await Meeting.updateOne(
              { _id: id, status: "failed" },
              { $set: data },
              { session, runValidators: true },
            );
          else await Meeting.create([{ _id: id, ...data }], { session });
        }
        await MeetingOperation.create(
          [
            {
              _id: id,
              action,
              targetHostId: hostId,
              startUtc: new Date(start),
              endUtc: end,
              notes,
              writeState: "not_started",
            },
          ],
          { session },
        );
      });
    } catch (e) {
      if ((e as { code?: number }).code === 11000)
        throw new AdminError(
          409,
          "SLOT_TAKEN",
          "This slot or meeting is already being processed.",
        );
      throw e;
    } finally {
      await session.endSession();
    }
  }
  async resume(id: string) {
    const { Meeting, MeetingOperation, Lead, Host, OutboxJob } = mongoModels(
      this.connection,
    );
    const leaseToken = randomUUID(),
      now = new Date();
    const operation = await MeetingOperation.findOneAndUpdate(
      {
        _id: id,
        $or: [{ leaseExpiresAt: null }, { leaseExpiresAt: { $lt: now } }],
      },
      {
        $set: { leaseToken, leaseExpiresAt: new Date(now.getTime() + 120000) },
      },
      { returnDocument: "after" },
    );
    if (!operation) {
      if (await MeetingOperation.exists({ _id: id }))
        throw new AdminError(
          423,
          "OPERATION_PENDING",
          "This meeting is being updated. Wait a moment and retry.",
          true,
        );
      return Meeting.findOne({ _id: id, deletedAt: null });
    }
    // A reconnect error says nothing about an earlier mutation's outcome.
    // Older operations lack the marker and are conservatively treated as unknown.
    let unverifiedWrite = operation.writeState !== "not_started";
    const mutate = async <T>(run: () => Promise<T>): Promise<T> => {
      const previousUnverified = unverifiedWrite;
      const owned = await MeetingOperation.updateOne(
        { _id: id, leaseToken },
        { $set: { writeState: "unknown" } },
      );
      if (!owned.matchedCount)
        throw new AdminError(
          409,
          "OPERATION_PENDING",
          "Retry the saved calendar operation.",
          true,
        );
      unverifiedWrite = true;
      try {
        return await run();
      } catch (error) {
        if (
          !previousUnverified &&
          error instanceof AdminError &&
          error.writeNotCommitted
        )
          unverifiedWrite = false;
        throw error;
      }
    };
    try {
      const meeting = await Meeting.findById(id).orFail(),
        lead = await Lead.findById(meeting.leadId).orFail(),
        host = await Host.findById(operation.targetHostId).orFail();
      let event: SalesEvent | null = null;
      if (operation.action === "delete") {
        if (meeting.googleEventId)
          await mutate(() => this.calendar.remove(meeting.googleEventId!));
      } else if (operation.action === "cancel") {
        if (meeting.googleEventId) {
          const existing = await this.calendar.event(meeting.googleEventId);
          if (existing && existing.status !== "cancelled")
            await mutate(() =>
              this.calendar.patch(meeting.googleEventId!, {
                status: "cancelled",
              }),
            );
        }
      } else {
        const body = {
          summary: meetingTitle(
            lead.companyName,
            operation.startUtc.toISOString(),
          ),
          description: `Live CRM walkthrough for ${lead.fullName} at ${lead.companyName}.\nLead reference: ${lead._id}\n\n${operation.notes}`,
          start: {
            dateTime: operation.startUtc.toISOString(),
            timeZone: "Asia/Kolkata",
          },
          end: {
            dateTime: operation.endUtc.toISOString(),
            timeZone: "Asia/Kolkata",
          },
          attendees: [
            { email: lead.email, displayName: lead.fullName },
            { email: host.email, displayName: host.name },
          ],
          extendedProperties: {
            private: {
              leadId: lead._id,
              meetingId: id,
              source: "bizgenix-website",
            },
          },
          transparency: "opaque",
          guestsCanModify: false,
          guestsCanInviteOthers: false,
        };
        if (operation.action === "create") {
          event = await this.calendar.event(deterministicEventId(id));
          if (event) unverifiedWrite = true;
          if (!event)
            event = await mutate(() => this.calendar.create(id, body));
        } else {
          if (!meeting.googleEventId)
            throw new AdminError(
              409,
              "EVENT_NOT_FOUND",
              "This meeting has no Google event to update.",
            );
          // PATCH preserves event ID and conference data; never delete/recreate.
          event = await mutate(() =>
            this.calendar.patch(meeting.googleEventId!, body),
          );
        }
        if (
          !event ||
          event.status !== "confirmed" ||
          !event.start?.dateTime ||
          !event.end?.dateTime ||
          Date.parse(event.start.dateTime) !== operation.startUtc.getTime() ||
          Date.parse(event.end.dateTime) !== operation.endUtc.getTime()
        )
          throw new AdminError(
            503,
            "GOOGLE_UNAVAILABLE",
            "The calendar result needs verification. Retry this saved operation.",
            true,
          );
        if (operation.action === "create" && !event.hangoutLink)
          throw new AdminError(
            503,
            "MEET_LINK_PENDING",
            "Google is preparing the Meet link. Retry this booking to finish confirmation.",
            true,
          );
        if (
          event.extendedProperties?.private?.meetingId !== id ||
          event.extendedProperties?.private?.leadId !== lead._id
        )
          throw new AdminError(
            503,
            "EVENT_VERIFICATION_FAILED",
            "The Google event identity needs verification. Retry this saved operation.",
            true,
          );
      }
      const session = await this.connection.startSession();
      try {
        await session.withTransaction(async () => {
          const owned = await MeetingOperation.findOne({
            _id: id,
            leaseToken,
          }).session(session);
          if (!owned)
            throw new AdminError(
              409,
              "OPERATION_PENDING",
              "The calendar operation must be checked again.",
              true,
            );
          const cancelled = ["cancel", "delete"].includes(operation.action);
          await Meeting.updateOne(
            { _id: id },
            {
              $set: {
                hostId: operation.targetHostId,
                startUtc: operation.startUtc,
                endUtc: operation.endUtc,
                notes: operation.notes,
                status: cancelled ? "cancelled" : "confirmed",
                deletedAt: operation.action === "delete" ? new Date() : null,
                recoveryRequired: false,
                failureCode: null,
                ...(event
                  ? {
                      googleEventId: event.id,
                      meetLink: event.hangoutLink || meeting.meetLink,
                    }
                  : {}),
              },
            },
            { session, runValidators: true },
          );
          const active = await Meeting.findOne({
            leadId: lead._id,
            status: "confirmed",
            deletedAt: null,
          })
            .sort({ createdAt: -1 })
            .session(session);
          await Lead.updateOne(
            { _id: lead._id },
            {
              $set: {
                status: active ? "BOOKED" : "CANCELLED",
                assignedHostId: active?.hostId || null,
                assignedOwner: active
                  ? (await Host.findById(active.hostId).session(session))
                      ?.email || null
                  : null,
              },
            },
            { session },
          );
          for (const type of [
            "CRM_UPDATE_BOOKING",
            "NOTIFY_TEAM",
            ...(operation.action === "create" && lead.marketingConsent
              ? ["META_CAPI"]
              : []),
          ])
            await OutboxJob.updateOne(
              {
                idempotencyKey: `admin:${type}:${id}:${operation.createdAt.toISOString()}`,
              },
              {
                $setOnInsert: {
                  type,
                  payload: {
                    leadId: lead._id,
                    meetingId: id,
                    bookingUid: `google:${meeting.googleEventId}`,
                  },
                },
              },
              { upsert: true, session },
            );
          await MeetingOperation.deleteOne(
            { _id: id, leaseToken },
            { session },
          );
        });
      } finally {
        await session.endSession();
      }
      clearSalesBusyCache();
      return Meeting.findById(id);
    } catch (e) {
      // Preserve durable holds on timeouts, server errors and database failures.
      // A retry reuses the deterministic event ID or PATCHes the same event.
      const definitive = e instanceof AdminError && !unverifiedWrite;
      if (e instanceof AdminError) e.bookingPending = !definitive;
      if (definitive) {
        if (operation.action === "create")
          await Meeting.updateOne(
            { _id: id },
            {
              $set: {
                status: "failed",
                failureCode: e.code,
                recoveryRequired: false,
              },
            },
          );
        await MeetingOperation.deleteOne({ _id: id, leaseToken });
      } else
        await Meeting.updateOne(
          { _id: id },
          {
            $set: {
              recoveryRequired: true,
              failureCode:
                e instanceof AdminError ? e.code : "OPERATION_UNVERIFIED",
            },
          },
        );
      throw e;
    } finally {
      await MeetingOperation.updateOne(
        { _id: id, leaseToken },
        { $set: { leaseToken: null, leaseExpiresAt: null } },
      );
    }
  }
}
