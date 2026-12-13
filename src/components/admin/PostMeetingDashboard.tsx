"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  CalendarDays,
  CalendarClock,
  Clock3,
  Mic,
  Settings2,
  TrendingUp,
  Users,
  Video,
  RefreshCw,
  ShieldCheck,
  AlertTriangle,
  ChevronRight,
} from "lucide-react";
import { adminApi } from "./api";
import { indiaDate } from "@/domain/scheduling";
type Counts = {
  interested: number;
  not_interested: number;
  unclear: number;
  unanalyzed: number;
};
type Upcoming = {
  _id: string;
  hostId: string;
  leadName: string;
  companyName: string;
  hostName: string;
  startUtc: string;
  endUtc: string;
  status: string;
  meetLink?: string;
};
type HostLoad = {
  hostId: string;
  name: string;
  meetings: number;
  minutes: number;
};
type DashboardData = {
  counts: Counts;
  overview: { activeHosts: number; unmatchedRecordings: number };
  today: { date: string; upcoming: number; meetings: number };
  hostLoad: HostLoad[];
  upcoming: Upcoming[];
};
type GoogleStatus = {
  connected: boolean;
  configured: boolean;
  needsReconnect: boolean;
  email: string | null;
  lastErrorCode: string | null;
};
const empty: DashboardData = {
  counts: { interested: 0, not_interested: 0, unclear: 0, unanalyzed: 0 },
  overview: { activeHosts: 0, unmatchedRecordings: 0 },
  today: { date: "", upcoming: 0, meetings: 0 },
  hostLoad: [],
  upcoming: [],
};
const daysAgo = (days: number) =>
  new Date(Date.parse(indiaDate() + "T12:00:00Z") - days * 86400000)
    .toISOString()
    .slice(0, 10);
const initials = (name: string) =>
  name
    .split(/[\s@._-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0])
    .join("")
    .toUpperCase();
