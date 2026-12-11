"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import dynamic from "next/dynamic";
import { ArrowLeft, CalendarDays, Check, ChevronRight } from "lucide-react";
import type { PublicSite } from "@/config/site";
import type { PublicCalPresenter } from "@/config/cal-presenters";
import { googleCalendarHostName } from "@/config/google-calendar-hosts";
import { formContent as copy } from "@/content/landing";
import type { ValidLead } from "@/shared/schemas";
import DetailsForm, { type LeadResult } from "./DetailsForm";
import { Icon } from "../ui/Icon";
const CalEmbed = dynamic(() => import("./CalEmbed"), {
  ssr: false,
  loading: () => (
    <div className="loading-modal" role="status">
      Loading available times…
    </div>
  ),
});
const GoogleCalendarSlots = dynamic(() => import("./GoogleCalendarSlots"), {
  ssr: false,
  loading: () => (
    <div className="loading-modal" role="status">
      Opening the booking form…
    </div>
  ),
});
export type ConfirmedBooking = {
  status: string;
  startAt: string;
  timezone: string;
  presenter?: string;
  meetingUrl?: string;
  provider?: "google" | "manual";
  uid: string;
};
export default function BookingModal({
  kind,
  plan,
  config,
  onPlanEnquiry,
}: {
  kind: "demo" | "plan";
  plan?: string;
  config: PublicSite;
  onPlanEnquiry: () => void;
}) {
  const [lead, setLead] = useState<{
    result: LeadResult;
    data: ValidLead;
  } | null>(null);
  const [booking, setBooking] = useState<ConfirmedBooking | null>(null);
  const [presenter, setPresenter] = useState<PublicCalPresenter | null>(
    config.calPresenters.length === 1 ? config.calPresenters[0] : null,
  );
  const [calendarAttempt, setCalendarAttempt] = useState(0);
  const [step, setStep] = useState(1);
  const showConfirmation = useCallback(() => setStep(4), []);
  const stageHeading = useRef<HTMLHeadingElement>(null);
  const lastStep = useRef(1);
  useEffect(() => {
    if (step === lastStep.current) return;
    lastStep.current = step;
    const heading = stageHeading.current;
    heading?.closest(".demo-booking-main")?.scrollTo({ top: 0 });
    heading?.focus({ preventScroll: true });
  }, [step]);
  const googleBooking =
    kind === "demo" && config.schedulingProvider === "google";
  const timezone = booking
    ? acceptedTimezone(booking.timezone)
    : "Asia/Kolkata";
  const stepLabels = googleBooking
    ? ["Schedule", "Your details", "Confirmation"]
    : ["Presenter", "Details", "Date & time", "Confirmation"];
  const calendarUnavailable = !googleBooking && !config.calPresenters.length;
  const headings = googleBooking
    ? ["Choose a host, date and time", "Your details", "Booking confirmation"]
    : [
        "Choose your presenter",
        "Your contact details",
        "Choose a date and time",
        "Booking confirmation",
      ];
  const content = (
    <>
      {booking ? (
        <div className="success-panel" role="status">
          <div className="success-icon">
            <Icon name="success" size={34} />
          </div>
          <h3>You’re booked.</h3>
          <p>
            {googleBooking
              ? booking.presenter
                ? `Your meeting with ${googleCalendarHostName(booking.presenter)} is confirmed.`
                : "Your appointment is confirmed."
              : `Your meeting with ${presenter?.name} is confirmed. Check your email for the Cal.com invitation and links to make changes.`}
            {googleBooking &&
              (booking.provider === "manual"
                ? " Your host will send the meeting invitation separately."
                : booking.meetingUrl
                  ? " Check your email for the Google Calendar invitation and Meet link."
                  : " Check your email for the Google Calendar invitation.")}
          </p>
          <div className="meeting-detail">
            <CalendarDays size={19} aria-hidden="true" />
            <div>
              {new Intl.DateTimeFormat("en-IN", {
                dateStyle: "full",
                timeStyle: "short",
                timeZone: timezone,
              }).format(new Date(booking.startAt))}
              <br />
              {timezone === "Asia/Kolkata"
                ? "Asia/Kolkata (India Standard Time)"
                : timezone}
            </div>
          </div>
          {booking.meetingUrl && (
            <a
              className="button"
              href={booking.meetingUrl}
              target="_blank"
              rel="noopener noreferrer"
            >
              Meeting link
              <Icon name="arrow" size={17} />
            </a>
          )}
          <Dialog.Close className="button secondary demo-done">
            Done
          </Dialog.Close>
        </div>
      ) : googleBooking ? (
        <GoogleCalendarSlots
          config={config}
          step={step}
          onConfirmed={(confirmed) => {
            setStep(3);
            setBooking(confirmed);
          }}
          onStepChange={setStep}
        />
      ) : kind === "demo" && calendarUnavailable ? (
        <div className="booking-state calendar-confirm">
          <p role="status">Online demo booking is unavailable right now.</p>
          <button className="text-button" onClick={onPlanEnquiry}>
            Ask about CRM plans
          </button>
        </div>
      ) : kind === "demo" && step === 1 ? (
        <div className="demo-presenter">
          <p className="demo-stage-description">
            Pick who you’d like to walk through Bizgenix CRM with.
          </p>
          <fieldset aria-label="Demo presenters" className="cal-presenter-list">
            {config.calPresenters.map((host) => (
              <label key={host.id} className="demo-presenter-card">
                <input
                  type="radio"
                  name="demo-presenter"
                  value={host.id}
                  checked={presenter?.id === host.id}
                  onChange={() => setPresenter(host)}
                />
                <span className="demo-presenter-avatar" aria-hidden="true">
                  {host.name
                    .trim()
                    .split(/\s+/)
                    .slice(0, 2)
                    .map((word) => word[0])
                    .join("")
                    .toUpperCase()}
                </span>
                <span>
                  <strong>{host.name}</strong>
                  <small>{host.role}</small>
                </span>
                <span className="demo-presenter-check" aria-hidden="true">
                  <Check size={13} />
                </span>
              </label>
            ))}
          </fieldset>
          <button
            type="button"
            className="button demo-next"
            disabled={!presenter}
            onClick={() => setStep(lead ? 3 : 2)}
          >
            {presenter ? `Continue with ${presenter.name}` : "Continue"}
            <ChevronRight size={17} aria-hidden="true" />
          </button>
        </div>
      ) : !lead ? (
        <>
          {kind === "demo" && (
            <button
              type="button"
              className="text-button demo-back"
              onClick={() => setStep(1)}
            >
              <ArrowLeft size={16} aria-hidden="true" /> Back to presenters
            </button>
          )}
          <DetailsForm
            kind={kind}
            plan={plan}
            config={config}
            submitLabel={kind === "demo" ? "See available times" : undefined}
            pendingLabel={kind === "demo" ? "Saving your details…" : undefined}
            onSuccess={(result, data) => {
              if (kind === "demo") setStep(3);
              setLead({ result, data });
            }}
          />
        </>
      ) : kind === "plan" ? (
        <div className="success-panel" role="status">
          <div className="success-icon">
            <Icon name="success" size={34} />
          </div>
          <h3>
            {lead.result.preview
              ? "Your preview enquiry was saved."
              : copy.planSuccess}
          </h3>
          <p>
            {lead.result.preview
              ? "This is a local preview. No email or CRM notification was sent."
              : "We’ll review your requirements and get in touch using the details you shared."}
          </p>
          <Dialog.Close className="button secondary">
            Back to exploring
            <Icon name="right" size={17} />
          </Dialog.Close>
        </div>
      ) : presenter ? (
        <CalEmbed
          key={`${presenter.id}:${calendarAttempt}`}
          presenter={presenter}
          lead={lead}
          onSubmitted={showConfirmation}
          onPlanEnquiry={onPlanEnquiry}
          onRetry={() => setCalendarAttempt((value) => value + 1)}
          onBack={() => setStep(1)}
          onConfirmed={(confirmed) => {
            setBooking(confirmed);
            setStep(4);
          }}
        />
      ) : null}
    </>
  );
  if (kind === "plan") {
    return (
      <>
        <div className="eyebrow modal-eyebrow">
          BIZGENIX AI CRM / PLAN ENQUIRY
        </div>
        <Dialog.Title className="modal-title">{copy.planTitle}</Dialog.Title>
        <Dialog.Description
          id="modal-description"
          className="modal-description"
        >
          {copy.planSubtitle}
        </Dialog.Description>
        {content}
      </>
    );
  }
  return (
    <div className="demo-booking" data-compact={!googleBooking && step === 1}>
      <div className="demo-booking-rail">
        <div className="demo-booking-brand">
          <CalendarDays size={19} aria-hidden="true" /> Bizgenix AI CRM
        </div>
        <Dialog.Title className="modal-title">Book your CRM demo</Dialog.Title>
        <Dialog.Description
          id="modal-description"
          className="modal-description"
        >
          A live walkthrough tailored to how your sales team works.
        </Dialog.Description>
        {(googleBooking || !calendarUnavailable) && (
          <ol className="demo-booking-progress" aria-label="Booking progress">
            {stepLabels.map((label, index) => (
              <li
                key={label}
                aria-current={step === index + 1 ? "step" : undefined}
                data-complete={step > index + 1}
              >
                <span aria-hidden="true">
                  {step > index + 1 ? <Check size={14} /> : index + 1}
                </span>
                {label}
              </li>
            ))}
          </ol>
        )}
        {!googleBooking && step > 1 && presenter && (
          <div className="demo-booking-host">
            <span>Your presenter</span>
            <strong>{presenter.name}</strong>
          </div>
        )}
      </div>
      <div className="demo-booking-main">
        <div className="demo-booking-stage">
          <h3 className="demo-stage-title" tabIndex={-1} ref={stageHeading}>
            {calendarUnavailable ? "Demo availability" : headings[step - 1]}
          </h3>
          {content}
        </div>
      </div>
    </div>
  );
}

function acceptedTimezone(timezone: string) {
  try {
    new Intl.DateTimeFormat("en-IN", { timeZone: timezone });
    return timezone;
  } catch {
    return "Asia/Kolkata";
  }
}
