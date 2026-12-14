"use client";

import { useEffect, useState } from "react";
import { Check, Clock3, Video } from "lucide-react";

export default function MeetingJoinCountdown({
  startUtc,
  endUtc,
  status,
  meetLink,
  companyName,
  primary = false,
  joinLabel = "Join Meet",
}: {
  startUtc: string;
  endUtc: string;
  status: string;
  meetLink?: string;
  companyName: string;
  primary?: boolean;
  joinLabel?: string;
}) {
  const [now, setNow] = useState(() => Date.now());
  const start = Date.parse(startUtc);
  const end = Date.parse(endUtc);
  const completed = ["completed", "transcribed", "analyzed"].includes(status);
  const remaining = Math.max(0, Math.ceil((start - now) / 1000));

  useEffect(() => {
    if (!Number.isFinite(end) || completed || end <= Date.now()) return;
    // Recalculate from the timestamp so background tabs do not drift.
    const timer = window.setInterval(() => {
      const time = Date.now();
      setNow(time);
      if (time >= end) window.clearInterval(timer);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [end, completed]);

  if (completed || (Number.isFinite(end) && now >= end)) {
    return (
      <span
        className="admin-dashboard-join admin-meeting-over"
        role="status"
        aria-label={`Meeting over for ${companyName}`}
      >
        <Check size={14} aria-hidden="true" /> Meeting over
      </span>
    );
  }

  if (
    !Number.isFinite(start) ||
    !Number.isFinite(end) ||
    !meetLink?.startsWith("https://")
  ) {
    return <span className="admin-dashboard-no-meet">Link pending</span>;
  }

  if (remaining > 0) {
    const days = Math.floor(remaining / 86400);
    const hours = Math.floor((remaining % 86400) / 3600);
    const minutes = Math.floor((remaining % 3600) / 60);
    const seconds = remaining % 60;
    const time = [hours, minutes, seconds]
      .map((value) => String(value).padStart(2, "0"))
      .join(":");
    return (
      <span
        className="admin-dashboard-join admin-dashboard-countdown"
        role="timer"
        aria-live="off"
        aria-label={`Time until meeting for ${companyName}`}
        title="Join Meet becomes available at the scheduled start time"
      >
        <Clock3 size={14} aria-hidden="true" />
        Starts in {days ? `${days}d ` : ""}
        {time}
      </span>
    );
  }

  return (
    <a
      className={`admin-dashboard-join ${primary ? "primary" : ""}`}
      href={meetLink}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`${joinLabel} for ${companyName}`}
    >
      <Video size={14} aria-hidden="true" /> {joinLabel}
    </a>
  );
}
