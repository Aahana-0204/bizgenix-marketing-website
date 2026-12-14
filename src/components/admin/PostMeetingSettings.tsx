"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  CalendarDays,
  Video,
  Mail,
  RefreshCw,
  ArrowUpRight,
  ShieldCheck,
  Bell,
  Info,
} from "lucide-react";
import { adminApi } from "./api";
import AdminAccounts from "./AdminAccounts";
import ThemeSettings from "./ThemeSettings";
import {
  defaultEmailTemplate,
  emailTemplateInput,
} from "@/shared/post-meeting";
type Config = {
  fathom: boolean;
  webhook: boolean;
  llm: boolean;
  email: boolean;
};
type GoogleStatus = {
  connected: boolean;
  configured: boolean;
  needsReconnect: boolean;
  email: string | null;
  lastErrorCode: string | null;
};
export default function PostMeetingSettings() {
  const [template, setTemplate] = useState(defaultEmailTemplate),
    [config, setConfig] = useState<Config | null>(null),
    [google, setGoogle] = useState<GoogleStatus | null>(null),
    [loading, setLoading] = useState(true),
    [checking, setChecking] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [googleError, setGoogleError] = useState(""),
    [notice, setNotice] = useState("");
  const subjectRef = useRef<HTMLInputElement>(null),
    bodyRef = useRef<HTMLTextAreaElement>(null),
    targetRef = useRef<"subject" | "text">("text");
  useEffect(() => {
    let live = true;
    adminApi<{ template: typeof defaultEmailTemplate; configuration: Config }>(
      "settings/post-meeting",
    )
      .then((data) => {
        if (live) {
          setTemplate(data.template);
          setConfig(data.configuration);
          setLoading(false);
        }
      })
      .catch((e) => {
        if (live) {
          setError(e.message);
          setLoading(false);
        }
      });
    adminApi<GoogleStatus>("google/status")
      .then((data) => {
        if (live) setGoogle(data);
      })
      .catch((e) => {
        if (live) setGoogleError(e.message);
      });
    return () => {
      live = false;
    };
  }, []);
  const preview = (value: string) =>
    value.replace(
      /\{\{\s*(name|company|host|date)\s*\}\}/g,
      (_, key: string) =>
        ({
          name: "Alex",
          company: "Example Company",
          host: "Khushi",
          date: "14 Dec 2026",
        })[key as "name"],
    );
  const connected =
    google?.connected && google.configured && !google.needsReconnect;
  const insert = (key: string) => {
    const field = targetRef.current,
      element = field === "subject" ? subjectRef.current : bodyRef.current;
    const value = template[field],
      start = element?.selectionStart ?? value.length,
      end = element?.selectionEnd ?? start,
      token = `{{${key}}}`;
    if (
      value.length - (end - start) + token.length >
      (field === "subject" ? 200 : 20000)
    )
      return;
    setTemplate({
      ...template,
      [field]: value.slice(0, start) + token + value.slice(end),
    });
    setNotice("");
    requestAnimationFrame(() => {
      element?.focus();
      element?.setSelectionRange(start + token.length, start + token.length);
    });
  };
  const refresh = async () => {
    setChecking(true);
    setError("");
    setGoogleError("");
    const results = await Promise.allSettled([
      adminApi<{ configuration: Config }>("settings/post-meeting"),
      adminApi<GoogleStatus>("google/status"),
    ]);
    if (results[0].status === "fulfilled")
      setConfig(results[0].value.configuration);
    else {
      setConfig(null);
      setError(results[0].reason.message);
    }
    if (results[1].status === "fulfilled") setGoogle(results[1].value);
    else {
      setGoogle(null);
      setGoogleError(results[1].reason.message);
    }
    setChecking(false);
  };
  return (
    <div className="admin-settings-page">
      <div className="admin-page-heading">
        <div>
          <span className="eyebrow">WORKSPACE PREFERENCES</span>
          <h1>Settings</h1>
          <p>Manage your connections and the follow-up your clients receive.</p>
        </div>
        <button
          className="button"
          type="submit"
          form="admin-email-template"
          disabled={loading || busy || !config}
        >
          {busy ? "Saving..." : "Save template"}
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
      <div className="admin-settings-connections">
        <section
          className="admin-card admin-settings-connection"
          aria-labelledby="google-settings-title"
        >
          <header>
            <span className="admin-settings-icon">
              <CalendarDays size={20} />
            </span>
            <div>
              <h2 id="google-settings-title">Google sales account</h2>
              <p>Calendar invitations and Google Meet</p>
            </div>
            <span
              className={`admin-badge ${connected ? "confirmed" : "pending"}`}
            >
              {googleError
                ? "Status unavailable"
                : !google
                  ? "Checking..."
                  : connected
                    ? "Connected"
                    : google.needsReconnect
                      ? "Reconnect required"
                      : "Not connected"}
            </span>
          </header>
          <dl>
            <div>
              <dt>Sales email</dt>
              <dd>{google?.email || "Not available"}</dd>
            </div>
            <div>
              <dt>Connection status</dt>
              <dd>
                {googleError ||
                  google?.lastErrorCode ||
                  (connected
                    ? "Connected; no reconnect required"
                    : google?.needsReconnect
                      ? "Authorization needs renewing"
                      : google?.configured
                        ? "Connect your sales account"
                        : google
                          ? "OAuth configuration required"
                          : "Checking connection...")}
              </dd>
            </div>
          </dl>
          <footer>
            <span>Hosts share their calendars with this account.</span>
            <a className="button secondary" href="/auth/google/connect">
              {connected || google?.needsReconnect
                ? "Reconnect Google"
                : "Connect Google"}
              <ArrowUpRight size={14} />
            </a>
          </footer>
        </section>
        <section
          className="admin-card admin-settings-connection"
          aria-labelledby="fathom-settings-title"
        >
          <header>
            <span className="admin-settings-icon">
              <Video size={20} />
            </span>
            <div>
              <h2 id="fathom-settings-title">Fathom</h2>
              <p>Recording and transcript ingestion</p>
            </div>
            <span
              className={`admin-badge ${config?.fathom && config.webhook ? "confirmed" : "pending"}`}
            >
              {!config
                ? "Status unavailable"
                : config.fathom && config.webhook
                  ? "Configured"
                  : "Needs configuration"}
            </span>
          </header>
          <dl>
            <div>
              <dt>Fathom API</dt>
              <dd>
                {!config
                  ? "Not available"
                  : config.fathom
                    ? "Key configured"
                    : "Key not configured"}
              </dd>
            </div>
            <div>
              <dt>Webhook signing</dt>
              <dd>
                {!config
                  ? "Not available"
                  : config.webhook
                    ? "Secret configured"
                    : "Secret not configured"}
              </dd>
            </div>
          </dl>
          <p className="admin-settings-caption">
            Configuration does not confirm a live delivery. Review received
            recordings in the Recordings workspace.
          </p>
          <footer>
            <code>/api/webhooks/fathom</code>
            <button
              className="admin-settings-outline"
              disabled={checking || loading}
              onClick={refresh}
            >
              <RefreshCw size={14} />
              {checking ? "Checking..." : "Refresh status"}
            </button>
          </footer>
        </section>
      </div>
      <section
        className="admin-card admin-settings-email"
        aria-labelledby="email-settings-title"
      >
        <header className="admin-settings-section-heading">
          <div>
            <Mail size={19} />
            <div>
              <h2 id="email-settings-title">Email templates</h2>
              <p>
                Sent once after the meeting to the client&apos;s Work email from
                the booking form.
              </p>
            </div>
          </div>
          <div
            className="admin-settings-variables"
            aria-label="Insert template variable"
          >
            {["name", "host", "company", "date"].map((key) => (
              <button
                key={key}
                type="button"
                disabled={loading || busy || !config}
                onClick={() => insert(key)}
                aria-label={`Insert ${key} variable`}
              >{`{{${key}}}`}</button>
            ))}
          </div>
        </header>
        <div className="admin-settings-email-grid">
          <form
            id="admin-email-template"
            className="admin-settings-editor"
            onSubmit={async (e) => {
              e.preventDefault();
              setError("");
              setNotice("");
              const result = emailTemplateInput.safeParse(template);
              if (!result.success) {
                setError(
                  result.error.issues.map((issue) => issue.message).join(" "),
                );
                return;
              }
              setBusy(true);
              try {
                const saved = await adminApi<{
                  template: typeof defaultEmailTemplate;
                }>("settings/post-meeting", {
                  method: "PATCH",
                  body: JSON.stringify(result.data),
                });
                setTemplate(saved.template);
                setNotice(
                  "Template saved. Messages already attempted keep their original content for safe retries.",
                );
              } catch (e) {
                setError((e as Error).message);
              } finally {
                setBusy(false);
              }
            }}
          >
            <h3>Thank-you email</h3>
            <p className="admin-settings-caption">
              Recipient: the Work email the client entered when booking. The
              message is sent from your configured sales sender.
            </p>
            <label>
              Subject
              <input
                ref={subjectRef}
                required
                maxLength={200}
                disabled={loading || busy || !config}
                value={template.subject}
                onFocus={() => {
                  targetRef.current = "subject";
                }}
                onChange={(e) => {
                  setTemplate({ ...template, subject: e.target.value });
                  setNotice("");
                }}
              />
            </label>
            <label>
              Email body
              <textarea
                ref={bodyRef}
                required
                rows={12}
                maxLength={20000}
                disabled={loading || busy || !config}
                value={template.text}
                onFocus={() => {
                  targetRef.current = "text";
                }}
                onChange={(e) => {
                  setTemplate({ ...template, text: e.target.value });
                  setNotice("");
                }}
              />
            </label>
            <p className="admin-settings-caption">
              Use {"{{name}}, {{company}}, {{host}} and {{date}}"}. Sent as
              plain text using your configured sender.
            </p>
          </form>
          <section
            className="admin-settings-preview"
            aria-labelledby="email-preview-title"
          >
            <div className="admin-settings-preview-heading">
              <h3 id="email-preview-title">Live preview</h3>
              <span>Sample client</span>
            </div>
            <div className="admin-settings-email-preview">
              <div className="admin-settings-preview-recipient">
                <span className="admin-settings-avatar">A</span>
                <div>
                  <strong>Bizgenix AI</strong>
                  <small>To: alex@example.com (sample Work email)</small>
                </div>
              </div>
              <strong>{preview(template.subject)}</strong>
              <pre>{preview(template.text)}</pre>
            </div>
            <p className="admin-settings-caption">
              Preview uses sample details. Real messages use the client and host
              from the booking.
            </p>
          </section>
        </div>
      </section>
      <AdminAccounts />
      <div className="admin-settings-bottom">
        <section
          className="admin-card"
          aria-labelledby="delivery-settings-title"
        >
          <div className="admin-settings-section-heading">
            <div>
              <Bell size={19} />
              <div>
                <h2 id="delivery-settings-title">Delivery and notifications</h2>
                <p>Current post-meeting workflow</p>
              </div>
            </div>
          </div>
          <dl className="admin-settings-delivery">
            <div>
              <dt>Email provider</dt>
              <dd>
                {!config
                  ? "Not available"
                  : config.email
                    ? "Configured"
                    : "Needs configuration"}
              </dd>
            </div>
            <div>
              <dt>Analysis provider</dt>
              <dd>
                {!config
                  ? "Not available"
                  : config.llm
                    ? "Configured"
                    : "Needs configuration"}
              </dd>
            </div>
          </dl>
          <p className="admin-settings-caption">
            <ShieldCheck size={15} /> Follow-ups use queued delivery with
            duplicate protection.
          </p>
          <Link className="admin-link" href="/admin/recordings">
            Review unmatched recordings <ArrowUpRight size={13} />
          </Link>
        </section>
        <ThemeSettings />
      </div>
      <p className="admin-settings-caption admin-settings-note">
        <Info size={15} /> Integration credentials are managed on the server and
        are never displayed here.
      </p>
    </div>
  );
}
