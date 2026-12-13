"use client";
import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  CalendarDays,
  Users,
  Contact,
  LogOut,
  LayoutDashboard,
  FileText,
  Video,
  Settings,
  Search,
  RotateCw,
  ArrowUpRight,
  ChevronRight,
  CheckCircle2,
  CircleAlert,
} from "lucide-react";
import { adminApi } from "./api";

type Status = {
  connected: boolean;
  configured: boolean;
  needsReconnect: boolean;
  email: string | null;
  lastErrorCode: string | null;
};
const navigation = [
  { route: "dashboard", label: "Dashboard", icon: LayoutDashboard },
  { route: "meetings", label: "Meetings", icon: CalendarDays },
  { route: "leads", label: "Leads", icon: Contact },
  { route: "hosts", label: "Hosts", icon: Users },
  { route: "prompts", label: "Prompts", icon: FileText },
  { route: "recordings", label: "Recordings", icon: Video },
  { route: "settings", label: "Settings", icon: Settings },
];
export default function Shell({
  children,
  email,
}: {
  children: React.ReactNode;
  email: string;
}) {
  const router = useRouter(),
    path = usePathname();
  const [status, setStatus] = useState<Status | null>(null),
    [error, setError] = useState("");
  const active =
    navigation.find((item) => path.includes(item.route)) || navigation[0];
  const connected = Boolean(status?.connected && status.configured);
  const initials = email
    .split("@")[0]
    .split(/[._-]+/)
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
  useEffect(() => {
    let current = true;
    const load = () =>
      adminApi<Status>("google/status")
        .then((value) => {
          if (!current) return;
          setStatus(value);
          if (new URLSearchParams(location.search).get("google") === "failed")
            setError(
              "Google connection failed. Confirm the sales account, callback URL and calendar permissions, then reconnect.",
            );
        })
        .catch((e) => {
          if (current) setError(e.message);
        });
    void load();
    window.addEventListener("focus", load);
    return () => {
      current = false;
      window.removeEventListener("focus", load);
    };
  }, []);
  return (
    <div className="admin-app">
      <a className="admin-skip-link" href="#admin-main">
        Skip to workspace
      </a>
      <aside className="admin-sidebar">
        <Link
          className="admin-brand"
          href="/admin/dashboard"
          aria-label="Bizgenix sales workspace"
        >
          <Image
            src="/brand/bizgenix-logo.png"
            width={180}
            height={61}
            alt="Bizgenix AI"
            className="admin-brand-logo"
            priority
          />
          <span>Sales workspace</span>
        </Link>
        <div className="admin-nav-label">WORKSPACE</div>
        <nav aria-label="Admin navigation">
          {navigation.map(({ route, label, icon: Glyph }) => (
            <Link
              key={route}
              href={`/admin/${route}`}
              aria-current={active.route === route ? "page" : undefined}
            >
              <Glyph size={18} aria-hidden="true" />
              <span>{label}</span>
              {active.route === route && (
                <ChevronRight
                  className="admin-nav-arrow"
                  size={14}
                  aria-hidden="true"
                />
              )}
            </Link>
          ))}
        </nav>
        <div
          className={`admin-calendar-chip ${connected ? "is-connected" : ""}`}
        >
          <span className="admin-status-dot" aria-hidden="true" />
          <div>
            <strong>
              {!status
                ? "Checking calendar"
                : connected
                  ? "Google connected"
                  : status.needsReconnect
                    ? "Reconnect required"
                    : "Calendar not connected"}
            </strong>
            <small>{status?.email || "Sales organizer account"}</small>
          </div>
          {connected ? (
            <CheckCircle2 size={15} aria-hidden="true" />
          ) : (
            <CircleAlert size={15} aria-hidden="true" />
          )}
        </div>
        <div className="admin-account">
          <small>{email}</small>
          <button
            onClick={async () => {
              try {
                await adminApi("auth/logout", { method: "POST", body: "{}" });
                router.replace("/admin/login");
                router.refresh();
              } catch (e) {
                setError((e as Error).message);
              }
            }}
          >
            <LogOut size={16} aria-hidden="true" />
            Sign out
          </button>
          <Link href="/">
            View website <ArrowUpRight size={13} aria-hidden="true" />
          </Link>
        </div>
      </aside>
      <div className="admin-workspace">
        <header className="admin-topbar">
          <div className="admin-breadcrumb">
            <span>Workspace</span>
            <ChevronRight size={14} aria-hidden="true" />
            <strong>{active.label}</strong>
            <small>IST</small>
          </div>
          <div className="admin-topbar-actions">
            <form
              className="admin-global-search"
              action="/admin/meetings"
              method="GET"
              role="search"
            >
              <Search size={16} aria-hidden="true" />
              <input
                type="search"
                name="search"
                aria-label="Search all meetings"
                placeholder="Search leads or companies…"
                maxLength={120}
              />
            </form>
            <button
              className="admin-refresh"
              aria-label="Refresh workspace"
              onClick={() => window.location.reload()}
            >
              <RotateCw size={16} aria-hidden="true" />
              <span>Refresh</span>
            </button>
            <div className="admin-profile" title={email}>
              <span className="admin-avatar">{initials || "A"}</span>
              <span>
                <strong>{email.split("@")[0]}</strong>
                <small>Administrator</small>
              </span>
            </div>
          </div>
        </header>
        <main className="admin-content" id="admin-main">
          {!connected && (
            <div className="admin-banner" role="status">
              <CalendarDays size={20} aria-hidden="true" />
              <span>
                <strong>
                  {!status
                    ? "Checking your sales calendar…"
                    : status.needsReconnect
                      ? "Google Calendar needs reconnecting"
                      : "Connect your sales calendar"}
                </strong>
                <small>
                  {status?.email ||
                    "Connect the organizer account to enable live calendar availability."}
                  {status?.lastErrorCode ? ` · ${status.lastErrorCode}` : ""}
                </small>
              </span>
              {status && (
                <a className="button secondary" href="/auth/google/connect">
                  {status.needsReconnect ? "Reconnect" : "Connect Google"}
                  <ArrowUpRight size={14} aria-hidden="true" />
                </a>
              )}
            </div>
          )}
          {error && (
            <p className="admin-error" role="alert">
              {error}
            </p>
          )}
          {children}
        </main>
      </div>
    </div>
  );
}