export default function PostMeetingDashboard() {
  const [from, setFrom] = useState(() => daysAgo(6)),
    [to, setTo] = useState(() => indiaDate()),
    [range, setRange] = useState("7d"),
    [hostId, setHostId] = useState(""),
    [data, setData] = useState<DashboardData>(empty),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(""),
    [version, setVersion] = useState(0),
    [google, setGoogle] = useState<GoogleStatus | null>(null),
    [googleError, setGoogleError] = useState(""),
    [googleLoading, setGoogleLoading] = useState(true);
  useEffect(() => {
    const controller = new AbortController();
    adminApi<DashboardData>(
      `dashboard?${new URLSearchParams({ from, to, ...(hostId ? { hostId } : {}) })}`,
      { signal: controller.signal },
    )
      .then((value) => {
        if (!controller.signal.aborted) {
          setData(value);
          setLoading(false);
          setError("");
        }
      })
      .catch((e) => {
        if (!controller.signal.aborted) {
          setError(e.message);
          setData(empty);
          setLoading(false);
        }
      });
    return () => controller.abort();
  }, [from, to, hostId, version]);
  useEffect(() => {
    const controller = new AbortController();
    adminApi<GoogleStatus>("google/status", { signal: controller.signal })
      .then((value) => {
        if (!controller.signal.aborted) {
          setGoogle(value);
          setGoogleError("");
          setGoogleLoading(false);
        }
      })
      .catch((e) => {
        if (!controller.signal.aborted) {
          setGoogle(null);
          setGoogleError(e.message);
          setGoogleLoading(false);
        }
      });
    return () => controller.abort();
  }, [version]);
  const { counts, overview, upcoming, hostLoad, today } = data,
    total = counts.interested + counts.not_interested + counts.unclear,
    all = total + counts.unanalyzed,
    rate = total ? Math.round((counts.interested / total) * 100) : null;
  const connected = Boolean(
    google?.connected && google.configured && !google.needsReconnect,
  );
  const metrics = [
    {
      label: "Upcoming today",
      value: today.upcoming,
      detail: "Remaining confirmed demos / IST",
      icon: Clock3,
      tone: "neutral",
    },
    {
      label: "Meetings in range",
      value: all,
      detail: "Confirmed and completed demos",
      icon: CalendarDays,
      tone: "blue",
    },
    {
      label: "Interested rate",
      value: rate === null ? "-" : `${rate}%`,
      detail: total
        ? `${counts.interested} of ${total} analyzed`
        : "No analyses in this range yet",
      icon: TrendingUp,
      tone: "green",
    },
    {
      label: "Awaiting analysis",
      value: counts.unanalyzed,
      detail: "Meetings without a verdict",
      icon: CalendarClock,
      tone: "amber",
    },
  ];
  const hosts = Array.from(
    new Map([
      ...hostLoad.map((host) => [host.hostId, host.name] as const),
      ...upcoming.map((meeting) => [meeting.hostId, meeting.hostName] as const),
    ]),
  );
  function refresh() {
    setLoading(true);
    setGoogleLoading(true);
    setVersion((value) => value + 1);
  }
  function chooseRange(value: string) {
    setRange(value);
    if (value !== "custom") {
      setFrom(daysAgo(value === "7d" ? 6 : 29));
      setTo(indiaDate());
      setLoading(true);
      setVersion((v) => v + 1);
    }
  }
  const percent = (value: number) =>
    total ? Math.round((value / total) * 100) : 0;
  return (
    <div className="admin-dashboard admin-dashboard-redesign">
      <div className="admin-page-heading">
        <div>
          <span className="eyebrow">YOUR SALES WORKSPACE</span>
          <h1>Dashboard</h1>
          <p>Your next meetings, team workload and conversation outcomes.</p>
        </div>
        <button
          className="button secondary"
          disabled={loading || googleLoading}
          onClick={refresh}
        >
          <RefreshCw size={15} /> Refresh dashboard
        </button>
      </div>
      {error && (
        <p role="alert" className="admin-error">
          {error}
        </p>
      )}
      <div className="admin-dashboard-priority">
        <section
          className="admin-card admin-dashboard-meetings"
          aria-labelledby="upcoming-heading"
          aria-busy={loading}
        >
          <header className="admin-dashboard-section-header">
            <div>
              <div className="admin-dashboard-title-line">
                <h2 id="upcoming-heading">Upcoming meetings</h2>
                <span className="admin-dashboard-chip">
                  {loading ? "Loading..." : `${upcoming.length} shown`}
                </span>
              </div>
              <p>The next five confirmed demos. Times shown in IST.</p>
            </div>
            <Link className="admin-link" href="/admin/meetings">
              View all <ArrowUpRight size={14} />
            </Link>
          </header>
          <div
            className="admin-dashboard-host-filters"
            role="group"
            aria-label="Filter upcoming meetings by host"
          >
            <button
              aria-pressed={!hostId}
              onClick={() => {
                if (hostId) {
                  setLoading(true);
                  setHostId("");
                }
              }}
            >
              All hosts
            </button>
            {hosts.map(([id, name]) => (
              <button
                key={id}
                aria-pressed={hostId === id}
                onClick={() => {
                  if (id !== hostId) {
                    setLoading(true);
                    setHostId(id);
                  }
                }}
              >
                {name}
              </button>
            ))}
          </div>
          {loading ? (
            <p role="status" className="admin-empty">
              Loading upcoming meetings...
            </p>
          ) : error ? (
            <p className="admin-empty">
              Meeting data could not be loaded. Refresh to try again.
            </p>
          ) : upcoming.length ? (
            <ul className="admin-dashboard-meeting-list">
              {upcoming.map((meeting, index) => (
                <li className={index === 0 ? "up-next" : ""} key={meeting._id}>
                  <div className="admin-dashboard-meeting-time">
                    {index === 0 && <span>Up next</span>}
                    <strong>
                      {new Intl.DateTimeFormat("en-IN", {
                        timeZone: "Asia/Kolkata",
                        hour: "numeric",
                        minute: "2-digit",
                      }).format(new Date(meeting.startUtc))}
                    </strong>
                    <small>
                      {new Intl.DateTimeFormat("en-IN", {
                        timeZone: "Asia/Kolkata",
                        day: "numeric",
                        month: "short",
                      }).format(new Date(meeting.startUtc))}{" "}
                      /{" "}
                      {Math.round(
                        (Date.parse(meeting.endUtc) -
                          Date.parse(meeting.startUtc)) /
                          60000,
                      )}{" "}
                      min
                    </small>
                  </div>
                  <div className="admin-dashboard-meeting-client">
                    <Link
                      aria-label={`View meeting for ${meeting.companyName}`}
                      href={`/admin/meetings?meeting=${encodeURIComponent(meeting._id)}`}
                    >
                      {meeting.companyName}
                    </Link>
                    <small>{meeting.leadName}</small>
                  </div>
                  <span className="admin-dashboard-host-pill">
                    <i aria-hidden="true">{initials(meeting.hostName)}</i>
                    {meeting.hostName}
                  </span>
                  {meeting.meetLink?.startsWith("https://") ? (
                    <a
                      className={`admin-dashboard-join ${index === 0 ? "primary" : ""}`}
                      href={meeting.meetLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`Join Meet for ${meeting.companyName}`}
                    >
                      <Video size={14} /> Join Meet
                    </a>
                  ) : (
                    <span className="admin-dashboard-no-meet">
                      Link pending
                    </span>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <div className="admin-dashboard-empty">
              <span>
                <CalendarClock size={26} />
              </span>
              <h3>No upcoming meetings</h3>
              <p>
                {hostId
                  ? "No upcoming demos for this host."
                  : "Confirmed demos will appear here once a time is booked."}
              </p>
              <Link className="admin-link" href="/admin/meetings">
                Go to meetings <ChevronRight size={14} />
              </Link>
            </div>
          )}
          <footer className="admin-dashboard-meetings-footer">
            <Clock3 size={13} /> Live appointments from your sales workspace
          </footer>
        </section>
        <div className="admin-dashboard-sidebar">
          <section
            className="admin-stats"
            aria-label="Key metrics"
            aria-busy={loading}
          >
            {metrics.map(({ label, value, detail, icon: Glyph, tone }) => (
              <div className={`admin-card admin-stat ${tone}`} key={label}>
                <div className="admin-stat-heading">
                  <span>{label}</span>
                  <span className={`admin-metric-icon ${tone}`}>
                    <Glyph size={16} />
                  </span>
                </div>
                <strong>{loading ? "..." : error ? "-" : value}</strong>
                <small>{detail}</small>
              </div>
            ))}
          </section>
          <section
            className="admin-card admin-dashboard-load"
            aria-labelledby="host-load-heading"
          >
            <div className="admin-dashboard-title-line">
              <h2 id="host-load-heading">Host load today</h2>
              <Users size={16} />
            </div>
            <p>Booked demos in this workspace / IST</p>
            {loading ? (
              <p role="status">Loading host workload...</p>
            ) : hostLoad.length ? (
              hostLoad.map((host) => (
                <div className="admin-dashboard-load-row" key={host.hostId}>
                  <span
                    className="admin-dashboard-load-avatar"
                    aria-hidden="true"
                  >
                    {initials(host.name)}
                  </span>
                  <div>
                    <strong>{host.name}</strong>
                    <small>{host.minutes} minutes booked</small>
                  </div>
                  <b>
                    {host.meetings} {host.meetings === 1 ? "demo" : "demos"}
                  </b>
                </div>
              ))
            ) : (
              <p>{error ? "Workload unavailable." : "No active hosts yet."}</p>
            )}
            <Link className="admin-link" href="/admin/hosts">
              {loading
                ? "Manage hosts"
                : `${overview.activeHosts} active hosts`}{" "}
              <ArrowUpRight size={13} />
            </Link>
          </section>
        </div>
      </div>
      <div className="admin-dashboard-insights">
        <section
          className="admin-card admin-dashboard-verdicts"
          aria-labelledby="verdict-heading"
        >
          <header className="admin-dashboard-section-header">
            <div>
              <h2 id="verdict-heading">Verdicts</h2>
              <p>
                {loading
                  ? "Loading outcomes..."
                  : `${total} completed demo${total === 1 ? "" : "s"} analyzed`}
              </p>
            </div>
            <div
              className="admin-dashboard-ranges"
              role="group"
              aria-label="Date range"
            >
              {[
                ["7d", "Last 7 days"],
                ["30d", "30 days"],
                ["custom", "Custom"],
              ].map(([value, label]) => (
                <button
                  aria-pressed={range === value}
                  key={value}
                  onClick={() => chooseRange(value)}
                >
                  {label}
                </button>
              ))}
            </div>
          </header>
          {range === "custom" && (
            <div className="admin-dashboard-custom-range">
              <label>
                Meeting date from / IST
                <input
                  type="date"
                  required
                  value={from}
                  max={to}
                  onChange={(event) => {
                    if (event.target.value) {
                      setFrom(event.target.value);
                      setLoading(true);
                    }
                  }}
                />
              </label>
              <label>
                Through
                <input
                  type="date"
                  required
                  value={to}
                  min={from}
                  onChange={(event) => {
                    if (event.target.value) {
                      setTo(event.target.value);
                      setLoading(true);
                    }
                  }}
                />
              </label>
            </div>
          )}
          <div className="admin-dashboard-verdict-body">
            <div
              className="admin-dashboard-proportions"
              role="img"
              aria-label={`${counts.interested} interested, ${counts.not_interested} not interested, ${counts.unclear} unclear`}
            >
              {(["interested", "not_interested", "unclear"] as const).map(
                (key) => (
                  <span
                    key={key}
                    className={key}
                    style={{
                      width: `${total ? (counts[key] / total) * 100 : 0}%`,
                    }}
                  />
                ),
              )}
            </div>
            {(
              [
                ["interested", "Interested"],
                ["not_interested", "Not interested"],
                ["unclear", "Unclear"],
              ] as const
            ).map(([key, label]) => (
              <div className="admin-dashboard-verdict-row" key={key}>
                <div>
                  <span>
                    <i className={key} />
                    {label}
                  </span>
                  <strong>
                    {loading
                      ? "..."
                      : `${counts[key]} (${percent(counts[key])}%)`}
                  </strong>
                </div>
                <div className="admin-dashboard-bar" aria-hidden="true">
                  <span
                    className={key}
                    style={{ width: `${percent(counts[key])}%` }}
                  />
                </div>
              </div>
            ))}
            <p className="admin-dashboard-footnote">
              {total
                ? "Each meeting is counted once, using its latest successful analysis."
                : "No analyzed meetings in this date range yet."}
            </p>
          </div>
        </section>
        <section
          className="admin-card admin-dashboard-alerts"
          aria-labelledby="actions-heading"
        >
          <header className="admin-dashboard-section-header">
            <div>
              <h2 id="actions-heading">Action required</h2>
              <p>Calendar connection and recording follow-through</p>
            </div>
            <ShieldCheck size={19} />
          </header>
          <div className="admin-dashboard-alert-body">
            {googleLoading ? (
              <p role="status">Checking Google connection...</p>
            ) : googleError ? (
              <div className="admin-dashboard-alert warning">
                <AlertTriangle size={19} />
                <div>
                  <strong>Calendar status unavailable</strong>
                  <p>{googleError}</p>
                  <button className="admin-link" onClick={refresh}>
                    Check again
                  </button>
                </div>
              </div>
            ) : !connected ? (
              <div className="admin-dashboard-alert danger">
                <AlertTriangle size={19} />
                <div>
                  <strong>
                    {google?.needsReconnect
                      ? "Reconnect the sales calendar"
                      : "Connect your sales calendar"}
                  </strong>
                  <p>
                    {google?.email || "Sales account"}
                    {google?.lastErrorCode ? ` / ${google.lastErrorCode}` : ""}.
                    Booking availability requires this connection.
                  </p>
                  <a className="button secondary" href="/auth/google/connect">
                    {google?.needsReconnect
                      ? "Reconnect Google"
                      : "Connect Google"}
                    <ArrowUpRight size={13} />
                  </a>
                </div>
              </div>
            ) : (
              <div className="admin-dashboard-alert healthy">
                <ShieldCheck size={19} />
                <div>
                  <strong>Sales calendar connected</strong>
                  <p>{google?.email}</p>
                </div>
              </div>
            )}
            {loading ? (
              <p role="status">Checking recordings...</p>
            ) : (
              !error && (
                <div
                  className={`admin-dashboard-alert ${overview.unmatchedRecordings ? "warning" : "healthy"}`}
                >
                  <Mic size={19} />
                  <div>
                    <strong>
                      {overview.unmatchedRecordings
                        ? `${overview.unmatchedRecordings} unmatched recording${overview.unmatchedRecordings === 1 ? "" : "s"}`
                        : "No unmatched recordings"}
                    </strong>
                    <p>
                      {overview.unmatchedRecordings
                        ? "Link recordings to the right meeting before transcript analysis can run."
                        : "New recordings that need manual matching will appear here."}
                    </p>
                    <Link className="admin-link" href="/admin/recordings">
                      Review recordings <ArrowUpRight size={13} />
                    </Link>
                  </div>
                </div>
              )
            )}
            <Link
              className="admin-dashboard-settings-link"
              href="/admin/settings"
            >
              <Settings2 size={16} /> Email and dashboard access{" "}
              <ArrowUpRight size={13} />
            </Link>
          </div>
        </section>
      </div>
      <footer className="admin-dashboard-footer">
        <span>Bizgenix AI / Sales workspace</span>
        <span>All meeting times use Asia/Kolkata (IST).</span>
      </footer>
    </div>
  );
}
