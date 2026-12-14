"use client";
import { useEffect, useRef, useState } from "react";
import { Plus, Pencil, CalendarCheck, Trash2, RotateCcw } from "lucide-react";
import {
  defaultHost,
  hostInput,
  calendarAccessInput,
  normalizeCalendarId,
  type AdminHost,
  type HostInput,
} from "@/shared/admin";
import { adminApi, fromIstInput, istInput } from "./api";
import Drawer from "./Drawer";
import HostSchedulePreview from "./HostSchedulePreview";

export default function Hosts() {
  const [hosts, setHosts] = useState<AdminHost[]>([]),
    [version, setVersion] = useState(0),
    [loading, setLoading] = useState(true),
    [error, setError] = useState("");
  const [editing, setEditing] = useState<AdminHost | "new" | null>(null),
    [form, setForm] = useState<HostInput>(structuredClone(defaultHost));
  const [busy, setBusy] = useState(false),
    [notice, setNotice] = useState("");
  const [includeRemoved, setIncludeRemoved] = useState(false),
    [removing, setRemoving] = useState<AdminHost | null>(null),
    [testing, setTesting] = useState(false),
    [calendarError, setCalendarError] = useState("");
  const [calendarChecks, setCalendarChecks] = useState<
    Record<string, { calendarId: string; ok: boolean; message: string }>
  >({});
  const calendarSection = useRef<HTMLDivElement>(null);
  const calendarFeedback = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (calendarError)
      calendarFeedback.current?.scrollIntoView({ block: "center" });
  }, [calendarError]);
  const [access, setAccess] = useState<{
      calendarId: string;
      message: string;
    } | null>(null),
    [sales, setSales] = useState<{
      email: string | null;
      configured: boolean;
      connected: boolean;
    } | null>(null);
  useEffect(() => {
    let active = true;
    adminApi<{ email: string | null; configured: boolean; connected: boolean }>(
      "google/status",
    )
      .then((status) => {
        if (active) setSales(status);
      })
      .catch(() => {
        /* The workspace banner reports connection errors. */
      });
    return () => {
      active = false;
    };
  }, []);
  useEffect(() => {
    let active = true;
    adminApi<{ hosts: AdminHost[] }>(
      `hosts${includeRemoved ? "?includeRemoved=true" : ""}`,
    )
      .then((data) => {
        if (active) {
          setHosts(data.hosts);
          setLoading(false);
        }
      })
      .catch((e) => {
        if (active) {
          setError(e.message);
          setLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, [version, includeRemoved]);
  const rules = form.availability;
  const changeRules = (patch: Partial<HostInput["availability"]>) =>
    setForm({ ...form, availability: { ...rules, ...patch } });
  function edit(host: AdminHost | "new") {
    setError("");
    setNotice("");
    setAccess(null);
    setCalendarError("");
    setEditing(host);
    setForm(
      host === "new" ? structuredClone(defaultHost) : hostInput.parse(host),
    );
  }
  async function testHostCalendar(host: AdminHost) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await adminApi<{ message: string }>(
        `hosts/${host._id}/test-calendar`,
        { method: "POST", body: "{}" },
      );
      setCalendarChecks((current) => ({
        ...current,
        [host._id]: {
          calendarId: host.calendarId,
          ok: true,
          message: result.message,
        },
      }));
      setNotice(`${host.name}: ${result.message}`);
    } catch (failure) {
      const message = (failure as Error).message;
      setCalendarChecks((current) => ({
        ...current,
        [host._id]: { calendarId: host.calendarId, ok: false, message },
      }));
      setError(message);
    } finally {
      setBusy(false);
    }
  }
  async function toggleHost(host: AdminHost, isActive: boolean) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await adminApi(`hosts/${host._id}`, {
        method: "PATCH",
        body: JSON.stringify(hostInput.parse({ ...host, isActive })),
      });
      setHosts((current) =>
        current.map((entry) =>
          entry._id === host._id ? { ...entry, isActive } : entry,
        ),
      );
      setNotice(
        `${host.name} ${isActive ? "activated" : "deactivated"} for booking.`,
      );
      setVersion((value) => value + 1);
    } catch (failure) {
      setError((failure as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function restoreHost(host: AdminHost) {
    setBusy(true);
    setError("");
    try {
      await adminApi(`hosts/${host._id}/restore`, {
        method: "POST",
        body: "{}",
      });
      setNotice(
        `${host.name} restored as inactive. Edit the host to verify calendar access and activate it.`,
      );
      setVersion((value) => value + 1);
    } catch (failure) {
      setError((failure as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <div className="admin-page-heading">
        <div>
          <span className="eyebrow">PEOPLE & AVAILABILITY</span>
          <h1>Hosts</h1>
          <p>Manage who takes demos and when they are available.</p>
        </div>
        <button className="button" disabled={busy} onClick={() => edit("new")}>
          <Plus size={18} /> Add host
        </button>
      </div>
      {error && (
        <p role="alert" className="admin-error">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="admin-success">
          {notice}
        </p>
      )}
      <label className="admin-checkbox admin-host-filter">
        <input
          type="checkbox"
          disabled={busy}
          checked={includeRemoved}
          onChange={(e) => setIncludeRemoved(e.target.checked)}
        />
        Show deleted hosts
      </label>
      <section className="admin-host-cards" aria-label="Hosts">
        {hosts.map((host) => {
          const check =
            calendarChecks[host._id]?.calendarId === host.calendarId
              ? calendarChecks[host._id]
              : null;
          return (
            <article
              className="admin-card admin-host-card"
              aria-label={host.name + " host"}
              key={host._id}
            >
              <div className="admin-host-card-heading">
                <span className="admin-host-card-avatar" aria-hidden="true">
                  {host.name.slice(0, 2).toUpperCase()}
                </span>
                <div>
                  <h2>{host.name}</h2>
                  <p>{host.email}</p>
                </div>
                <span
                  className={
                    "admin-badge " +
                    (host.deletedAt
                      ? "host-deleted"
                      : host.isActive
                        ? "host-active"
                        : "host-inactive")
                  }
                >
                  {host.deletedAt
                    ? "Deleted"
                    : host.isActive
                      ? "Active"
                      : "Inactive"}
                </span>
              </div>
              <dl className="admin-host-card-summary">
                <div>
                  <dt>Working hours · IST</dt>
                  <dd>
                    {host.availability.workingHours.start}–
                    {host.availability.workingHours.end}
                  </dd>
                </div>
                <div>
                  <dt>Slot duration</dt>
                  <dd>{host.availability.slotDuration} minutes</dd>
                </div>
                <div>
                  <dt>Working days</dt>
                  <dd>
                    {[1, 2, 3, 4, 5, 6, 0]
                      .filter((day) =>
                        host.availability.workingDays.includes(day),
                      )
                      .map(
                        (day) =>
                          ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][
                            day
                          ],
                      )
                      .join(", ")}
                  </dd>
                </div>
                <div>
                  <dt>Breaks</dt>
                  <dd>
                    {host.availability.breaks.length
                      ? host.availability.breaks
                          .map((range) => range.start + "–" + range.end)
                          .join(", ")
                      : "No breaks"}
                  </dd>
                </div>
              </dl>
              <div className="admin-host-calendar-summary">
                <span>Google Calendar</span>
                <code>{host.calendarId}</code>
                <p
                  className={
                    check ? (check.ok ? "is-verified" : "is-unverified") : ""
                  }
                >
                  {check
                    ? check.ok
                      ? "Calendar access verified"
                      : "Calendar access unavailable"
                    : "Calendar access not checked this session"}
                </p>
              </div>
              <div className="admin-host-card-footer">
                {!host.deletedAt && (
                  <label className="admin-checkbox">
                    <input
                      type="checkbox"
                      checked={host.isActive}
                      disabled={busy}
                      onChange={(event) =>
                        void toggleHost(host, event.target.checked)
                      }
                    />
                    Active for booking
                  </label>
                )}
                <div className="admin-actions">
                  {host.deletedAt ? (
                    <button
                      className="admin-link"
                      disabled={busy}
                      onClick={() => void restoreHost(host)}
                    >
                      <RotateCcw size={15} aria-hidden="true" />
                      Restore
                    </button>
                  ) : (
                    <>
                      <button
                        className="button secondary"
                        disabled={busy}
                        onClick={() => edit(host)}
                      >
                        <Pencil size={14} aria-hidden="true" />
                        Edit
                      </button>
                      <button
                        className="admin-link"
                        disabled={busy}
                        onClick={() => void testHostCalendar(host)}
                      >
                        <CalendarCheck size={14} aria-hidden="true" />
                        Test access
                      </button>
                      <button
                        className="admin-link admin-host-delete"
                        disabled={busy}
                        onClick={() => {
                          setError("");
                          setRemoving(host);
                        }}
                      >
                        <Trash2 size={14} aria-hidden="true" />
                        Delete
                      </button>
                    </>
                  )}
                </div>
              </div>
            </article>
          );
        })}
      </section>
      {loading ? (
        <p role="status" className="admin-empty">
          Loading hosts...
        </p>
      ) : (
        !hosts.length && (
          <div className="admin-card admin-host-empty">
            <h2>No hosts yet</h2>
            <p>Add a host to start offering demo slots.</p>
          </div>
        )
      )}
      <Drawer
        title={
          editing === "new"
            ? "Add a host"
            : editing
              ? `Edit host · ${editing.name}`
              : "Edit host"
        }
        className="admin-host-drawer"
        badge={
          <span className="admin-host-card-avatar" aria-hidden="true">
            {(form.name || "New").slice(0, 2).toUpperCase()}
          </span>
        }
        footer={
          <>
            <span className="admin-host-save-hint">
              Changes apply after saving.
            </span>
            <button
              type="button"
              className="button secondary"
              disabled={busy}
              onClick={() => setEditing(null)}
            >
              Cancel
            </button>
            <button
              type="submit"
              form="admin-host-form"
              className="button"
              disabled={busy}
            >
              {busy && !testing ? "Saving..." : "Save host"}
            </button>
          </>
        }

        description="Availability changes apply as soon as you save. All times are IST."
        open={editing !== null}
        onClose={() => {
          if (!busy) setEditing(null);
        }}
      >
        <div className="admin-host-editor">
          <form
            id="admin-host-form"
            onSubmit={async (e) => {
              e.preventDefault();
              if (busy) return;
              setError("");
              setCalendarError("");
              setBusy(true);
              try {
                const data = hostInput.parse(form);
                await adminApi(
                  editing === "new"
                    ? "hosts"
                    : `hosts/${(editing as AdminHost)._id}`,
                  {
                    method: editing === "new" ? "POST" : "PATCH",
                    body: JSON.stringify(data),
                  },
                );
                setEditing(null);
                setVersion((v) => v + 1);
                setNotice("Host settings saved.");
              } catch (e) {
                setAccess(null);
                const message = (e as Error).message;
                if (
                  /\[(?:CALENDAR_NOT_CONNECTED|CALENDAR_NOT_SHARED|GOOGLE_[A-Z0-9_]+|RATE_LIMITED)\]/.test(
                    message,
                  )
                ) {
                  setCalendarError(message);
                  calendarSection.current?.scrollIntoView({ block: "center" });
                } else setError(message);
              } finally {
                setBusy(false);
              }
            }}
          >
            <fieldset disabled={busy} className="admin-fields">
              <button
                type="button"
                className="admin-link admin-host-preview-jump"
                onClick={() =>
                  document
                    .getElementById("admin-host-schedule-preview")
                    ?.scrollIntoView({ block: "start" })
                }
              >
                View schedule preview
              </button>
              <div className="admin-form-grid">
                <label>
                  Name
                  <input
                    required
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                  />
                </label>
                <label>
                  Email
                  <input
                    type="email"
                    required
                    value={form.email}
                    onChange={(e) => {
                      const email = e.target.value;
                      setAccess(null);
                      setCalendarError("");
                      setForm({
                        ...form,
                        email,
                        calendarId:
                          !form.calendarId || form.calendarId === form.email
                            ? email
                            : form.calendarId,
                      });
                    }}
                  />
                </label>
                <label className="wide">
                  Google Calendar ID
                  <input
                    required
                    placeholder="Calendar ID or Google Calendar embed link"
                    value={form.calendarId}
                    onChange={(e) => {
                      setAccess(null);
                      setCalendarError("");
                      setForm({ ...form, calendarId: e.target.value });
                    }}
                  />
                  <small>
                    Paste the Calendar ID or embed link. The ID is extracted
                    when you test or save.
                  </small>
                </label>
                <div
                  className="wide admin-calendar-connect"
                  ref={calendarSection}
                >
                  <h3>Calendar connection</h3>
                  <p>
                    Complete these steps once per engineer, using a computer.
                  </p>
                  <ol
                    className="admin-calendar-steps"
                    aria-label="Calendar connection steps"
                  >
                    <li>
                      Sign in to{" "}
                      <a
                        href="https://calendar.google.com/"
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        Google Calendar
                      </a>{" "}
                      with the <strong>engineer&apos;s Google account</strong>.
                    </li>
                    <li>
                      Under <strong>My calendars</strong>, find the
                      engineer&apos;s calendar. Click its three-dot menu, then{" "}
                      <strong>Settings and sharing</strong>.
                    </li>
                    <li>
                      Open <strong>Shared with</strong> (sometimes called{" "}
                      <strong>Share with specific people or groups</strong>),
                      then click <strong>Add people and groups</strong>.
                    </li>
                    <li>
                      Enter{" "}
                      <strong>
                        {sales?.email || "your sales Google account"}
                      </strong>
                      . Choose <strong>See event details</strong> (or{" "}
                      <strong>See all event details</strong>), then click{" "}
                      <strong>Send</strong>.
                    </li>
                    <li>
                      Sign in to the <strong>sales account</strong>, open the
                      calendar-sharing email, and click its link to add the
                      engineer&apos;s calendar.
                    </li>
                    <li>
                      In the engineer&apos;s calendar settings, open{" "}
                      <strong>Integrate calendar</strong>. Copy{" "}
                      <strong>Calendar ID</strong> into the Google Calendar ID
                      field above.
                    </li>
                    <li>
                      Return here and click{" "}
                      <strong>Test calendar access</strong>. When it succeeds,
                      click <strong>Save host</strong>.
                    </li>
                  </ol>
                  <p className="admin-muted">
                    Connect the sales Google account below if prompted. The
                    sales account organizes meetings and invites the engineer.
                    If sharing is restricted, ask your Google Workspace
                    administrator to allow it.
                  </p>
                  <p>
                    <a
                      className="admin-link"
                      href="https://support.google.com/calendar/answer/37082?hl=en"
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      Google&apos;s calendar-sharing guide
                    </a>
                  </p>
                  {sales && (!sales.connected || !sales.configured) && (
                    <p>
                      <a className="admin-link" href="/auth/google/connect">
                        Connect sales Google account
                      </a>
                    </p>
                  )}
                  <button
                    type="button"
                    className="button secondary"
                    disabled={busy || !form.calendarId.trim()}
                    onClick={async () => {
                      setBusy(true);
                      setTesting(true);
                      setError("");
                      setCalendarError("");
                      setAccess(null);
                      try {
                        const input = calendarAccessInput.parse({
                          calendarId: form.calendarId,
                        });
                        const result = await adminApi<{
                          calendarId: string;
                          message: string;
                        }>("hosts/test-calendar", {
                          method: "POST",
                          body: JSON.stringify(input),
                        });
                        setForm((current) => ({
                          ...current,
                          calendarId: result.calendarId,
                        }));
                        setAccess(result);
                      } catch (e) {
                        setCalendarError((e as Error).message);
                      } finally {
                        setBusy(false);
                        setTesting(false);
                      }
                    }}
                  >
                    <CalendarCheck size={16} />{" "}
                    {testing ? "Checking calendar…" : "Test calendar access"}
                  </button>
                  {calendarError && (
                    <p
                      role="alert"
                      className="admin-error"
                      ref={calendarFeedback}
                    >
                      {calendarError}
                    </p>
                  )}
                  {access &&
                    access.calendarId ===
                      normalizeCalendarId(form.calendarId) && (
                      <p role="status" className="admin-success">
                        Calendar access verified. {access.message}
                      </p>
                    )}
                  <p className="admin-muted">
                    Active hosts need a verified calendar when added,
                    reactivated, or assigned a different calendar. Leave Active
                    host unchecked to save the details and connect later.
                  </p>
                </div>
                <label>
                  Meeting duration
                  <select
                    value={rules.slotDuration}
                    onChange={(e) =>
                      changeRules({
                        slotDuration: Number(e.target.value) as 30 | 60,
                      })
                    }
                  >
                    <option value={30}>30 minutes</option>
                    <option value={60}>1 hour</option>
                  </select>
                </label>
                <label className="admin-checkbox">
                  <input
                    type="checkbox"
                    checked={form.isActive}
                    onChange={(e) =>
                      setForm({ ...form, isActive: e.target.checked })
                    }
                  />{" "}
                  Active host
                </label>
              </div>
              <h3>Working days</h3>
              <div className="admin-days">
                {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map(
                  (day, index) => (
                    <label key={day}>
                      <input
                        type="checkbox"
                        checked={rules.workingDays.includes(index)}
                        onChange={(e) =>
                          changeRules({
                            workingDays: e.target.checked
                              ? [...rules.workingDays, index].sort()
                              : rules.workingDays.filter((d) => d !== index),
                          })
                        }
                      />
                      {day}
                    </label>
                  ),
                )}
              </div>
              <div className="admin-form-grid">
                <label>
                  Start time
                  <input
                    type="time"
                    required
                    value={rules.workingHours.start}
                    onChange={(e) =>
                      changeRules({
                        workingHours: {
                          ...rules.workingHours,
                          start: e.target.value,
                        },
                      })
                    }
                  />
                </label>
                <label>
                  End time
                  <input
                    type="time"
                    required
                    value={rules.workingHours.end}
                    onChange={(e) =>
                      changeRules({
                        workingHours: {
                          ...rules.workingHours,
                          end: e.target.value,
                        },
                      })
                    }
                  />
                </label>
              </div>
              <h3>Breaks</h3>
              {rules.breaks.map((b, index) => (
                <div className="admin-range" key={index}>
                  <label>
                    Break start
                    <input
                      type="time"
                      required
                      value={b.start}
                      onChange={(e) =>
                        changeRules({
                          breaks: rules.breaks.map((v, i) =>
                            i === index ? { ...v, start: e.target.value } : v,
                          ),
                        })
                      }
                    />
                  </label>
                  <label>
                    Break end
                    <input
                      type="time"
                      required
                      value={b.end}
                      onChange={(e) =>
                        changeRules({
                          breaks: rules.breaks.map((v, i) =>
                            i === index ? { ...v, end: e.target.value } : v,
                          ),
                        })
                      }
                    />
                  </label>
                  <button
                    type="button"
                    className="admin-link"
                    onClick={() =>
                      changeRules({
                        breaks: rules.breaks.filter((_, i) => i !== index),
                      })
                    }
                  >
                    Remove
                  </button>
                </div>
              ))}
              <button
                type="button"
                className="admin-link"
                onClick={() =>
                  changeRules({
                    breaks: [...rules.breaks, { start: "13:00", end: "15:00" }],
                  })
                }
              >
                + Add break
              </button>
              <div className="admin-form-grid">
                {(
                  [
                    ["bufferMinutes", "Buffer (minutes)", 120],
                    ["minNoticeHours", "Minimum notice (hours)", 168],
                    ["maxDaysAhead", "Booking horizon (days)", 90],
                  ] as const
                ).map(([key, label, max]) => (
                  <label key={key}>
                    {label}
                    <input
                      type="number"
                      min={key === "maxDaysAhead" ? 1 : 0}
                      max={max}
                      required
                      value={rules[key]}
                      onChange={(e) =>
                        changeRules({ [key]: Number(e.target.value) })
                      }
                    />
                  </label>
                ))}
              </div>
              <h3>Time off</h3>
              <p className="admin-muted">
                Optional date and time ranges, in IST.
              </p>
              {form.timeOff.map((range, index) => (
                <div className="admin-range" key={index}>
                  <label>
                    From
                    <input
                      type="datetime-local"
                      required
                      value={istInput(range.startUtc)}
                      onChange={(e) => {
                        if (e.target.value)
                          setForm({
                            ...form,
                            timeOff: form.timeOff.map((v, i) =>
                              i === index
                                ? {
                                    ...v,
                                    startUtc: fromIstInput(e.target.value),
                                  }
                                : v,
                            ),
                          });
                      }}
                    />
                  </label>
                  <label>
                    Until
                    <input
                      type="datetime-local"
                      required
                      value={istInput(range.endUtc)}
                      onChange={(e) => {
                        if (e.target.value)
                          setForm({
                            ...form,
                            timeOff: form.timeOff.map((v, i) =>
                              i === index
                                ? { ...v, endUtc: fromIstInput(e.target.value) }
                                : v,
                            ),
                          });
                      }}
                    />
                  </label>
                  <button
                    type="button"
                    className="admin-link"
                    onClick={() =>
                      setForm({
                        ...form,
                        timeOff: form.timeOff.filter((_, i) => i !== index),
                      })
                    }
                  >
                    Remove
                  </button>
                </div>
              ))}
              <button
                type="button"
                className="admin-link"
                onClick={() => {
                  const start = new Date();
                  start.setUTCMinutes(0, 0, 0);
                  setForm({
                    ...form,
                    timeOff: [
                      ...form.timeOff,
                      {
                        startUtc: start.toISOString(),
                        endUtc: new Date(
                          start.getTime() + 86400000,
                        ).toISOString(),
                      },
                    ],
                  });
                }}
              >
                + Add time off
              </button>
              {error && (
                <p role="alert" className="admin-error">
                  {error}
                </p>
              )}
            </fieldset>
          </form>
          <HostSchedulePreview form={form} />
        </div>
      </Drawer>
      <Drawer
        title="Delete host"
        description="Remove this engineer from future bookings while keeping meeting history."
        open={removing !== null}
        onClose={() => {
          if (!busy) setRemoving(null);
        }}
      >
        {removing && (
          <>
            <p>
              Delete <strong>{removing.name}</strong> ({removing.email})?
            </p>
            <p className="admin-muted">
              Their available slots will disappear immediately. Existing
              meetings, invitations and calendar events will stay in place. You
              can restore the host from Show deleted hosts.
            </p>
            {error && (
              <p role="alert" className="admin-error">
                {error}
              </p>
            )}
            <div className="admin-form-footer">
              <button
                className="button admin-danger"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  setError("");
                  try {
                    await adminApi(`hosts/${removing._id}`, {
                      method: "DELETE",
                    });
                    setNotice(
                      `${removing.name} deleted from booking. Existing meetings are preserved.`,
                    );
                    setRemoving(null);
                    setVersion((v) => v + 1);
                  } catch (e) {
                    setError((e as Error).message);
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                {busy ? "Deleting…" : "Delete host"}
              </button>
              <button
                className="button secondary"
                disabled={busy}
                onClick={() => setRemoving(null)}
              >
                Keep host
              </button>
            </div>
          </>
        )}
      </Drawer>
    </>
  );
}
