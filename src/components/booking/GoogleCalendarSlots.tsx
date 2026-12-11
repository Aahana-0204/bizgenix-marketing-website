"use client";
import { useEffect, useRef, useState } from "react";
import { Check } from "lucide-react";
import type { PublicSite } from "@/config/site";
import { googleCalendarHostName } from "@/config/google-calendar-hosts";
import type { LeadResult } from "./DetailsForm";
import type { ConfirmedBooking } from "./BookingModal";
import type { LeadInput } from "@/shared/schemas";
import {
  candidateSlots,
  indiaDate,
  nextCandidateDate,
  workingHoursSlots,
} from "@/domain/scheduling";
import { Icon } from "../ui/Icon";
import { track } from "@/lib/tracking";
import DetailsForm from "./DetailsForm";
import BookingDatePicker, { bookingTimeRange } from "./BookingDatePicker";

type Slot = { startAt: string; presenter: string };
type SlotHold = Slot & {
  holdToken: string;
  expiresInMs: number;
  manual: boolean;
};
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

function parseAvailability(value: unknown) {
  if (
    typeof value !== "object" ||
    value === null ||
    !("slots" in value) ||
    !Array.isArray(value.slots) ||
    !value.slots.every(isSlot)
  )
    throw new Error("We couldn’t read the available times. Please try again.");
  const emails = (list: unknown) =>
    Array.isArray(list)
      ? list.filter((email) => typeof email === "string")
      : [];
  return {
    slots: value.slots,
    unavailableHosts: emails(
      "unavailableHosts" in value ? value.unavailableHosts : undefined,
    ),
    manualHosts: emails("manualHosts" in value ? value.manualHosts : undefined),
  };
}

function timeRange(startAt: string, duration: number) {
  const endAt = new Date(Date.parse(startAt) + duration * 60_000).toISOString();
  return bookingTimeRange(startAt, endAt);
}

