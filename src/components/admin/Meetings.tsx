"use client";
import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Plus, CalendarDays, Search, ArrowUpRight } from "lucide-react";
import type {
  AdminHost,
  AdminLead,
  AdminMeeting,
  AdminSlot,
} from "@/shared/admin";
import { adminApi, ist } from "./api";
import Drawer from "./Drawer";
import AvailabilityPicker from "./AvailabilityPicker";
import MeetingAutomation, { Verdict } from "./MeetingAutomation";
import MeetingDetailsCard, { MeetingTimeline } from "./MeetingDetailsCard";
import { indiaDate } from "@/domain/scheduling";
import MeetingJoinCountdown from "./MeetingJoinCountdown";

export default function Meetings() {
  const searchParams = useSearchParams();
  const [meetings, setMeetings] = useState<AdminMeeting[]>([]),
    [hosts, setHosts] = useState<AdminHost[]>([]),
    [version, setVersion] = useState(0),
    [error, setError] = useState(""),
    [loading, setLoading] = useState(true);
  const [filters, setFilters] = useState({
      search: searchParams.get("search") || "",
      status: "",
      verdict: "",
      host: "",
      from: "",
      to: "",
    }),
    [page, setPage] = useState(1),
    [total, setTotal] = useState(0);
  const [detail, setDetail] = useState<AdminMeeting | null>(null),
    [creating, setCreating] = useState(false),
    [leads, setLeads] = useState<AdminLead[]>([]),
    [leadSearch, setLeadSearch] = useState(""),
    [leadId, setLeadId] = useState("");
  const [hostId, setHostId] = useState(""),
    [notes, setNotes] = useState(""),
    [selected, setSelected] = useState<AdminSlot | null>(null),
    [moving, setMoving] = useState(false),
    [busy, setBusy] = useState(false),
    [availabilityVersion, setAvailabilityVersion] = useState(0),
    [confirmAction, setConfirmAction] = useState<"cancel" | "delete" | null>(
      null,
    ),
    [requestKey, setRequestKey] = useState("");
  useEffect(() => {
    let active = true;
    adminApi<{ hosts: AdminHost[] }>("hosts?includeRemoved=true")
      .then((data) => {
        if (active) setHosts(data.hosts);
      })
      .catch((e) => {
        if (active) setError(e.message);
      });
    return () => {
      active = false;
    };
  }, []);
  useEffect(() => {
    const controller = new AbortController(),
      timer = setTimeout(() => {
        const query = new URLSearchParams({ page: String(page) });
        for (const [key, value] of Object.entries(filters))
          if (value) query.set(key, value);
        adminApi<{ meetings: AdminMeeting[]; total: number }>(
          `meetings?${query}`,
          { signal: controller.signal },
        )
          .then((data) => {
            setMeetings(data.meetings);
            setTotal(data.total);
            setLoading(false);
          })
          .catch((e) => {
            if (!controller.signal.aborted) {
              setError(e.message);
              setLoading(false);
            }
          });
      }, 250);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [filters, page, version]);
  useEffect(() => {
    const id = new URLSearchParams(location.search).get("meeting");
    if (!id) return;
    let active = true;
    adminApi<AdminMeeting>(`meetings/${encodeURIComponent(id)}`)
      .then((m) => {
        if (active) {
          setDetail(m);
          setNotes(m.notes || "");
          setHostId(m.hostId);
        }
      })
      .catch((e) => {
        if (active) setError(e.message);
      });
    return () => {
      active = false;
    };
  }, []);
  useEffect(() => {
    if (!creating) return;
    const controller = new AbortController(),
      timer = setTimeout(() => {
        adminApi<{ leads: AdminLead[] }>(
          `leads?search=${encodeURIComponent(leadSearch)}`,
          { signal: controller.signal },
        )
          .then((data) => setLeads(data.leads))
          .catch((e) => {
            if (!controller.signal.aborted) setError(e.message);
          });
      }, 250);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [creating, leadSearch]);
  function close() {
    if (busy) return;
    if (detail) setVersion((v) => v + 1);
    setDetail(null);
    setCreating(false);
    setSelected(null);
    setConfirmAction(null);
    setMoving(false);
    setError("");
  }
  function cancelReschedule() {
    if (busy) return;
    setMoving(false);
    setSelected(null);
    setError("");
    requestAnimationFrame(() =>
      document
        .getElementById("admin-reschedule-trigger")
        ?.focus({ preventScroll: true }),
    );
  }
  useEffect(() => {
    if (moving) {
      document
        .querySelector<HTMLElement>(".admin-reschedule-modal")
        ?.focus({ preventScroll: true });
      return;
    }
    const target = confirmAction ? "admin-meeting-confirmation" : null;
    if (target)
      document.getElementById(target)?.scrollIntoView({ block: "start" });
  }, [confirmAction, moving]);
  async function write(action: "save" | "cancel" | "delete" | "retry") {
    setBusy(true);
    setError("");
    try {
      if (creating) {
        if (!leadId || !selected)
          throw new Error("Choose a lead and an available slot.");
        await adminApi("meetings", {
          method: "POST",
          body: JSON.stringify({
            leadId,
            hostId: selected.hostId,
            startUtc: selected.startUtc,
            notes,
            requestKey,
          }),
        });
      } else if (detail) {
        if (action === "retry")
          await adminApi(`meetings/${detail._id}/retry`, {
            method: "POST",
            body: "{}",
          });
        else if (action === "delete")
          await adminApi(`meetings/${detail._id}`, {
            method: "DELETE",
            body: "{}",
          });
        else {
          if (action === "save" && moving && !selected)
            throw new Error("Choose an available slot before saving.");
          await adminApi(`meetings/${detail._id}`, {
            method: "PATCH",
            body: JSON.stringify(
              action === "cancel"
                ? { action: "cancel" }
                : {
                    notes,
                    ...(selected
                      ? { hostId: selected.hostId, startUtc: selected.startUtc }
                      : {}),
                  },
            ),
          });
        }
      }
      setDetail(null);
      setCreating(false);
      setSelected(null);
      setMoving(false);
      setConfirmAction(null);
      setVersion((v) => v + 1);
    } catch (e) {
      setError((e as Error).message);
      if ((e as Error).message.includes("SLOT_TAKEN")) {
        setSelected(null);
        setAvailabilityVersion((value) => value + 1);
      }
      if (detail) {
        try {
          setDetail(await adminApi<AdminMeeting>(`meetings/${detail._id}`));
        } catch {
          /* Keep the original error visible. */
        }
      }
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <div className="admin-page-heading">
        <div>
          <span className="eyebrow">YOUR DEMO CALENDAR</span>
          <h1>Meetings</h1>
          <p>Latest scheduled meetings first. All times shown in IST.</p>
        </div>
        <button
          className="button"
          onClick={() => {
            setCreating(true);
            setNotes("");
            setHostId("");
            setLeadId("");
            setSelected(null);
            setError("");
            setRequestKey(crypto.randomUUID());
          }}
        >
          <Plus size={18} /> New meeting
        </button>
      </div>
      {error && !detail && !creating && (
        <p className="admin-error" role="alert">
          {error}
        </p>
      )}
      <section
        className="admin-filters admin-meetings-filters"
        aria-label="Meetings filters"
      >
        <label>
          Search
          <span className="admin-meetings-search">
            <Search size={16} aria-hidden="true" />
            <input
              type="search"
              aria-label="Search meetings"
              placeholder="Lead, company or email"
              value={filters.search}
              onChange={(e) => {
                setFilters({ ...filters, search: e.target.value });
                setPage(1);
              }}
            />
          </span>
        </label>
        <label>
          Status
          <select
            value={filters.status}
            onChange={(e) => {
              setFilters({ ...filters, status: e.target.value });
              setPage(1);
            }}
          >
            <option value="">All statuses</option>
            {[
              "pending",
              "confirmed",
              "failed",
              "cancelled",
              "completed",
              "transcribed",
              "analyzed",
            ].map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
        <label>
          Verdict
          <select
            value={filters.verdict}
            onChange={(e) => {
              setFilters({ ...filters, verdict: e.target.value });
              setPage(1);
            }}
          >
            <option value="">All verdicts</option>
            <option value="interested">Interested</option>
            <option value="not_interested">Not interested</option>
            <option value="unclear">Unclear</option>
            <option value="unanalyzed">Unanalyzed</option>
          </select>
        </label>
        <label>
          Host
          <select
            value={filters.host}
            onChange={(e) => {
              setFilters({ ...filters, host: e.target.value });
              setPage(1);
            }}
          >
            <option value="">All hosts</option>
            {hosts.map((h) => (
              <option key={h._id} value={h._id}>
                {h.name}
              </option>
            ))}
          </select>
        </label>
        {(["from", "to"] as const).map((key) => (
          <label key={key}>
            {key === "from" ? "From" : "Through"}
            <input
              type="date"
              value={filters[key]}
              onChange={(e) => {
                setFilters({ ...filters, [key]: e.target.value });
                setPage(1);
              }}
            />
          </label>
        ))}
      </section>
      <section
        className="admin-card admin-meetings-card"
        aria-label="Meetings list"
      >
        <div className="admin-table-wrap admin-meetings-table">
          <table>
            <thead>
              <tr>
                <th aria-sort="descending">Date & time · IST ↓</th>
                <th>Company</th>
                <th>Client</th>
                <th>Host</th>
                <th>Status</th>
                <th>Verdict</th>
                <th>Countdown / Meet</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {meetings.map((m) => (
                <tr key={m._id}>
                  <td className="admin-meeting-time">
                    {ist(m.startUtc)}
                    <small>
                      {Math.round(
                        (Date.parse(m.endUtc) - Date.parse(m.startUtc)) / 60000,
                      )}{" "}
                      minutes
                    </small>
                  </td>
                  <td>
                    <strong>{m.lead?.companyName || "—"}</strong>
                  </td>
                  <td>
                    <strong>{m.lead?.fullName || "Unknown lead"}</strong>
                    <small>{m.lead?.email}</small>
                  </td>
                  <td>
                    <span className="admin-meeting-host">
                      <span className="admin-host-avatar" aria-hidden="true">
                        {(m.host?.name || "?").slice(0, 2).toUpperCase()}
                      </span>
                      {m.host?.name || "Unknown host"}
                    </span>
                  </td>
                  <td>
                    <span className={`admin-badge ${m.status}`}>
                      {m.status}
                    </span>
                    {m.operationPending && (
                      <small>Calendar update pending</small>
                    )}
                  </td>
                  <td>
                    {m.analysis ? (
                      <Verdict
                        verdict={m.analysis.verdict}
                        score={m.analysis.score}
                      />
                    ) : (
                      <span className="admin-badge unanalyzed">
                        Not analyzed
                      </span>
                    )}
                  </td>
                  <td>
                    {m.meetLink &&
                    !["cancelled", "failed"].includes(m.status) ? (
                      <MeetingJoinCountdown
                        key={m.startUtc}
                        startUtc={m.startUtc}
                        endUtc={m.endUtc}
                        status={m.status}
                        meetLink={m.meetLink}
                        companyName={
                          m.lead?.companyName || m.lead?.fullName || "meeting"
                        }
                        joinLabel="Join now"
                        primary
                      />
                    ) : (
                      <span
                        className="admin-muted"
                        aria-label="No available Meet link"
                      >
                        —
                      </span>
                    )}
                  </td>
                  <td>
                    <button
                      className="admin-link"
                      onClick={() => {
                        setDetail(m);
                        setNotes(m.notes || "");
                        setHostId(m.hostId);
                        setSelected(null);
                        setMoving(false);
                        setConfirmAction(null);
                        setError("");
                      }}
                    >
                      View details <ArrowUpRight size={14} aria-hidden="true" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {loading ? (
            <p className="admin-empty" role="status">
              Loading meetings…
            </p>
          ) : (
            !meetings.length && (
              <div className="admin-meetings-empty">
                <span>
                  <CalendarDays size={26} aria-hidden="true" />
                </span>
                <h2>No meetings match these filters.</h2>
                <p>
                  Try a different search or adjust the status, host or date
                  range.
                </p>
                <button
                  className="button secondary"
                  onClick={() => {
                    setFilters({
                      search: "",
                      status: "",
                      verdict: "",
                      host: "",
                      from: "",
                      to: "",
                    });
                    setPage(1);
                  }}
                >
                  Clear filters
                </button>
              </div>
            )
          )}
        </div>
        <div className="admin-pagination admin-meetings-pagination">
          <span>
            {total} meetings · Page {page}
          </span>
          <div className="admin-actions">
            <button
              className="admin-link"
              disabled={page === 1}
              onClick={() => setPage((p) => p - 1)}
            >
              Previous
            </button>
            <button
              className="admin-link"
              disabled={page * 30 >= total}
              onClick={() => setPage((p) => p + 1)}
            >
              Next
            </button>
          </div>
        </div>
      </section>
      <Drawer
        title={
          moving
            ? "Reschedule meeting"
            : creating
              ? "New meeting"
              : detail?.lead?.companyName || "Meeting details"
        }
        className={`admin-meeting-drawer${moving ? " admin-reschedule-modal" : ""}`}
        badge={
          detail &&
          !moving && (
            <span className={`admin-badge ${detail.status}`}>
              {detail.status}
            </span>
          )
        }
        actions={
          detail &&
          !moving && (
            <fieldset
              className="admin-drawer-actions"
              disabled={busy || detail.operationPending}
            >
              {detail.status === "confirmed" && (
                <>
                  <button
                    id="admin-reschedule-trigger"
                    className="button secondary"
                    onClick={() => {
                      setMoving(true);
                      setSelected(null);
                      setHostId("");
                      setError("");
                      setConfirmAction(null);
                    }}
                  >
                    <CalendarDays size={14} aria-hidden="true" />
                    {moving
                      ? "Keep current host and time"
                      : "Change host or reschedule"}
                  </button>
                  <button
                    className="button secondary"
                    onClick={() =>
                      document.getElementById("admin-meeting-notes")?.focus()
                    }
                  >
                    Edit notes
                  </button>
                  <button
                    className="button secondary admin-cancel-action"
                    onClick={() => setConfirmAction("cancel")}
                  >
                    Cancel meeting
                  </button>
                </>
              )}
              <button
                className="button secondary admin-delete-action"
                onClick={() => setConfirmAction("delete")}
              >
                Delete meeting
              </button>
            </fieldset>
          )
        }
        description={
          moving && detail
            ? `${detail.lead?.companyName || "Meeting"} · ${detail.lead?.fullName || "Client"} · Choose a new host and time (IST)`
            : "Calendar changes notify the client and host. All times are IST."
        }
        open={creating || detail !== null}
        onClose={moving ? cancelReschedule : close}
      >
        <fieldset className="admin-fields" disabled={busy}>
          {moving && error && (
            <p role="alert" className="admin-error">
              {error}
            </p>
          )}
          {confirmAction && (
            <div className="admin-error" id="admin-meeting-confirmation">
              <p>
                {confirmAction === "delete"
                  ? "Remove the Google event and hide this meeting from the workspace?"
                  : "Cancel this meeting and notify attendees?"}
              </p>
              <div className="admin-actions" style={{ marginTop: 15 }}>
                <button
                  className="button admin-danger"
                  onClick={() => void write(confirmAction)}
                >
                  Confirm {confirmAction}
                </button>
                <button
                  className="admin-link"
                  onClick={() => setConfirmAction(null)}
                >
                  Keep meeting
                </button>
              </div>
            </div>
          )}
          {detail && !moving && (
            <>
              <MeetingDetailsCard key={detail._id} meeting={detail} />
              {(["completed", "transcribed", "analyzed"].includes(
                detail.status,
              ) ||
                detail.fathomMeetingId) && (
                <MeetingAutomation
                  key={detail._id}
                  meetingId={detail._id}
                  meeting={detail}
                />
              )}
              {!["completed", "transcribed", "analyzed"].includes(
                detail.status,
              ) &&
                !detail.fathomMeetingId && <MeetingTimeline meeting={detail} />}
            </>
          )}
          {creating && (
            <div className="admin-form-grid">
              <label className="wide">
                Find lead
                <input
                  placeholder="Search name, company or email"
                  value={leadSearch}
                  onChange={(e) => setLeadSearch(e.target.value)}
                />
              </label>
              <label className="wide">
                Lead
                <select
                  required
                  value={leadId}
                  onChange={(e) => setLeadId(e.target.value)}
                >
                  <option value="">Select a lead</option>
                  {leads.map((l) => (
                    <option key={l._id} value={l._id}>
                      {l.fullName} · {l.companyName} · {l.email}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          )}
          {detail?.operationPending ? (
            <div className="admin-error">
              <p>
                A calendar operation needs verification. Retry it before making
                another change.
              </p>
              <button
                className="button secondary"
                onClick={() => void write("retry")}
              >
                Check and retry operation
              </button>
            </div>
          ) : (
            <>
              {(creating || detail?.status === "confirmed") && (
                <>
                  {!moving && (
                    <label>
                      Notes
                      <textarea
                        id="admin-meeting-notes"
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        maxLength={4000}
                      />
                    </label>
                  )}
                  {(creating || moving) && (
                    <div id="admin-meeting-reschedule">
                      <AvailabilityPicker
                        hosts={hosts}
                        hostId={hostId}
                        onHostChange={setHostId}
                        meetingId={detail?._id}
                        selected={selected}
                        onSelect={setSelected}
                        initialDate={
                          detail
                            ? indiaDate(new Date(detail.startUtc))
                            : undefined
                        }
                        refreshKey={availabilityVersion}
                      />
                    </div>
                  )}
                  <div className="admin-form-footer">
                    {moving && (
                      <div className="admin-reschedule-summary">
                        <p>
                          {selected ? (
                            <>
                              <strong>New time: </strong>
                              {ist(selected.startUtc)} · {selected.hostName}
                            </>
                          ) : (
                            "Choose an available time to continue."
                          )}
                        </p>
                        <small>
                          The existing Google Calendar event and Meet link are
                          kept. Attendees receive an updated invitation.
                        </small>
                      </div>
                    )}
                    {moving && (
                      <button
                        className="button secondary"
                        aria-label="Cancel reschedule"
                        onClick={cancelReschedule}
                      >
                        Cancel
                      </button>
                    )}
                    <button
                      className="button"
                      disabled={
                        creating ? !leadId || !selected : moving && !selected
                      }
                      onClick={() => void write("save")}
                    >
                      {busy
                        ? "Saving…"
                        : creating
                          ? "Create meeting"
                          : moving
                            ? "Confirm reschedule"
                            : "Save changes"}
                    </button>
                  </div>
                </>
              )}
            </>
          )}
          {error && !moving && (
            <p role="alert" className="admin-error">
              {error}
            </p>
          )}
          {busy && <p role="status">Updating calendar…</p>}
        </fieldset>
      </Drawer>
    </>
  );
}
