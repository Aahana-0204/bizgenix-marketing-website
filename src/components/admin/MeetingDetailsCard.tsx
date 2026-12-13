"use client";
import { useState } from "react";
import { Copy, Check, Video } from "lucide-react";
import type { AdminMeeting } from "@/shared/admin";
import { ist } from "./api";

export default function MeetingDetailsCard({
  meeting,
}: {
  meeting: AdminMeeting;
}) {
  const [copied, setCopied] = useState(false),
    [error, setError] = useState("");
  return (
    <section className="admin-meeting-details" aria-label="Meeting details">
      <h3>Details</h3>
      <div className="admin-details-card">
        <dl className="admin-contact-grid">
          <div>
            <dt>Client name</dt>
            <dd>{meeting.lead?.fullName || "Lead unavailable"}</dd>
          </div>
          <div>
            <dt>Work email</dt>
            <dd>{meeting.lead?.email || "Not available"}</dd>
          </div>
          <div>
            <dt>Mobile</dt>
            <dd>{meeting.lead?.phoneE164 || "Not available"}</dd>
          </div>
          <div>
            <dt>Host</dt>
            <dd>
              <span className="admin-host-avatar" aria-hidden="true">
                {(meeting.host?.name || "?").slice(0, 2).toUpperCase()}
              </span>{" "}
              {meeting.host?.name || "Host unavailable"}
              <small>{meeting.host?.email}</small>
            </dd>
          </div>
        </dl>
        <div className="admin-details-time">
          <div>
            <span>Date & time · IST</span>
            <p>{ist(meeting.startUtc)}</p>
            <small>
              Until {ist(meeting.endUtc)} ·{" "}
              {Math.round(
                (Date.parse(meeting.endUtc) - Date.parse(meeting.startUtc)) /
                  60000,
              )}{" "}
              minutes
            </small>
          </div>
          <span
            className={`admin-badge ${meeting.operationPending ? "pending" : meeting.status}`}
          >
            {meeting.operationPending
              ? "Calendar update pending"
              : meeting.status}
          </span>
        </div>
        <div className="admin-details-meet">
          <Video size={18} aria-hidden="true" />
          {meeting.meetLink?.startsWith("https://") ? (
            <>
              <a
                href={meeting.meetLink}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`Open Google Meet: ${meeting.meetLink}`}
              >
                {meeting.meetLink}
              </a>
              <button
                className="button secondary"
                aria-label={
                  copied ? "Copied Google Meet link" : "Copy Google Meet link"
                }
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(meeting.meetLink!);
                    setCopied(true);
                    setError("");
                  } catch {
                    setError(
                      "Copy was unavailable. Select the meeting link to copy it manually.",
                    );
                  }
                }}
              >
                {copied ? (
                  <Check size={14} aria-hidden="true" />
                ) : (
                  <Copy size={14} aria-hidden="true" />
                )}
                {copied ? "Copied" : "Copy"}
              </button>
            </>
          ) : (
            <span>No Meet link is available yet.</span>
          )}
        </div>
        {copied && (
          <span className="admin-copy-notice" role="status">
            Meet link copied.
          </span>
        )}
        {error && (
          <p className="admin-error" role="alert">
            {error}
          </p>
        )}
        {meeting.notes && meeting.status !== "confirmed" && (
          <div className="admin-readonly-notes">
            <span>Notes</span>
            <p>{meeting.notes}</p>
          </div>
        )}
      </div>
    </section>
  );
}

export function MeetingTimeline({
  meeting,
  analyzedAt,
}: {
  meeting: AdminMeeting;
  analyzedAt?: string;
}) {
  const completed = ["completed", "transcribed", "analyzed"].includes(
    meeting.status,
  );
  const steps = [
    {
      label: "Booked",
      time: meeting.createdAt,
      done: Boolean(meeting.createdAt),
      description: "Booking timestamp unavailable",
    },
    {
      label: "Meeting completed",
      time: meeting.completedAt,
      done: completed,
      description: completed
        ? "Completion time not recorded"
        : meeting.status === "cancelled"
          ? "Meeting cancelled"
          : "Awaiting meeting completion",
    },
    {
      label: "Transcript ready",
      time: meeting.transcribedAt,
      done: Boolean(meeting.transcribedAt),
      description: "Awaiting transcript",
    },
    {
      label: "Thank-you email sent",
      time: meeting.thankYouSentAt,
      done: Boolean(meeting.thankYouSentAt),
      description:
        meeting.thankYouState === "needs_review"
          ? "Delivery needs review"
          : meeting.thankYouJob?.status === "failed"
            ? "Delivery failed"
            : "Not sent yet",
    },
    {
      label: "AI analyzed",
      time: analyzedAt,
      done: Boolean(analyzedAt),
      description:
        meeting.analysisStatus === "analysis_failed"
          ? "Analysis failed"
          : "Awaiting analysis",
    },
  ];
  return (
    <section className="admin-meeting-timeline" aria-label="Meeting timeline">
      <h3>Timeline</h3>
      <ol>
        {steps.map((step) => (
          <li key={step.label} className={step.done ? "is-done" : "is-waiting"}>
            <span className="admin-timeline-label">
              <i aria-hidden="true">
                {step.done ? <Check size={12} /> : <span />}
              </i>
              {step.label}
            </span>
            <small>
              {step.time ? (
                <time dateTime={step.time}>{ist(step.time)}</time>
              ) : (
                step.description
              )}
            </small>
          </li>
        ))}
      </ol>
    </section>
  );
}
