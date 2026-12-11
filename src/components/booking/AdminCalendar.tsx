"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { GoogleScheduling } from "@/application/GoogleScheduling";
import { indiaDate } from "@/domain/scheduling";
import BookingDatePicker, { bookingTimeRange } from "./BookingDatePicker";

type Schedule = Awaited<ReturnType<GoogleScheduling["adminCalendar"]>>;
type Booking = Schedule["bookings"][number];

export default function AdminCalendar({
  hosts,
  duration,
}: {
  hosts: { email: string; name: string }[];
  duration: number;
}) {
  const [key, setKey] = useState("");
  const [authorization, setAuthorization] = useState("");
  const [date, setDate] = useState(() => indiaDate());
  const [month, setMonth] = useState(() => date.slice(0, 7));
  const [presenter, setPresenter] = useState(hosts[0].email);
  const [editing, setEditing] = useState<{
    booking: Booking;
    presenter: string;
  } | null>(null);
  const [draft, setDraft] = useState("");
  const [saving, setSaving] = useState(false);
  const [revision, setRevision] = useState(0);
  const [loaded, setLoaded] = useState<{
    query: string;
    revision: number;
    month: string;
    presenter: string;
    data: Schedule;
  } | null>(null);
  const [failed, setFailed] = useState<{
    query: string;
    revision: number;
    message: string;
  } | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const query = new URLSearchParams({
    date,
    month,
    presenter,
    ...(editing ? { editingUid: editing.booking.uid } : {}),
  }).toString();
  const schedule =
    loaded?.query === query && loaded.revision === revision
      ? loaded.data
      : null;
  const loadError =
    failed?.query === query && failed.revision === revision
      ? failed.message
      : "";

  useEffect(() => {
    if (!authorization) return;
    const controller = new AbortController();
    fetch(`/api/admin/calendar?${query}`, {
      headers: { Authorization: `Bearer ${authorization}` },
      cache: "no-store",
      signal: controller.signal,
    })
      .then(async (response) => {
        const data = await response.json();
        if (controller.signal.aborted) return;
        if (response.status === 401) {
          setAuthorization("");
          setError(data.error || "Enter the booking admin key.");
          return;
        }
        if (!response.ok) throw new Error(data.error);
        setLoaded({ query, revision, month, presenter, data });
      })
      .catch((cause: unknown) => {
        if (!controller.signal.aborted)
          setFailed({
            query,
            revision,
            message:
              cause instanceof Error
                ? cause.message
                : "Couldn’t load the calendar.",
          });
      });
    return () => controller.abort();
  }, [authorization, query, revision, month, presenter]);

  async function updateBooking(booking: Booking, startAt?: string) {
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/admin/calendar", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${authorization}`,
        },
        body: JSON.stringify({
          uid: booking.uid,
          updatedAt: booking.updatedAt,
          ...(startAt
            ? { action: "reschedule", startAt, presenter }
            : { action: "markInvitationSent" }),
        }),
      });
      const data = await response.json();
      if (response.status === 401) {
        setAuthorization("");
        setLoaded(null);
      }
      if (!response.ok) throw new Error(data.error);
      if (startAt) {
        setEditing(null);
        setDraft("");
        setNotice("Booking moved. Send the guest an updated invitation.");
      } else {
        setNotice("Invitation marked as sent.");
      }
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Couldn’t update the booking.",
      );
    } finally {
      setSaving(false);
      setRevision((value) => value + 1);
    }
  }

  const slots = schedule?.slots.filter(
    ({ startAt }) =>
      !editing ||
      editing.presenter !== presenter ||
      editing.booking.startAt !== startAt,
  );

  return (
    <main className="calendar-setup admin-calendar">
      <div className="calendar-setup-card">
        <div className="admin-calendar-nav">
          <Link href="/calendar/setup" className="text-button">
            Calendar setup
          </Link>
          {authorization && (
            <button
              type="button"
              className="text-button"
              disabled={saving}
              onClick={() => {
                setAuthorization("");
                setLoaded(null);
                setFailed(null);
                setEditing(null);
                setDraft("");
                setNotice("");
                setError("");
              }}
            >
              Lock calendar
            </button>
          )}
        </div>
        <h1>Demo calendar</h1>
        {!authorization ? (
          <form
            onSubmit={(event) => {
              event.preventDefault();
              setError("");
              setAuthorization(key);
              setKey("");
              setRevision((value) => value + 1);
            }}
          >
            <label className="field">
              Booking admin key
              <input
                type="password"
                required
                autoComplete="off"
                value={key}
                onChange={(event) => setKey(event.target.value)}
              />
            </label>
            <button className="button" disabled={!key}>
              Unlock demo calendar
            </button>
          </form>
        ) : (
          <>
            <label className="field admin-calendar-host">
              Host
              <select
                value={presenter}
                disabled={saving}
                onChange={(event) => {
                  setPresenter(event.target.value);
                  setDraft("");
                }}
              >
                {hosts.map(({ email, name }) => (
                  <option key={email} value={email}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
            {editing && (
              <div className="admin-reschedule form-alert info">
                <span>
                  Rescheduling {editing.booking.lead?.fullName || "this demo"}.
                  Choose a host, date and open time.
                </span>
                <button
                  type="button"
                  className="text-button"
                  disabled={saving}
                  onClick={() => {
                    setPresenter(editing.presenter);
                    const originalDate = indiaDate(
                      new Date(editing.booking.startAt),
                    );
                    setDate(originalDate);
                    setMonth(originalDate.slice(0, 7));
                    setEditing(null);
                    setDraft("");
                    setError("");
                  }}
                >
                  Cancel reschedule
                </button>
              </div>
            )}
            <div className="calendar-booking-layout">
              <BookingDatePicker
                date={date}
                month={month}
                bookedDates={
                  loaded?.month === month && loaded.presenter === presenter
                    ? loaded.data.bookedDates
                    : undefined
                }
                disabled={saving}
                onDateChange={(value) => {
                  setDate(value);
                  setDraft("");
                }}
                onMonthChange={setMonth}
              />
              <section className="calendar-times" aria-label="Day schedule">
                <h2>
                  {new Intl.DateTimeFormat("en-IN", {
                    dateStyle: "full",
                    timeZone: "Asia/Kolkata",
                  }).format(new Date(`${date}T12:00:00+05:30`))}
                </h2>
                {loadError ? (
                  <>
                    <p role="alert">{loadError}</p>
                    <button
                      type="button"
                      className="text-button"
                      onClick={() => setRevision((value) => value + 1)}
                    >
                      Reload calendar
                    </button>
                  </>
                ) : !schedule ? (
                  <p role="status">Loading schedule…</p>
                ) : (
                  <>
                    <h3>Bookings</h3>
                    {!schedule.bookings.length && (
                      <p>No bookings on this date.</p>
                    )}
                    {schedule.bookings.map((booking) => (
                      <article className="admin-booking" key={booking.uid}>
                        <strong>
                          {bookingTimeRange(booking.startAt, booking.endAt)}
                        </strong>
                        {booking.lead && (
                          <p>
                            {booking.lead.fullName} · {booking.lead.companyName}
                            <br />
                            {booking.lead.interestedIn && (
                              <>
                                {booking.lead.interestedIn}
                                <br />
                              </>
                            )}
                            <a href={`mailto:${booking.lead.email}`}>
                              {booking.lead.email}
                            </a>
                          </p>
                        )}
                        <p>
                          {booking.provider === "manual"
                            ? booking.invitationSent
                              ? "Invitation sent"
                              : "Manual invitation needed"
                            : "Google Calendar"}
                          {booking.status === "RESCHEDULED" && " · Rescheduled"}
                          {booking.status === "CANCELLED" && " · Cancelled"}
                        </p>
                        {booking.calendarUrl && (
                          <a
                            className="text-button"
                            href={booking.calendarUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            Open in Google Calendar
                          </a>
                        )}
                        {booking.canManage && !editing && (
                          <div className="admin-booking-actions">
                            {!booking.invitationSent && (
                              <button
                                type="button"
                                className="text-button"
                                disabled={saving}
                                onClick={() => void updateBooking(booking)}
                              >
                                Mark invitation sent
                              </button>
                            )}
                            <button
                              type="button"
                              className="text-button"
                              disabled={saving}
                              onClick={() => {
                                setEditing({ booking, presenter });
                                setDraft("");
                                setError("");
                                setNotice("");
                              }}
                            >
                              Reschedule
                            </button>
                          </div>
                        )}
                      </article>
                    ))}
                    <h3>Open times</h3>
                    {schedule.calendarCheckFailed ? (
                      <p>The host’s Google Calendar could not be checked.</p>
                    ) : !slots?.length ? (
                      <p>Unavailable</p>
                    ) : (
                      <div
                        className="calendar-slots"
                        role="group"
                        aria-label="Open times"
                      >
                        {slots.map(({ startAt }) => {
                          const endAt = new Date(
                            Date.parse(startAt) + duration * 60_000,
                          ).toISOString();
                          const label = bookingTimeRange(startAt, endAt);
                          return editing ? (
                            <button
                              type="button"
                              className="calendar-slot"
                              key={startAt}
                              aria-pressed={draft === startAt}
                              disabled={saving}
                              onClick={() => setDraft(startAt)}
                            >
                              {label}
                            </button>
                          ) : (
                            <span className="calendar-slot" key={startAt}>
                              {label}
                            </span>
                          );
                        })}
                      </div>
                    )}
                    {editing &&
                      draft &&
                      slots?.some(({ startAt }) => startAt === draft) && (
                        <button
                          type="button"
                          className="button admin-save"
                          disabled={saving}
                          onClick={() =>
                            void updateBooking(editing.booking, draft)
                          }
                        >
                          {saving ? "Saving…" : "Confirm reschedule"}
                        </button>
                      )}
                  </>
                )}
              </section>
            </div>
          </>
        )}
        {error && (
          <p className="form-alert" role="alert">
            {error}
          </p>
        )}
        {notice && (
          <p className="form-alert info" role="status">
            {notice}
          </p>
        )}
      </div>
    </main>
  );
}
