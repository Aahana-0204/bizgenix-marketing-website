"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Video, Info, RefreshCw, Link2, ExternalLink } from "lucide-react";
import type { RecordingView } from "@/shared/post-meeting";
import type { AdminMeeting } from "@/shared/admin";
import { adminApi, ist } from "./api";
import Drawer from "./Drawer";
export default function Recordings() {
  const [recordings, setRecordings] = useState<RecordingView[]>([]),
    [page, setPage] = useState(1),
    [total, setTotal] = useState(0),
    [state, setState] = useState(""),
    [version, setVersion] = useState(0),
    [selected, setSelected] = useState<RecordingView | null>(null),
    [query, setQuery] = useState(""),
    [meetings, setMeetings] = useState<AdminMeeting[]>([]),
    [meetingId, setMeetingId] = useState(""),
    [googleEventId, setGoogleEventId] = useState(""),
    [mode, setMode] = useState("meeting"),
    [busy, setBusy] = useState(false),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(""),
    [notice, setNotice] = useState("");
  const reload = () => {
    setLoading(true);
    setError("");
    setVersion((v) => v + 1);
  };
  const changeView = (next: string) => {
    if (state === next && page === 1) return;
    setLoading(true);
    setError("");
    setState(next);
    setPage(1);
  };
  useEffect(() => {
    let live = true;
    adminApi<{ recordings: RecordingView[]; total: number }>(
      `recordings?${new URLSearchParams({ page: String(page), ...(state ? { state } : {}) })}`,
    )
      .then((data) => {
        if (live) {
          setRecordings(data.recordings);
          setTotal(data.total);
          setLoading(false);
        }
      })
      .catch((e) => {
        if (live) {
          setError(e.message);
          setLoading(false);
        }
      });
    return () => {
      live = false;
    };
  }, [page, state, version]);
  useEffect(() => {
    if (!selected) return;
    const controller = new AbortController(),
      timer = setTimeout(() => {
        adminApi<{ meetings: AdminMeeting[] }>(
          `meetings?search=${encodeURIComponent(query)}`,
          { signal: controller.signal },
        )
          .then((data) =>
            setMeetings(
              data.meetings.filter((m) =>
                ["confirmed", "completed", "transcribed", "analyzed"].includes(
                  m.status,
                ),
              ),
            ),
          )
          .catch((e) => {
            if (!controller.signal.aborted) setError(e.message);
          });
      }, 250);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [selected, query]);
  return (
    <div className="admin-recordings-page">
      <div className="admin-page-heading">
        <div>
          <span className="eyebrow">POST-MEETING WORKSPACE</span>
          <h1>Recordings</h1>
          <p>
            Review recordings that could not be linked safely or need another
            processing attempt.
          </p>
        </div>
        <button
          className="admin-secondary"
          disabled={loading || busy}
          onClick={reload}
        >
          <RefreshCw size={15} /> Refresh recordings
        </button>
      </div>
      <nav className="admin-recording-tabs" aria-label="Recording views">
        <button
          aria-current={state !== "matched" ? "page" : undefined}
          onClick={() => changeView("")}
        >
          Needs attention
        </button>
        <button
          aria-current={state === "matched" ? "page" : undefined}
          onClick={() => changeView("matched")}
        >
          Matched
        </button>
        <span>Fathom recordings / IST</span>
      </nav>
      <aside className="admin-recording-info">
        <Info size={19} />
        <div>
          <strong>
            {state === "matched"
              ? "Linked to your meetings"
              : "Why does a recording need attention?"}
          </strong>
          <p>
            {state === "matched"
              ? "These recordings have been linked to a booking. Open the meeting to review its transcript and analysis."
              : "A recording needs review when its Meet link or calendar event cannot be matched safely, or processing fails. Check the reason below, then link it to the correct meeting or retry processing."}
          </p>
        </div>
      </aside>
      <div className="admin-filters">
        <label>
          Processing state
          <select value={state} onChange={(e) => changeView(e.target.value)}>
            <option value="">Needs attention</option>
            {["unmatched", "failed", "pending", "matched"].map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
      </div>
      {error && !selected && (
        <p role="alert" className="admin-error">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="admin-success">
          {notice}
        </p>
      )}
      <section
        className="admin-card admin-recording-card"
        aria-label={
          state === "matched" ? "Matched recordings" : "Unmatched recordings"
        }
      >
        <div className="admin-recording-card-heading">
          <div>
            <Video size={18} />
            <h2>
              {state === "matched"
                ? "Matched recordings"
                : "Recordings to review"}
            </h2>
          </div>
          <span>{loading ? "Loading..." : `${total} recordings`}</span>
        </div>
        <div className="admin-table-wrap">
          <table>
            <thead>
              <tr>
                <th>Fathom recording title</th>
                <th>Scheduled time · IST</th>
                <th>State / reason</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {!loading &&
                recordings.map((recording) => (
                  <tr key={recording._id}>
                    <td>
                      <div className="admin-recording-title">
                        <span className="admin-recording-icon">
                          <Video size={17} />
                        </span>
                        <strong>{recording.title}</strong>
                      </div>
                      <small>Recording {recording._id}</small>
                      {recording.fathomUrl.startsWith("https://") && (
                        <a
                          className="admin-link"
                          href={recording.fathomUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          Open in Fathom <ExternalLink size={12} />
                        </a>
                      )}
                    </td>
                    <td>{ist(recording.scheduledStartUtc)}</td>
                    <td>
                      <span className={`admin-badge ${recording.state}`}>
                        {recording.state}
                      </span>
                      <small className="admin-reason">
                        {recording.reason ||
                          (recording.state === "matched"
                            ? "Linked successfully"
                            : "Waiting for processing")}
                      </small>
                      {recording.matchedMeetingId && (
                        <Link
                          className="admin-link"
                          href={`/admin/meetings?meeting=${encodeURIComponent(recording.matchedMeetingId)}`}
                        >
                          View meeting
                        </Link>
                      )}
                    </td>
                    <td>
                      <div className="admin-actions">
                        <button
                          className="admin-recording-match"
                          disabled={busy}
                          onClick={() => {
                            setSelected(recording);
                            setMeetingId("");
                            setGoogleEventId("");
                            setQuery("");
                            setMeetings([]);
                            setMode("meeting");
                            setError("");
                          }}
                        >
                          <Link2 size={14} /> Link recording
                        </button>
                        <button
                          className="admin-link"
                          disabled={busy || recording.state === "pending"}
                          onClick={async () => {
                            setBusy(true);
                            setError("");
                            try {
                              await adminApi(
                                `recordings/${recording._id}/retry`,
                                {
                                  method: "POST",
                                  body: "{}",
                                },
                              );
                              setNotice("Recording queued for processing.");
                              setVersion((v) => v + 1);
                            } catch (e) {
                              setError((e as Error).message);
                            } finally {
                              setBusy(false);
                            }
                          }}
                        >
                          Retry processing
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
          {loading ? (
            <p role="status" className="admin-empty">
              Loading recordings…
            </p>
          ) : (
            !recordings.length && (
              <p className="admin-empty">
                {state === "matched"
                  ? "No matched recordings yet."
                  : "No recordings need attention."}
              </p>
            )
          )}
        </div>
      </section>
      <div className="admin-pagination">
        <span>
          {total} recordings · Page {page}
        </span>
        <div className="admin-actions">
          <button
            className="admin-link"
            disabled={page === 1}
            onClick={() => {
              setLoading(true);
              setError("");
              setPage((p) => p - 1);
            }}
          >
            Previous
          </button>
          <button
            className="admin-link"
            disabled={page * 30 >= total}
            onClick={() => {
              setLoading(true);
              setError("");
              setPage((p) => p + 1);
            }}
          >
            Next
          </button>
        </div>
      </div>
      <Drawer
        className="admin-recording-drawer"
        title="Link recording"
        description="Choose the existing meeting this recording belongs to. This will fetch the transcript and queue analysis."
        open={selected !== null}
        onClose={() => {
          if (!busy) setSelected(null);
        }}
      >
        <form
          className="admin-editor"
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            setError("");
            try {
              await adminApi(`recordings/${selected!._id}/link`, {
                method: "POST",
                body: JSON.stringify(
                  mode === "meeting" ? { meetingId } : { googleEventId },
                ),
              });
              setSelected(null);
              setNotice("Recording linked and queued for processing.");
              setVersion((v) => v + 1);
            } catch (e) {
              setError((e as Error).message);
            } finally {
              setBusy(false);
            }
          }}
        >
          <div className="admin-recording-selected">
            <Video size={20} />
            <div>
              <strong>{selected?.title}</strong>
              <small>Recording {selected?._id}</small>
              <small>{selected ? ist(selected.scheduledStartUtc) : ""}</small>
            </div>
          </div>
          <label>
            Link using
            <select
              disabled={busy}
              value={mode}
              onChange={(e) => setMode(e.target.value)}
            >
              <option value="meeting">Existing meeting</option>
              <option value="event">Google calendar event ID</option>
            </select>
          </label>
          {mode === "meeting" ? (
            <>
              <label>
                Search meetings
                <input
                  disabled={busy}
                  placeholder="Lead, company or email"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
              </label>
              <label>
                Meeting
                <select
                  disabled={busy}
                  required
                  value={meetingId}
                  onChange={(e) => setMeetingId(e.target.value)}
                >
                  <option value="">Choose a meeting</option>
                  {meetings.map((m) => (
                    <option value={m._id} key={m._id}>
                      {m.lead?.fullName} · {m.lead?.companyName} ·{" "}
                      {ist(m.startUtc)}
                    </option>
                  ))}
                </select>
              </label>
            </>
          ) : (
            <label>
              Google event ID
              <input
                disabled={busy}
                required
                value={googleEventId}
                onChange={(e) => setGoogleEventId(e.target.value)}
              />
            </label>
          )}
          {error && (
            <p role="alert" className="admin-error">
              {error}
            </p>
          )}
          <button className="button" disabled={busy}>
            {busy ? "Linking…" : "Link and process"}
          </button>
        </form>
      </Drawer>
    </div>
  );
}
