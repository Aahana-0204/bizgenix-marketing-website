"use client";
import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, RefreshCw, Clock3 } from "lucide-react";
import type { AdminHost, AdminSlot } from "@/shared/admin";
import { adminApi } from "./api";
import { indiaDate } from "@/domain/scheduling";

const utcDay = (date: string) => new Date(date + "T12:00:00Z");
const addDays = (date: string, days: number) =>
  new Date(utcDay(date).getTime() + days * 86400000).toISOString().slice(0, 10);
const dayLabel = (date: string) =>
  new Intl.DateTimeFormat("en-IN", {
    timeZone: "UTC",
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(utcDay(date));
const timeLabel = (date: string) =>
  new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(date));

export default function AvailabilityPicker({
  hosts,
  hostId,
  onHostChange,
  meetingId,
  selected,
  onSelect,
  initialDate,
  refreshKey = 0,
}: {
  hosts: AdminHost[];
  hostId: string;
  onHostChange: (id: string) => void;
  meetingId?: string;
  selected: AdminSlot | null;
  onSelect: (slot: AdminSlot | null) => void;
  initialDate?: string;
  refreshKey?: number;
}) {
  const today = indiaDate();
  const [date, setDate] = useState(() =>
      initialDate && initialDate >= today ? initialDate : today,
    ),
    [month, setMonth] = useState(() =>
      (initialDate && initialDate >= today ? initialDate : today).slice(0, 7),
    ),
    [slots, setSlots] = useState<AdminSlot[]>([]),
    [error, setError] = useState(""),
    [loading, setLoading] = useState(true),
    [retry, setRetry] = useState(0),
    [loadedRefresh, setLoadedRefresh] = useState(refreshKey);
  const checking = loading || loadedRefresh !== refreshKey;
  const activeHosts = hosts.filter(
    (host) =>
      host.isActive && !host.deletedAt && (!hostId || host._id === hostId),
  );
  const maxDays = Math.max(
    1,
    ...activeHosts.map((host) => host.availability.maxDaysAhead),
  );
  const maxDate = addDays(today, maxDays - 1);
  useEffect(() => {
    const controller = new AbortController();
    const query = new URLSearchParams({
      from: date,
      to: date,
      ...(hostId ? { hostId } : {}),
      ...(meetingId ? { meetingId } : {}),
    });
    adminApi<{
      slots: AdminSlot[];
      issues: { hostName?: string; code?: string; message: string }[];
    }>("availability?" + query, { signal: controller.signal })
      .then((data) => {
        if (controller.signal.aborted) return;
        setSlots(data.slots);
        setError(
          data.issues
            .map((issue) =>
              [
                issue.hostName,
                issue.message,
                issue.code ? "[" + issue.code + "]" : "",
              ]
                .filter(Boolean)
                .join(" · "),
            )
            .join(" "),
        );
        setLoading(false);
        setLoadedRefresh(refreshKey);
      })
      .catch((failure) => {
        if (controller.signal.aborted) return;
        setError(failure.message);
        setSlots([]);
        setLoading(false);
        setLoadedRefresh(refreshKey);
      });
    return () => controller.abort();
  }, [date, hostId, meetingId, retry, refreshKey]);
  function chooseDate(value: string) {
    if (!value || value === date || value < today || value > maxDate) return;
    setDate(value);
    setMonth(value.slice(0, 7));
    onSelect(null);
    setLoading(true);
    setSlots([]);
    setError("");
  }
  function changeMonth(offset: number) {
    const first = utcDay(month + "-01");
    first.setUTCMonth(first.getUTCMonth() + offset);
    setMonth(first.toISOString().slice(0, 7));
  }
  const first = utcDay(month + "-01"),
    count = new Date(
      Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0),
    ).getUTCDate(),
    offset = (first.getUTCDay() + 6) % 7;
  const groups = Array.from(new Set(slots.map((slot) => slot.hostId))).map(
    (id) => ({
      id,
      name: slots.find((slot) => slot.hostId === id)!.hostName,
      slots: slots.filter((slot) => slot.hostId === id),
    }),
  );
  return (
    <section
      className="admin-availability-picker"
      aria-label="Choose an available meeting time"
    >
      <div className="admin-availability-toolbar">
        <label>
          Host
          <select
            value={hostId}
            onChange={(event) => {
              onSelect(null);
              setLoading(true);
              setSlots([]);
              setError("");
              onHostChange(event.target.value);
            }}
          >
            <option value="">All active hosts</option>
            {hosts
              .filter((host) => host.isActive && !host.deletedAt)
              .map((host) => (
                <option value={host._id} key={host._id}>
                  {host.name}
                </option>
              ))}
          </select>
        </label>
        <label>
          Date · IST
          <input
            type="date"
            min={today}
            max={maxDate}
            value={date}
            required
            onChange={(event) => chooseDate(event.target.value)}
          />
        </label>
      </div>
      {error && (
        <p className="admin-error" role="alert">
          {error}
        </p>
      )}
      <div className="admin-availability-columns">
        <section
          className="admin-month-calendar"
          aria-label="Meeting date calendar"
        >
          <div className="admin-month-heading">
            <strong>
              {new Intl.DateTimeFormat("en-IN", {
                timeZone: "UTC",
                month: "long",
                year: "numeric",
              }).format(first)}
            </strong>
            <div>
              <button
                type="button"
                aria-label="Previous month"
                disabled={month <= today.slice(0, 7)}
                onClick={() => changeMonth(-1)}
              >
                <ChevronLeft size={17} aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label="Next month"
                disabled={month >= maxDate.slice(0, 7)}
                onClick={() => changeMonth(1)}
              >
                <ChevronRight size={17} aria-hidden="true" />
              </button>
            </div>
          </div>
          <div className="admin-calendar-weekdays" aria-hidden="true">
            {["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"].map((day) => (
              <span key={day}>{day}</span>
            ))}
          </div>
          <div
            className="admin-calendar-days"
            role="group"
            aria-label="Select meeting date"
          >
            {Array.from({ length: offset }, (_, index) => (
              <span key={"blank-" + index} />
            ))}
            {Array.from({ length: count }, (_, index) => {
              const value = month + "-" + String(index + 1).padStart(2, "0");
              const eligible =
                value >= today &&
                value <= maxDate &&
                activeHosts.some(
                  (host) =>
                    host.availability.workingDays.includes(
                      utcDay(value).getUTCDay(),
                    ) && value < addDays(today, host.availability.maxDaysAhead),
                );
              return (
                <button
                  type="button"
                  key={value}
                  aria-label={dayLabel(value)}
                  aria-pressed={date === value}
                  aria-current={value === today ? "date" : undefined}
                  disabled={!eligible}
                  onClick={() => chooseDate(value)}
                >
                  {index + 1}
                </button>
              );
            })}
          </div>
          <p className="admin-calendar-help">
            Select a date to check live availability. All times use Asia/Kolkata
            (IST).
          </p>
        </section>
        <section
          className="admin-host-availability"
          aria-label="Available host times"
          aria-busy={checking}
        >
          <div className="admin-slot-day">
            <h3>
              {new Intl.DateTimeFormat("en-IN", {
                timeZone: "UTC",
                weekday: "short",
                day: "numeric",
                month: "short",
              }).format(utcDay(date))}
            </h3>
            <span>
              <Clock3 size={13} aria-hidden="true" /> IST
            </span>
          </div>
          {checking ? (
            <p role="status" className="admin-availability-empty">
              Checking calendar availability…
            </p>
          ) : (
            <>
              {groups.map((group) => (
                <section
                  className="admin-host-slot-group"
                  key={group.id}
                  aria-label={group.name + " available times"}
                >
                  <h4>
                    <span className="admin-host-avatar" aria-hidden="true">
                      {group.name.slice(0, 2).toUpperCase()}
                    </span>
                    {group.name}
                    <small>
                      {Math.round(
                        (Date.parse(group.slots[0].endUtc) -
                          Date.parse(group.slots[0].startUtc)) /
                          60000,
                      )}{" "}
                      min
                    </small>
                  </h4>
                  <div className="admin-host-slot-grid">
                    {group.slots.map((slot) => (
                      <button
                        type="button"
                        className="admin-slot"
                        key={slot.startUtc}
                        aria-label={
                          timeLabel(slot.startUtc) +
                          " IST with " +
                          slot.hostName
                        }
                        aria-pressed={
                          selected?.hostId === slot.hostId &&
                          selected.startUtc === slot.startUtc
                        }
                        onClick={() => onSelect(slot)}
                      >
                        {timeLabel(slot.startUtc)}
                      </button>
                    ))}
                  </div>
                </section>
              ))}
              {!slots.length && (
                <p className="admin-availability-empty">
                  {error
                    ? "Available times could not be verified. Resolve the calendar error and refresh."
                    : "No available slots. Choose another date."}
                </p>
              )}
            </>
          )}
          <button
            className="admin-link admin-refresh-slots"
            type="button"
            disabled={checking}
            onClick={() => {
              onSelect(null);
              setLoading(true);
              setSlots([]);
              setError("");
              setRetry((value) => value + 1);
            }}
          >
            <RefreshCw size={13} aria-hidden="true" />
            Refresh available times
          </button>
        </section>
      </div>
    </section>
  );
}
