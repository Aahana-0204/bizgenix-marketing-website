"use client";
import { useEffect, useRef, useState } from "react";
import type { PublicSite } from "@/config/site";
import type { LeadResult } from "./DetailsForm";
import type { ConfirmedBooking } from "./BookingModal";
import { indiaDate, nextCandidateDate } from "@/domain/scheduling";
import { Icon } from "../ui/Icon";
import { track } from "@/lib/tracking";
import DetailsForm from "./DetailsForm";

type Slot = {
  startAt: string;
  presenter: string;
  endAt?: string;
  hostName?: string;
  booked?: boolean;
};

function isSlot(value: unknown): value is Slot {
  return (
    typeof value === "object" &&
    value !== null &&
    "startAt" in value &&
    typeof value.startAt === "string" &&
    "presenter" in value &&
    typeof value.presenter === "string" &&
    (!("hostName" in value) || typeof value.hostName === "string") &&
    (!("endAt" in value) ||
      (typeof value.endAt === "string" &&
        Number.isFinite(Date.parse(value.endAt)) &&
        Date.parse(value.endAt) > Date.parse(value.startAt)))
  );
}

function parseSlots(value: unknown): Slot[] {
  if (
    typeof value !== "object" ||
    value === null ||
    !("slots" in value) ||
    !Array.isArray(value.slots) ||
    !value.slots.every(isSlot) ||
    ("bookedSlots" in value &&
      (!Array.isArray(value.bookedSlots) || !value.bookedSlots.every(isSlot)))
  )
    throw new Error("We couldn’t read the available times. Please try again.");
  const bookedSlots =
    "bookedSlots" in value ? (value.bookedSlots as Slot[]) : [];
  return [
    ...value.slots.map((slot) => ({ ...slot, booked: false })),
    ...bookedSlots.map((slot) => ({ ...slot, booked: true })),
  ].sort((a, b) => a.startAt.localeCompare(b.startAt));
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
  const offset =
    (new Date(Date.UTC(year, monthNumber - 1, 1)).getUTCDay() + 6) % 7;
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
  onConfirmed,
  onStepChange,
  onPlanEnquiry,
}: {
  config: PublicSite;
  onConfirmed: (booking: ConfirmedBooking) => void;
  onStepChange: (step: number) => void;
  onPlanEnquiry: () => void;
}) {
  const [date, setDate] = useState(() =>
    nextCandidateDate(config.bookingRules),
  );
  const [month, setMonth] = useState(() => date.slice(0, 7));
  const [slots, setSlots] = useState<Slot[]>([]);
  const [engineerLabels, setEngineerLabels] = useState<Record<string, string>>(
    {},
  );
  const hostName = (slot: Slot) => engineerLabels[slot.presenter] || "Engineer";
  const hostGroups = Array.from(
    new Set(slots.map((slot) => slot.presenter)),
  ).map((presenter) => ({
    presenter,
    name: hostName({ presenter, startAt: "" }),
    slots: slots.filter((slot) => slot.presenter === presenter),
  }));
  const [selected, setSelected] = useState<Slot | null>(null);
  const [lead, setLead] = useState<LeadResult | null>(null);
  const [step, setStep] = useState(1);
  const [detailsSubmitted, setDetailsSubmitted] = useState(false);
  const [loading, setLoading] = useState(true);
  const [availabilityFailed, setAvailabilityFailed] = useState(false);
  const [availabilityMessage, setAvailabilityMessage] = useState("");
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

  function resetAvailability() {
    setLoading(true);
    setSlots([]);
    setSelected(null);
    setError("");
    setAvailabilityFailed(false);
    setAvailabilityMessage("");
  }

  useEffect(() => {
    const controller = new AbortController();
    fetch(`/api/availability?date=${date}`, {
      cache: "no-store",
      signal: controller.signal,
    })
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok)
          throw new Error(data.error || "We can’t check demo times right now.");
        return parseSlots(data);
      })
      .then((available) => {
        if (!controller.signal.aborted) {
          setEngineerLabels((current) => {
            const next = { ...current };
            for (const presenter of [
              ...new Set(available.map((slot) => slot.presenter)),
            ].sort()) {
              if (!next[presenter])
                next[presenter] = `Engineer ${Object.keys(next).length + 1}`;
            }
            return next;
          });
          setSlots(available);
        }
      })
      .catch((error) => {
        if (!controller.signal.aborted) {
          setAvailabilityFailed(true);
          setAvailabilityMessage(
            error instanceof Error
              ? error.message
              : "We can’t check demo times right now.",
          );
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [date, retry]);

  async function confirm(result: LeadResult) {
    if (!selected || selected.booked || confirming.current) return;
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
        const held =
          typeof data === "object" &&
          data !== null &&
          "bookingPending" in data &&
          data.bookingPending === true;
        if (!held && (response.status === 409 || response.status === 422)) {
          setPending(false);
          setSlots((current) =>
            response.status === 409
              ? current.map((slot) =>
                  slot.startAt === selected.startAt &&
                  slot.presenter === selected.presenter
                    ? { ...slot, booked: true }
                    : slot,
                )
              : current.filter(
                  (slot) =>
                    slot.startAt !== selected.startAt ||
                    slot.presenter !== selected.presenter,
                ),
          );
          setSelected(null);
          setStep(1);
          onStepChange(1);
        } else {
          setPending(
            !(
              typeof data === "object" &&
              data !== null &&
              "bookingPending" in data &&
              data.bookingPending === false
            ),
          );
        }
        setError(message);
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
        presenter: selected.presenter,
        hostName: hostName(selected),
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

  function continueToDetails() {
    if (!selected || selected.booked) return;
    if (lead) {
      void confirm(lead);
      return;
    }
    setError("");
    setPending(false);
    setStep(2);
    onStepChange(2);
  }

  return (
    <div className="google-calendar">
      <div className="calendar-label">
        <span>
          <Icon name="clock" size={15} />
          {selected
            ? `${selected.endAt ? Math.round((Date.parse(selected.endAt) - Date.parse(selected.startAt)) / 60000) : config.bookingDuration}-minute live walkthrough`
            : "Live walkthrough"}
        </span>
        <span>India Standard Time</span>
      </div>
      {selected && onStepChange && (
        <div className="calendar-selection-summary">
          <span>
            <strong>{hostName(selected)}</strong>
            <span>
              {new Intl.DateTimeFormat("en-IN", {
                dateStyle: "medium",
                timeZone: "Asia/Kolkata",
              }).format(new Date(selected.startAt))}
              {" · "}
              {timeLabel(selected.startAt)} IST
            </span>
          </span>
          {onStepChange && (
            <button
              className="text-button"
              disabled={pending || booking}
              onClick={() => {
                setSelected(null);
                setError("");
                setPending(false);
                setStep(1);
                onStepChange(1);
              }}
            >
              Change
            </button>
          )}
        </div>
      )}
      {error && (
        <div className="form-alert" role="alert">
          {error}
        </div>
      )}
      {step === 2 && selected ? (
        <div className="calendar-details">
          {detailsSubmitted && lead ? (
            <div className="calendar-retry">
              <p role="status">
                {pending || booking
                  ? `Your details are saved. We’re confirming your selected time with ${hostName(selected!)}.`
                  : `Your details are saved. Review this time and book it with ${hostName(selected!)}.`}
              </p>
              <button
                className="button"
                disabled={booking}
                onClick={() => void confirm(lead)}
              >
                {booking
                  ? "Checking your booking…"
                  : pending
                    ? "Check and retry booking"
                    : "Book this time"}
                <Icon name="arrow" size={17} />
              </button>
            </div>
          ) : (
            <DetailsForm
              kind="demo"
              config={config}
              submitLabel={`Book with ${hostName(selected!)} · ${timeLabel(selected!.startAt)}`}
              onSuccess={(result) => {
                setLead(result);
                setDetailsSubmitted(true);
                setPending(false);
                void confirm(result);
              }}
            />
          )}
        </div>
      ) : (
        <>
          <div className="calendar-intro">
            <p>
              See live availability for our team. Each appointment is booked on
              the selected host’s calendar.
            </p>
          </div>
          <div className="calendar-booking-layout">
            <section className="calendar-month" aria-label="Choose a date">
              <div className="calendar-month-heading">
                <strong>{monthLabel(month)}</strong>
                <div>
                  <button
                    className="calendar-month-nav"
                    aria-label="Previous month"
                    disabled={month <= firstMonth}
                    onClick={() => setMonth((value) => monthOffset(value, -1))}
                  >
                    <Icon name="right" size={15} />
                  </button>
                  <button
                    className="calendar-month-nav next"
                    aria-label="Next month"
                    disabled={month >= lastMonth}
                    onClick={() => setMonth((value) => monthOffset(value, 1))}
                  >
                    <Icon name="right" size={15} />
                  </button>
                </div>
              </div>
              <div className="calendar-weekdays" aria-hidden="true">
                {["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"].map((day) => (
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
                    config.bookingRules.weekdays.includes(weekday) &&
                    !pending &&
                    !booking;
                  return (
                    <button
                      key={value}
                      className="calendar-day"
                      aria-label={new Intl.DateTimeFormat("en-IN", {
                        dateStyle: "full",
                        timeZone: "UTC",
                      }).format(new Date(`${value}T12:00:00Z`))}
                      aria-pressed={value === date}
                      disabled={!enabled}
                      onClick={() => {
                        if (value !== date) {
                          resetAvailability();
                          setSelected(null);
                          setStep(1);
                          onStepChange(1);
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
                <span className="calendar-day-legend" /> Bookable day
                <span className="calendar-selected-legend" /> Selected
              </p>
            </section>
            <section
              className="calendar-times"
              role="group"
              aria-label="Available appointment times"
            >
              <div className="calendar-times-heading">
                <h4>
                  {new Intl.DateTimeFormat("en-IN", {
                    weekday: "short",
                    day: "numeric",
                    month: "short",
                    timeZone: "UTC",
                  }).format(new Date(`${date}T12:00:00Z`))}
                </h4>
                <span>
                  IST /{" "}
                  {selected?.endAt
                    ? Math.round(
                        (Date.parse(selected.endAt) -
                          Date.parse(selected.startAt)) /
                          60000,
                      )
                    : config.bookingDuration}
                  m slots
                </span>
              </div>
              {loading ? (
                <p className="calendar-empty" role="status">
                  Checking live availability…
                </p>
              ) : availabilityFailed ? (
                <div className="calendar-empty">
                  <p role="status">
                    {availabilityMessage ||
                      "We can’t check demo times right now."}
                  </p>
                  <button
                    className="text-button"
                    onClick={() => {
                      resetAvailability();
                      setRetry((value) => value + 1);
                    }}
                  >
                    Check availability again
                    <Icon name="right" size={15} />
                  </button>
                  {!lead && (
                    <button className="text-button" onClick={onPlanEnquiry}>
                      Ask about CRM plans
                      <Icon name="right" size={15} />
                    </button>
                  )}
                </div>
              ) : slots.length ? (
                <div className="calendar-engineer-groups">
                  {slots.every((slot) => slot.booked) && (
                    <p
                      className="calendar-empty calendar-empty--unavailable"
                      role="status"
                    >
                      No available times on this date. Please choose another
                      day.
                    </p>
                  )}
                  {hostGroups.map((group) => (
                    <section
                      className="calendar-engineer-group"
                      key={group.presenter}
                      aria-label={`${group.name} times`}
                    >
                      <h5>
                        <span aria-hidden="true">
                          {group.name.replace("Engineer ", "E")}
                        </span>
                        {group.name}
                      </h5>
                      <div className="calendar-engineer-slots">
                        {group.slots.map((slot) => (
                          <button
                            key={`${slot.startAt}:${slot.presenter}`}
                            className={`calendar-slot${slot.booked ? " calendar-slot--booked" : ""}`}
                            aria-label={`${timeLabel(slot.startAt)} with ${group.name}${slot.booked ? " — Booked" : ""}`}
                            aria-pressed={
                              selected?.startAt === slot.startAt &&
                              selected.presenter === slot.presenter
                            }
                            disabled={slot.booked || pending || booking}
                            onClick={() => {
                              setSelected(slot);
                              setError("");
                            }}
                          >
                            <strong>{timeLabel(slot.startAt)}</strong>
                            {slot.booked && <span>Booked</span>}
                          </button>
                        ))}
                      </div>
                    </section>
                  ))}
                </div>
              ) : (
                <p
                  className="calendar-empty calendar-empty--unavailable"
                  role="status"
                >
                  No available times on this date. Please choose another day.
                </p>
              )}
            </section>
          </div>
          {selected && (
            <div className="calendar-selection">
              <span>
                <Icon name="check" size={16} />
                {timeLabel(selected.startAt)} with {hostName(selected)}
              </span>
              <button
                className="button"
                onClick={continueToDetails}
                disabled={booking || pending}
              >
                {booking
                  ? "Confirming your booking…"
                  : lead
                    ? "Book this time"
                    : `Continue with ${hostName(selected)}`}
                <Icon name="arrow" size={18} />
              </button>
            </div>
          )}
          <p className="form-helper">
            Your meeting is added to the selected host’s Google Calendar and
            confirmed by email.
          </p>
        </>
      )}
    </div>
  );
}
