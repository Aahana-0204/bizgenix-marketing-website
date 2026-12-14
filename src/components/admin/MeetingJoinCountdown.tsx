"use client";

import { useEffect, useState } from "react";
import { Clock3, Video } from "lucide-react";

export default function MeetingJoinCountdown({
  startUtc,
  meetLink,
  companyName,
  primary = false,
  joinLabel = "Join Meet",
}: {
  startUtc: string;
  meetLink?: string;
  companyName: string;
  primary?: boolean;
  joinLabel?: string;
}) {
  const [now, setNow] = useState(() => Date.now());
  const start = Date.parse(startUtc);
  const remaining = Math.max(0, Math.ceil((start - now) / 1000));

  useEffect(() => {
    if (!Number.isFinite(start) || start <= Date.now()) return;
    // Recalculate from the timestamp so background tabs do not drift.
    const timer = window.setInterval(() => {
      const time = Date.now();
      setNow(time);
      if (time >= start) window.clearInterval(timer);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [start]);

  if (!Number.isFinite(start) || !meetLink?.startsWith("https://")) {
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
