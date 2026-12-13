import type { Connection } from "mongoose";
import type { HostInput } from "@/shared/admin";
import { mongoModels } from "@/infrastructure/mongodb/models";
import type { SalesCalendar } from "@/infrastructure/google/sales-calendar";
import { AdminError } from "./errors";

export class AdminHosts {
  constructor(
    private connection: Connection,
    private calendar: SalesCalendar,
  ) {}

  async testCalendar(calendarId: string) {
    const start = new Date();
    await this.calendar.busy(
      calendarId,
      start.toISOString(),
      new Date(start.getTime() + 86400000).toISOString(),
      true,
    );
    return {
      ok: true,
      calendarId,
      message: "Sales account can read this calendar's availability.",
    };
  }

  async save(input: HostInput, id?: string) {
    const { Host, MeetingOperation } = mongoModels(this.connection);
    const previous = id
      ? await Host.findOne({ _id: id, deletedAt: null })
      : null;
    if (id && !previous)
      throw new AdminError(
        404,
        "HOST_NOT_FOUND",
        "Host not found. Restore a deleted host before editing it.",
      );
    // Validate the complete schedule before making a provider request.
    await new Host(input).validate();
    const needsAccess =
      input.isActive &&
      (!previous ||
        !previous.isActive ||
        previous.calendarId !== input.calendarId);
    if (needsAccess) await this.testCalendar(input.calendarId);
    if (!id) return Host.create(input);

    const session = await this.connection.startSession();
    try {
      return await session.withTransaction(async () => {
        const host = await Host.findOne({ _id: id, deletedAt: null }).session(
          session,
        );
        if (!host)
          throw new AdminError(404, "HOST_NOT_FOUND", "Host not found.");
        if (
          input.isActive &&
          (!host.isActive || host.calendarId !== input.calendarId) &&
          !needsAccess
        )
          throw new AdminError(
            409,
            "HOST_CHANGED",
            "This host changed. Refresh and test calendar access again.",
          );
        host.set(input);
        host.bookingRevision += 1;
        if (
          await MeetingOperation.exists({ targetHostId: id }).session(session)
        )
          throw new AdminError(
            409,
            "OPERATION_PENDING",
            "Wait for pending calendar changes before editing this host.",
          );
        return host.save({ session });
      });
    } finally {
      await session.endSession();
    }
  }

  async remove(id: string, restore = false) {
    const { Host, MeetingOperation } = mongoModels(this.connection);
    const session = await this.connection.startSession();
    try {
      return await session.withTransaction(async () => {
        const host = await Host.findById(id).session(session);
        if (!host)
          throw new AdminError(404, "HOST_NOT_FOUND", "Host not found.");
        // Repeated requests preserve the first deletion timestamp and do not
        // deactivate a host that was already restored and then reactivated.
        if (restore ? !host.deletedAt : Boolean(host.deletedAt)) return host;
        host.isActive = false;
        host.deletedAt = restore ? null : new Date();
        host.bookingRevision += 1;
        if (
          await MeetingOperation.exists({ targetHostId: id }).session(session)
        )
          throw new AdminError(
            409,
            "OPERATION_PENDING",
            "Wait for pending calendar changes before removing or restoring this host.",
          );
        return host.save({ session });
      });
    } finally {
      await session.endSession();
    }
  }
}
