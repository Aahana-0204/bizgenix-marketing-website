"use client";
import { useState } from "react";
import type { HostInput } from "@/shared/admin";
import { indiaDate } from "@/domain/scheduling";

const minutes = (clock: string) =>
  /^([01]\d|2[0-3]):[0-5]\d$/.test(clock)
    ? Number(clock.slice(0, 2)) * 60 + Number(clock.slice(3))
    : NaN;
const clock = (value: number) =>
  `${String(Math.floor(value / 60)).padStart(2, "0")}:${String(value % 60).padStart(2, "0")}`;

export default function HostSchedulePreview({ form }: { form: HostInput }) {
  const [today] = useState(() => indiaDate());
  const rules = form.availability,
    start = minutes(rules.workingHours.start),
    end = minutes(rules.workingHours.end);
  const days = Array.from({ length: 7 }, (_, offset) => {
    const date = new Date(Date.parse(`${today}T12:00:00Z`) + offset * 86400000);
    return {
      date: date.toISOString().slice(0, 10),
      weekday: date.getUTCDay(),
      label: new Intl.DateTimeFormat("en-IN", {
        timeZone: "UTC",
        weekday: "short",
      }).format(date),
      day: date.getUTCDate(),
    };
  });
  const valid =
    Number.isFinite(start) &&
    Number.isFinite(end) &&
    end > start &&
    rules.breaks.every(
      (range) =>
        Number.isFinite(minutes(range.start)) &&
        minutes(range.end) > minutes(range.start),
    );
  const rows = valid
    ? Array.from(
        { length: Math.floor((end - start) / rules.slotDuration) },
        (_, index) => start + index * rules.slotDuration,
      )
    : [];
  return (
    <aside
      className="admin-host-preview"
      id="admin-host-schedule-preview"
      aria-label="Host schedule preview"
    >
      <div className="admin-host-preview-heading">
        <h3>Live preview</h3>
        <span>Next 7 days · IST</span>
      </div>
      <p>
        {rules.slotDuration}-minute schedule windows. Changes to working days,
        hours, breaks and time off appear here immediately.
      </p>
      {!form.isActive && (
        <p className="admin-preview-inactive">
          Draft schedule. Inactive hosts do not offer booking slots.
        </p>
      )}
      {rows.length ? (
        <div
          className="admin-preview-table-wrap"
          tabIndex={0}
          role="region"
          aria-label="Schedule preview grid"
        >
          <table aria-label="Configured schedule for the next seven days">
            <thead>
              <tr>
                <th scope="col">IST</th>
                {days.map((day) => (
                  <th scope="col" key={day.date}>
                    {day.label}
                    <small>{day.day}</small>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((minute) => (
                <tr key={minute}>
                  <th scope="row">{clock(minute)}</th>
                  {days.map((day) => {
                    const from = Date.parse(
                        `${day.date}T${clock(minute)}:00+05:30`,
                      ),
                      to = from + rules.slotDuration * 60000;
                    const state = !rules.workingDays.includes(day.weekday)
                      ? "off"
                      : form.timeOff.some(
                            (range) =>
                              from < Date.parse(range.endUtc) &&
                              to > Date.parse(range.startUtc),
                          )
                        ? "leave"
                        : rules.breaks.some(
                              (range) =>
                                minute < minutes(range.end) &&
                                minute + rules.slotDuration >
                                  minutes(range.start),
                            )
                          ? "break"
                          : "work";
                    const label = {
                      off: "Off",
                      leave: "Leave",
                      break: "Break",
                      work: "Work",
                    }[state];
                    return (
                      <td key={day.date}>
                        <span
                          className={`admin-preview-cell ${state}`}
                          title={`${day.date} ${clock(minute)}–${clock(minute + rules.slotDuration)} IST: ${label}`}
                        >
                          {label}
                        </span>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="admin-preview-empty">
          Choose valid working hours and breaks to preview the schedule.
        </p>
      )}
      <div className="admin-preview-legend">
        <span>
          <i className="work" />
          Working window
        </span>
        <span>
          <i className="break" />
          Break
        </span>
        <span>
          <i className="leave" />
          Time off
        </span>
      </div>
      <p className="admin-preview-note">
        Rule preview only. Google busy times, buffers, minimum notice and
        booking horizon are checked when offering live slots.
      </p>
    </aside>
  );
}
