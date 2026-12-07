"use client";
import { useEffect, useRef, useState } from "react";
import { Check } from "lucide-react";
import type { PublicSite } from "@/config/site";
import { googleCalendarHostName } from "@/config/google-calendar-hosts";
import type { LeadResult } from "./DetailsForm";
import type { ConfirmedBooking } from "./BookingModal";
import type { LeadInput } from "@/shared/schemas";
import { indiaDate, nextCandidateDate } from "@/domain/scheduling";
import { Icon } from "../ui/Icon";
import { track } from "@/lib/tracking";
import DetailsForm from "./DetailsForm";

type Slot = { startAt: string; presenter: string };
type SlotHold = Slot & { holdToken: string; expiresInMs: number };
type HoldAttempt = Slot & { holdToken: string };

function sameSlot(first: Slot, second: Slot) {
  return (
    first.startAt === second.startAt && first.presenter === second.presenter
  );
}

function releaseHold(holdToken: string) {
  return fetch("/api/bookings/hold", {
    method: "DELETE",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ holdToken }),
    keepalive: true,
    signal: AbortSignal.timeout(5_000),
  }).catch(() => {
    // The hold expires on the server if the visitor goes offline.
  });
}

function isSlot(value: unknown): value is Slot {
  return (
    typeof value === "object" &&
    value !== null &&
    "startAt" in value &&
    typeof value.startAt === "string" &&
    "presenter" in value &&
    typeof value.presenter === "string"
  );
}

function parseSlots(value: unknown): Slot[] {
  if (
    typeof value !== "object" ||
    value === null ||
    !("slots" in value) ||
    !Array.isArray(value.slots) ||
    !value.slots.every(isSlot)
  )
    throw new Error("We couldn’t read the available times. Please try again.");
  return value.slots;
}

const timeLabel = (value: string) =>
  new Intl.DateTimeFormat("en-IN", {
    hour: "numeric",
    minute: "2-digit",
    timeZone: "Asia/Kolkata",
  }).format(new Date(value));

