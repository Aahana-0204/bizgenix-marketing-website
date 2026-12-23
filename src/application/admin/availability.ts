import type { Connection } from "mongoose";
import { mongoModels, type HostRecord } from "@/infrastructure/mongodb/models";
import {
  SalesCalendar,
  type Busy,
} from "@/infrastructure/google/sales-calendar";
import { AdminError } from "./errors";
import { indiaDate } from "@/domain/scheduling";
import type { AdminSlot } from "@/shared/admin";

export function overlaps(
  start: number,
  end: number,
  otherStart: number,
  otherEnd: number,
) {
  return start < otherEnd && end > otherStart;
}
export function candidates(
  host: HostRecord,
  date: string,
  now = new Date(),
): { startUtc: string; endUtc: string }[] {
  const rules = host.availability;
  const day = Math.round(
    (Date.parse(`${date}T00:00:00Z`) -
      Date.parse(`${indiaDate(now)}T00:00:00Z`)) /
      86400000,
  );
  if (
    !host.isActive ||
    day < 0 ||
    day >= rules.maxDaysAhead ||
    !rules.workingDays.includes(new Date(`${date}T12:00:00Z`).getUTCDay())
  )
    return [];
  const minute = (clock: string) =>
    Number(clock.slice(0, 2)) * 60 + Number(clock.slice(3));
  const base = Date.parse(`${date}T00:00:00+05:30`);
  const result = [];
  for (
    let cursor = minute(rules.workingHours.start);
    cursor + rules.slotDuration <= minute(rules.workingHours.end);
    cursor += rules.slotDuration
  ) {
    const start = base + cursor * 60000,
      end = start + rules.slotDuration * 60000;
    if (start < now.getTime() + rules.minNoticeHours * 3600000) continue;
    if (
      rules.breaks.some((b) =>
        overlaps(
          cursor,
          cursor + rules.slotDuration,
          minute(b.start),
          minute(b.end),
        ),
      )
    )
      continue;
    if (
      (host.timeOff || []).some((t) =>
        overlaps(start, end, t.startUtc.getTime(), t.endUtc.getTime()),
      )
    )
      continue;
    result.push({
      startUtc: new Date(start).toISOString(),
      endUtc: new Date(end).toISOString(),
    });
  }
  return result;
}
export function free(start: string, end: string, busy: Busy[], buffer: number) {
  return busy.every(
    (b) =>
      !overlaps(
        Date.parse(start),
        Date.parse(end),
        Date.parse(b.start) - buffer * 60000,
        Date.parse(b.end) + buffer * 60000,
      ),
  );
}
export class AdminAvailability {
  constructor(
    private connection: Connection,
    private calendar: SalesCalendar,
  ) {}
  async list(
    from: string,
    to: string,
    hostId?: string,
    ignoreMeetingId?: string,
    fresh = false,
  ) {
    const days =
      (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) /
      86400000;
    if (!Number.isInteger(days) || days < 0 || days > 30)
      throw new AdminError(
        422,
        "INVALID_RANGE",
        "Choose a date range of at most 31 days.",
      );
    const { Host, Meeting, MeetingOperation } = mongoModels(this.connection);
    const hosts = await Host.find({
      isActive: true,
      ...(hostId ? { _id: hostId } : {}),
    }).lean();
    const slots: AdminSlot[] = [],
      bookedSlots: AdminSlot[] = [],
      issues: {
        hostId: string;
        hostName: string;
        code: string;
        message: string;
      }[] = [];
    const current = ignoreMeetingId
      ? await Meeting.findById(ignoreMeetingId)
      : null;
    for (const host of hosts) {
      const pad = host.availability.bufferMinutes * 60000;
      const rangeStart = new Date(Date.parse(`${from}T00:00:00+05:30`) - pad);
      const rangeEnd = new Date(
        Date.parse(`${to}T00:00:00+05:30`) + 86400000 + pad,
      );
      let busy: Busy[];
      try {
        busy = current?.googleEventId
          ? await this.calendar.busyExcluding(
              host.calendarId,
              rangeStart.toISOString(),
              rangeEnd.toISOString(),
              current.googleEventId,
            )
          : await this.calendar.busy(
              host.calendarId,
              rangeStart.toISOString(),
              rangeEnd.toISOString(),
              fresh,
            );
      } catch (error) {
        if (
          error instanceof AdminError &&
          error.code === "CALENDAR_NOT_SHARED"
        ) {
          issues.push({
            hostId: host._id,
            hostName: host.name,
            code: error.code,
            message: error.message,
          });
          continue;
        }
        throw error;
      }
      const held = await Meeting.find({
        hostId: host._id,
        status: { $in: ["pending", "confirmed"] },
        _id: { $ne: ignoreMeetingId || "" },
        startUtc: { $lt: rangeEnd },
        endUtc: { $gt: rangeStart },
      }).lean();
      const operations = await MeetingOperation.find({
        targetHostId: host._id,
        action: { $in: ["create", "update"] },
        _id: { $ne: ignoreMeetingId || "" },
        startUtc: { $lt: rangeEnd },
        endUtc: { $gt: rangeStart },
      }).lean();
      busy.push(
        ...[...held, ...operations].map((m) => ({
          start: m.startUtc.toISOString(),
          end: m.endUtc.toISOString(),
        })),
      );
      for (let day = 0; day <= days; day++) {
        const date = new Date(Date.parse(`${from}T12:00:00Z`) + day * 86400000)
          .toISOString()
          .slice(0, 10);
        for (const slot of candidates(host, date))
          if (
            free(
              slot.startUtc,
              slot.endUtc,
              busy,
              host.availability.bufferMinutes,
            )
          )
            slots.push({ ...slot, hostId: host._id, hostName: host.name });
          else
            bookedSlots.push({
              ...slot,
              hostId: host._id,
              hostName: host.name,
            });
      }
    }
    slots.sort(
      (a, b) =>
        a.startUtc.localeCompare(b.startUtc) ||
        a.hostName.localeCompare(b.hostName),
    );
    return { slots, bookedSlots, issues, timezone: "Asia/Kolkata" };
  }
}