export default function GoogleCalendarSlots({
  config,
  step,
  onConfirmed,
  onStepChange,
}: {
  config: PublicSite;
  step: number;
  onConfirmed: (booking: ConfirmedBooking) => void;
  onStepChange: (step: number) => void;
}) {
  const [date, setDate] = useState(() =>
    nextCandidateDate(config.bookingRules),
  );
  const [month, setMonth] = useState(() => date.slice(0, 7));
  const [slots, setSlots] = useState<Slot[]>([]);
  const [unavailableHosts, setUnavailableHosts] = useState<string[]>([]);
  const [manualHosts, setManualHosts] = useState<string[]>([]);
  const [preferredHost, setPreferredHost] = useState<string>();
  const [selected, setSelected] = useState<Slot | SlotHold | null>(null);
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
  const firstMonth = today.slice(0, 7);
  const lastMonth = maxDate.slice(0, 7);
  const schedulePreview = config.localSchedulePreview;
  const hostsWithTimes = config.googleHosts.filter(({ email }) =>
    slots.some(({ presenter }) => presenter === email),
  );
  const host =
    preferredHost ??
    hostsWithTimes.find(({ email }) => !manualHosts.includes(email))?.email ??
    hostsWithTimes[0]?.email ??
    config.googleHosts.find(({ email }) => !unavailableHosts.includes(email))
      ?.email ??
    config.googleHosts[0].email;
  const selectedHostName = googleCalendarHostName(host);
  const workingTimes = workingHoursSlots(date, config.bookingRules);
  const availableTimes = new Set(
    schedulePreview
      ? candidateSlots(date, config.bookingRules)
      : slots
          .filter((slot) => slot.presenter === host)
          .map(({ startAt }) => startAt),
  );
  const checkingTimes = !schedulePreview && loading;
  const hasAvailableTimes =
    !availabilityFailed &&
    !unavailableHosts.includes(host) &&
    workingTimes.some((startAt) => availableTimes.has(startAt));
  const activeHold = selected && "holdToken" in selected ? selected : null;
  const holdExpired = activeHold?.holdToken === expiredToken;

  function resetAvailability() {
    setLoading(true);
    setSlots([]);
    setUnavailableHosts([]);
    setManualHosts([]);
    setError("");
    setAvailabilityFailed(false);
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
    if (!activeHold) return;
    const timer = window.setTimeout(
      () => setExpiredToken(activeHold.holdToken),
      activeHold.expiresInMs,
    );
    return () => window.clearTimeout(timer);
  }, [activeHold]);

  useEffect(() => {
    if (schedulePreview) return;
    const controller = new AbortController();
    const query = new URLSearchParams({ date });
    fetch(`/api/availability?${query}`, {
      cache: "no-store",
      signal: controller.signal,
    })
      .then(async (response) => {
        if (!response.ok) throw new Error("Calendar availability failed");
        return parseAvailability(await response.json());
      })
      .then((available) => {
        if (!controller.signal.aborted) {
          setSlots(available.slots);
          setUnavailableHosts(available.unavailableHosts);
          setManualHosts(available.manualHosts);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) setAvailabilityFailed(true);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [date, retry, schedulePreview]);

  async function reserve(slot: Slot) {
    if (reserving.current) return;
    setPreferredHost(slot.presenter);
    if (schedulePreview) {
      setSelected(slot);
      onStepChange(2);
      return;
    }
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
            data.code === "DEMO_HOST_DAY_FULL"
              ? current.filter((other) => other.presenter !== slot.presenter)
              : current.filter((other) => !sameSlot(other, slot)),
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
      setSelected({
        ...attempt,
        expiresInMs,
        manual: data.provider === "manual",
      });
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
    if (!activeHold || confirming.current) return;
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
          startAt: activeHold.startAt,
          presenter: activeHold.presenter,
          holdToken: activeHold.holdToken,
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
      const confirmed: ConfirmedBooking = {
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
            : activeHold.presenter,
        meetingUrl:
          "meetingUrl" in data && typeof data.meetingUrl === "string"
            ? data.meetingUrl
            : undefined,
        provider:
          "provider" in data && data.provider === "manual"
            ? "manual"
            : "google",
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
                {timeRange(selected.startAt, config.bookingDuration)} IST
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
              submitDisabled={schedulePreview || holdExpired}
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
          {!schedulePreview && (
            <p className="form-helper">
              {pending
                ? "Your booking is still being checked."
                : activeHold?.manual
                  ? "We hold this time for up to five minutes. Your host will send the invitation after you book."
                  : "We hold this time for up to five minutes while you enter your details."}
            </p>
          )}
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
                    void clearHold();
                    setError("");
                    setPreferredHost(email);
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
            <BookingDatePicker
              date={date}
              month={month}
              minMonth={firstMonth}
              maxMonth={lastMonth}
              disabled={reservingTime}
              isDayDisabled={(value) => {
                const weekday = new Date(`${value}T12:00:00Z`).getUTCDay();
                return (
                  value < today ||
                  value > maxDate ||
                  !config.bookingRules.weekdays.includes(weekday)
                );
              }}
              onMonthChange={setMonth}
              onDateChange={(value) => {
                if (value !== date) {
                  void clearHold();
                  resetAvailability();
                  setDate(value);
                }
              }}
            />
            <section
              className="calendar-times"
              role="group"
              aria-label="Available appointment times"
            >
              <h4>Times with {selectedHostName}</h4>
              <p className="calendar-times-date">
                {new Intl.DateTimeFormat("en-IN", {
                  weekday: "long",
                  day: "numeric",
                  month: "long",
                  timeZone: "UTC",
                }).format(new Date(`${date}T12:00:00Z`))}
              </p>
              {schedulePreview && (
                <p className="calendar-times-note">
                  Local preview. Select a sample time to open the details form.
                </p>
              )}
              {reservingTime && (
                <p className="calendar-times-note" role="status">
                  Holding your time…
                </p>
              )}
              {checkingTimes ? (
                <p className="calendar-times-note" role="status">
                  Checking live availability…
                </p>
              ) : hasAvailableTimes ? (
                <div
                  className="calendar-slots"
                  role="group"
                  aria-label="Time slots"
                >
                  {workingTimes.map((startAt) => {
                    const available = availableTimes.has(startAt);
                    return (
                      <button
                        key={startAt}
                        type="button"
                        className="calendar-slot"
                        disabled={!available || reservingTime}
                        onClick={() =>
                          void reserve({ startAt, presenter: host })
                        }
                      >
                        <strong>
                          {timeRange(startAt, config.bookingDuration)}
                        </strong>
                        <span>{available ? "Available" : "Unavailable"}</span>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="calendar-empty">
                  <p role="status">Unavailable</p>
                </div>
              )}
            </section>
          </div>
        </>
      )}
    </div>
  );
}