function monthLabel(value: string) {
  return new Intl.DateTimeFormat("en-IN", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${value}-01T12:00:00Z`));
}

function calendarDays(month: string) {
  const [year, monthNumber] = month.split("-").map(Number);
  const count = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
  const offset = new Date(Date.UTC(year, monthNumber - 1, 1)).getUTCDay();
  return [
    ...Array.from({ length: offset }, () => ""),
    ...Array.from(
      { length: count },
      (_, day) =>
        `${year}-${String(monthNumber).padStart(2, "0")}-${String(day + 1).padStart(2, "0")}`,
    ),
  ];
}

function monthOffset(value: string, offset: number) {
  const [year, month] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1 + offset, 1));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
}

export default function GoogleCalendarSlots({
  config,
  step,
  onConfirmed,
  onStepChange,
  onPlanEnquiry,
}: {
  config: PublicSite;
  step: number;
  onConfirmed: (booking: ConfirmedBooking) => void;
  onStepChange: (step: number) => void;
  onPlanEnquiry: () => void;
}) {
  const [date, setDate] = useState(() =>
    nextCandidateDate(config.bookingRules),
  );
  const [month, setMonth] = useState(() => date.slice(0, 7));
  const [slots, setSlots] = useState<Slot[]>([]);
  const [host, setHost] = useState(config.googleHosts[0].email);
  const [selected, setSelected] = useState<SlotHold | null>(null);
  const [reservingTime, setReservingTime] = useState(false);
  const [expiredToken, setExpiredToken] = useState("");
  const holdAttempt = useRef<HoldAttempt | null>(null);
  const reserving = useRef(false);
  const [lead, setLead] = useState<LeadResult | null>(null);
  const [leadData, setLeadData] = useState<LeadInput>();
  const [loading, setLoading] = useState(true);
  const [availabilityFailed, setAvailabilityFailed] = useState(false);
  const [booking, setBooking] = useState(false);
  const confirming = useRef(false);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const [pending, setPending] = useState(false);
  const [{ today, maxDate }] = useState(() => {
    const now = new Date();
    return {
      today: indiaDate(now),
      maxDate: indiaDate(
        new Date(now.getTime() + (config.bookingHorizon - 1) * 86400000),
      ),
    };
  });
  const days = calendarDays(month);
  const firstMonth = today.slice(0, 7);
  const lastMonth = maxDate.slice(0, 7);
  const hostSlots = slots.filter((slot) => slot.presenter === host);
  const holdExpired = selected?.holdToken === expiredToken;

  function resetAvailability() {
    setLoading(true);
    setSlots([]);
    setError("");
    setAvailabilityFailed(false);
  }

  function refreshAvailability() {
    resetAvailability();
    setRetry((value) => value + 1);
  }

  function clearHold() {
    const attempt = holdAttempt.current;
    holdAttempt.current = null;
    if (attempt) return releaseHold(attempt.holdToken);
  }

  function returnToSchedule(message = "") {
    const release = clearHold();
    setSelected(null);
    setPending(false);
    resetAvailability();
    setError(message);
    onStepChange(1);
    void Promise.resolve(release).then(() => setRetry((value) => value + 1));
  }

  useEffect(() => {
    return () => {
      const attempt = holdAttempt.current;
      holdAttempt.current = null;
      if (attempt) void releaseHold(attempt.holdToken);
    };
  }, []);

  useEffect(() => {
    if (!selected) return;
    const timer = window.setTimeout(
      () => setExpiredToken(selected.holdToken),
      selected.expiresInMs,
    );
    return () => window.clearTimeout(timer);
  }, [selected]);

  useEffect(() => {
    const controller = new AbortController();
    fetch(`/api/availability?date=${date}`, {
      cache: "no-store",
      signal: controller.signal,
    })
      .then(async (response) => {
        if (!response.ok) throw new Error("Calendar availability failed");
        return parseSlots(await response.json());
      })
      .then((available) => {
        if (!controller.signal.aborted) setSlots(available);
      })
      .catch(() => {
        if (!controller.signal.aborted) setAvailabilityFailed(true);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [date, retry]);

  async function reserve(slot: Slot) {
    if (reserving.current) return;
    reserving.current = true;
    setReservingTime(true);
    setError("");
    const previous = holdAttempt.current;
    const attempt =
      previous && sameSlot(previous, slot)
        ? previous
        : { ...slot, holdToken: crypto.randomUUID() };
    holdAttempt.current = attempt;
    try {
      if (previous && previous !== attempt)
        await releaseHold(previous.holdToken);
      const response = await fetch("/api/bookings/hold", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(attempt),
        signal: AbortSignal.timeout(28_000),
      });
      if (holdAttempt.current !== attempt) {
        if (response.ok) void releaseHold(attempt.holdToken);
        return;
      }
      const data = await response.json();
      if (!response.ok) {
        if (response.status === 409 || response.status === 422) {
          void clearHold();
          setSlots((current) =>
            current.filter((other) => !sameSlot(other, slot)),
          );
        }
        setError(data.error || "We couldn’t hold this time. Please try again.");
        return;
      }
      const { expiresInMs } = data;
      if (!Number.isFinite(expiresInMs) || expiresInMs < 0)
        throw new Error("Invalid hold response");
      if (holdAttempt.current !== attempt) {
        void releaseHold(attempt.holdToken);
        return;
      }
      setSelected({ ...attempt, expiresInMs });
      onStepChange(2);
    } catch {
      if (holdAttempt.current === attempt)
        setError("We couldn’t hold this time. Please try again.");
    } finally {
      reserving.current = false;
      setReservingTime(false);
    }
  }

  async function confirm(result: LeadResult) {
    if (!selected || confirming.current) return;
    confirming.current = true;
    setBooking(true);
    setError("");
    try {
      const response = await fetch("/api/bookings", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${result.statusToken}`,
        },
        body: JSON.stringify({
          leadId: result.leadId,
          startAt: selected.startAt,
          presenter: selected.presenter,
          holdToken: selected.holdToken,
        }),
      });
      const data: unknown = await response.json();
      if (!response.ok) {
        const message =
          typeof data === "object" &&
          data !== null &&
          "error" in data &&
          typeof data.error === "string"
            ? data.error
            : "We couldn’t confirm your booking. Please try again.";
        if (response.status === 409 || response.status === 422) {
          returnToSchedule(message);
        } else {
          setPending(true);
          setError(message);
        }
        return;
      }
      if (
        typeof data !== "object" ||
        data === null ||
        !("status" in data) ||
        data.status !== "CONFIRMED" ||
        !("uid" in data) ||
        typeof data.uid !== "string" ||
        !("startAt" in data) ||
        typeof data.startAt !== "string"
      )
        throw new Error(
          "We couldn’t verify your booking yet. Please retry the same time.",
        );
      const confirmed = {
        status: data.status,
        uid: data.uid,
        startAt: data.startAt,
        timezone:
          "timezone" in data && typeof data.timezone === "string"
            ? data.timezone
            : "Asia/Kolkata",
        presenter:
          "presenter" in data && typeof data.presenter === "string"
            ? data.presenter
            : selected.presenter,
        meetingUrl:
          "meetingUrl" in data && typeof data.meetingUrl === "string"
            ? data.meetingUrl
            : undefined,
      };
      track(
        "demo_booking_confirmed",
        { event_id: confirmed.uid },
        `booking:${confirmed.uid}`,
      );
      // The server converted this hold into a confirmed booking.
      holdAttempt.current = null;
      onConfirmed(confirmed);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "We couldn’t reach the calendar. Retry the same time to check your booking.",
      );
      setPending(true);
    } finally {
      confirming.current = false;
      setBooking(false);
    }
  }

  return (
    <div className="google-calendar">
      {step === 2 && selected ? (
        <div className="calendar-details">
          <div className="calendar-selection-summary">
            <span>
              <strong>{googleCalendarHostName(selected.presenter)}</strong>
              <span>
                {new Intl.DateTimeFormat("en-IN", {
                  dateStyle: "medium",
                  timeZone: "Asia/Kolkata",
                }).format(new Date(selected.startAt))}
                {" · "}
                {timeLabel(selected.startAt)} IST
              </span>
            </span>
          </div>
          {error && (
            <p className="form-alert" role="alert">
              {error}
            </p>
          )}
          {holdExpired && !booking && !pending && (
            <p className="form-alert" role="alert">
              Your time hold expired. Go back to the schedule to select an
              available time.
            </p>
          )}
          {pending && lead ? (
            <button
              className="button"
              disabled={booking}
              onClick={() => void confirm(lead)}
            >
              {booking ? "Confirming your booking…" : "Check and retry booking"}
              <Icon name="arrow" size={18} />
            </button>
          ) : (
            <DetailsForm
              kind="demo"
              config={config}
              initialData={leadData}
              submitLabel="Confirm booking"
              pendingLabel="Confirming your booking…"
              submitDisabled={holdExpired}
              onBack={(data) => {
                setLeadData(data);
                returnToSchedule();
              }}
              onSuccess={async (result, data) => {
                setLead(result);
                setLeadData(data);
                await confirm(result);
              }}
            />
          )}
          <p className="form-helper">
            {pending
              ? "We’ll email the invitation when the booking is confirmed."
              : "We hold this time for up to five minutes while you enter your details."}
          </p>
        </div>
      ) : (
        <>
          <fieldset
            aria-label="Demo hosts"
            className="cal-presenter-list"
            disabled={reservingTime}
          >
            {config.googleHosts.map(({ email, name }) => (
              <label key={email} className="demo-presenter-card">
                <input
                  type="radio"
                  name="demo-host"
                  value={email}
                  checked={host === email}
                  onChange={() => {
                    setHost(email);
                    void clearHold();
                    setError("");
                  }}
                />
                <span className="demo-presenter-avatar" aria-hidden="true">
                  {name[0]}
                </span>
                <span>
                  <strong>{name}</strong>
                  <small>{email}</small>
                </span>
                <span className="demo-presenter-check" aria-hidden="true">
                  <Check size={13} />
                </span>
              </label>
            ))}
          </fieldset>
          <div className="calendar-label">
            <span>
              <Icon name="clock" size={15} />
              {config.bookingDuration}-minute live walkthrough
            </span>
            <span>India Standard Time</span>
          </div>
          {error && (
            <div className="form-alert" role="alert">
              {error}
            </div>
          )}
          <div className="calendar-booking-layout">
            <section className="calendar-month" aria-label="Choose a date">
              <div className="calendar-month-heading">
                <strong>{monthLabel(month)}</strong>
                <div>
                  <button
                    className="calendar-month-nav"
                    aria-label="Previous month"
                    disabled={reservingTime || month <= firstMonth}
                    onClick={() => setMonth((value) => monthOffset(value, -1))}
                  >
                    <Icon name="right" size={15} />
                  </button>
                  <button
                    className="calendar-month-nav next"
                    aria-label="Next month"
                    disabled={reservingTime || month >= lastMonth}
                    onClick={() => setMonth((value) => monthOffset(value, 1))}
                  >
                    <Icon name="right" size={15} />
                  </button>
                </div>
              </div>
              <div className="calendar-weekdays" aria-hidden="true">
                {["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"].map((day) => (
                  <span key={day}>{day}</span>
                ))}
              </div>
              <div className="calendar-days">
                {days.map((value, index) => {
                  if (!value) return <span key={`empty-${index}`} />;
                  const weekday = new Date(`${value}T12:00:00Z`).getUTCDay();
                  const enabled =
                    value >= today &&
                    value <= maxDate &&
                    config.bookingRules.weekdays.includes(weekday);
                  return (
                    <button
                      key={value}
                      className="calendar-day"
                      aria-label={new Intl.DateTimeFormat("en-IN", {
                        dateStyle: "full",
                        timeZone: "UTC",
                      }).format(new Date(`${value}T12:00:00Z`))}
                      aria-pressed={value === date}
                      disabled={!enabled || reservingTime}
                      onClick={() => {
                        if (value !== date) {
                          void clearHold();
                          resetAvailability();
                          setDate(value);
                        }
                      }}
                    >
                      {Number(value.slice(-2))}
                    </button>
                  );
                })}
              </div>
              <p className="calendar-timezone">
                <Icon name="clock" size={14} />
                Times shown in India Standard Time
              </p>
            </section>
            <section
              className="calendar-times"
              role="group"
              aria-label="Available appointment times"
            >
              <h4>
                {new Intl.DateTimeFormat("en-IN", {
                  weekday: "long",
                  day: "numeric",
                  month: "long",
                  timeZone: "UTC",
                }).format(new Date(`${date}T12:00:00Z`))}
              </h4>
              {loading ? (
                <p className="calendar-empty" role="status">
                  Checking live availability…
                </p>
              ) : availabilityFailed ? (
                <div className="calendar-empty">
                  <p role="status">We can’t check demo times right now.</p>
                  <button className="text-button" onClick={refreshAvailability}>
                    Check availability again
                    <Icon name="right" size={15} />
                  </button>
                  <button className="text-button" onClick={onPlanEnquiry}>
                    Ask about CRM plans
                    <Icon name="right" size={15} />
                  </button>
                </div>
              ) : hostSlots.length ? (
                <>
                  {reservingTime && <p role="status">Holding your time…</p>}
                  <div className="calendar-slots" role="group">
                    {hostSlots.map((slot) => (
                      <button
                        key={`${slot.startAt}:${slot.presenter}`}
                        className="calendar-slot"
                        disabled={reservingTime}
                        onClick={() => void reserve(slot)}
                      >
                        <strong>{timeLabel(slot.startAt)}</strong>
                        <span>
                          with {googleCalendarHostName(slot.presenter)}
                        </span>
                      </button>
                    ))}
                  </div>
                </>
              ) : (
                <div className="calendar-empty">
                  <p role="status">
                    No available times for {googleCalendarHostName(host)} on
                    this date. Choose another day or host.
                  </p>
                  <button className="text-button" onClick={refreshAvailability}>
                    Refresh available times
                    <Icon name="right" size={15} />
                  </button>
                </div>
              )}
            </section>
          </div>
        </>
      )}
    </div>
  );
}
