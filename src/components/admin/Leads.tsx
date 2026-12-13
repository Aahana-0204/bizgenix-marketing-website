"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Search, ArrowUpRight, CheckCircle2, Contact } from "lucide-react";
import type { AdminHost, AdminLead } from "@/shared/admin";
import { adminApi, ist } from "./api";
import Drawer from "./Drawer";

const label = (status: string) =>
  status.charAt(0) + status.slice(1).toLowerCase();
const dateOnly = (value?: string) =>
  value
    ? new Intl.DateTimeFormat("en-IN", {
        timeZone: "Asia/Kolkata",
        dateStyle: "medium",
      }).format(new Date(value))
    : "Not available";
export default function Leads() {
  const [leads, setLeads] = useState<AdminLead[]>([]),
    [hosts, setHosts] = useState<AdminHost[]>([]),
    [search, setSearch] = useState(""),
    [status, setStatus] = useState(""),
    [from, setFrom] = useState(""),
    [to, setTo] = useState(""),
    [page, setPage] = useState(1),
    [total, setTotal] = useState(0),
    [error, setError] = useState(""),
    [loading, setLoading] = useState(true),
    [detail, setDetail] = useState<AdminLead | null>(null);
  const assignedHost = (lead: AdminLead) => {
    const id = lead.assignedHostId || lead.meetings[0]?.hostId;
    return id
      ? hosts.find((host) => host._id === id)?.name || "Host unavailable"
      : "Unassigned";
  };
  useEffect(() => {
    const controller = new AbortController();
    adminApi<{ hosts: AdminHost[] }>("hosts?includeRemoved=true", {
      signal: controller.signal,
    })
      .then((data) => {
        if (!controller.signal.aborted) setHosts(data.hosts);
      })
      .catch(() => {
        /* Lead records remain readable if host names cannot be fetched. */
      });
    return () => controller.abort();
  }, []);
  useEffect(() => {
    const controller = new AbortController(),
      timer = setTimeout(() => {
        const query = new URLSearchParams({ search, page: String(page) });
        if (status) query.set("status", status);
        if (from) query.set("from", from);
        if (to) query.set("to", to);
        adminApi<{ leads: AdminLead[]; total: number }>("leads?" + query, {
          signal: controller.signal,
        })
          .then((data) => {
            if (controller.signal.aborted) return;
            setLeads(data.leads);
            setTotal(data.total);
            setLoading(false);
            setError("");
          })
          .catch((failure) => {
            if (!controller.signal.aborted) {
              setError(failure.message);
              setLoading(false);
              setLeads([]);
              setTotal(0);
            }
          });
      }, 250);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [search, status, from, to, page]);
  function changing() {
    setPage(1);
    setLoading(true);
    setError("");
  }
  function clear() {
    setSearch("");
    setStatus("");
    setFrom("");
    setTo("");
    changing();
  }
  return (
    <>
      <div className="admin-page-heading">
        <div>
          <span className="eyebrow">YOUR SALES PIPELINE</span>
          <h1>Leads</h1>
          <p>Contact details, consent and the meetings behind each enquiry.</p>
        </div>
      </div>
      <section
        className="admin-filters admin-lead-filters"
        aria-label="Leads filters"
      >
        <label>
          Search
          <span className="admin-lead-search">
            <Search size={16} aria-hidden="true" />
            <input
              type="search"
              aria-label="Search leads"
              placeholder="Company, name or email"
              maxLength={120}
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                changing();
              }}
            />
          </span>
        </label>
        <label>
          Status
          <select
            value={status}
            onChange={(event) => {
              setStatus(event.target.value);
              changing();
            }}
          >
            <option value="">All statuses</option>
            {[
              "NEW",
              "BOOKED",
              "CANCELLED",
              "QUALIFIED",
              "CONTACTED",
              "LOST",
            ].map((value) => (
              <option value={value} key={value}>
                {label(value)}
              </option>
            ))}
          </select>
        </label>
        <label>
          Created from
          <input
            type="date"
            max={to || undefined}
            value={from}
            onChange={(event) => {
              setFrom(event.target.value);
              changing();
            }}
          />
        </label>
        <label>
          Created to
          <input
            type="date"
            min={from || undefined}
            value={to}
            onChange={(event) => {
              setTo(event.target.value);
              changing();
            }}
          />
        </label>
        <p>Select a company to view lead details.</p>
      </section>
      {error && (
        <p role="alert" className="admin-error">
          {error}
        </p>
      )}
      <section
        className="admin-card admin-lead-directory"
        aria-label="Leads directory"
        aria-busy={loading}
      >
        <div
          className="admin-table-wrap admin-lead-table"
          tabIndex={0}
          role="region"
          aria-label="Lead directory table"
        >
          <table>
            <thead>
              <tr>
                {[
                  "Company",
                  "Name",
                  "Work email",
                  "Mobile",
                  "Status",
                  "Assigned host",
                  "Meeting date",
                  "Consent",
                  "Created",
                ].map((heading) => (
                  <th scope="col" key={heading}>
                    {heading}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {!loading &&
                leads.map((lead) => (
                  <tr key={lead._id}>
                    <td>
                      <button
                        type="button"
                        className="admin-link admin-lead-company"
                        onClick={() => setDetail(lead)}
                      >
                        {lead.companyName || "Lead details"}
                        <ArrowUpRight size={13} aria-hidden="true" />
                      </button>
                    </td>
                    <td>
                      <strong>{lead.fullName}</strong>
                    </td>
                    <td>{lead.email}</td>
                    <td className="admin-lead-phone">
                      {lead.phoneE164 || "Not available"}
                    </td>
                    <td>
                      <span
                        className={
                          "admin-badge lead-" + lead.status.toLowerCase()
                        }
                      >
                        {label(lead.status)}
                      </span>
                    </td>
                    <td>{assignedHost(lead)}</td>
                    <td>
                      {lead.meetings.length ? (
                        lead.meetings.map((meeting) => (
                          <div key={meeting._id}>
                            <Link
                              className="admin-link"
                              href={
                                "/admin/meetings?meeting=" +
                                encodeURIComponent(meeting._id)
                              }
                            >
                              {ist(meeting.startUtc)}
                              <ArrowUpRight size={12} aria-hidden="true" />
                            </Link>
                            <small>{label(meeting.status)}</small>
                          </div>
                        ))
                      ) : (
                        <span className="admin-muted">No meeting yet</span>
                      )}
                    </td>
                    <td>
                      <span
                        className={
                          "admin-consent " +
                          (lead.consentAt ? "recorded" : "missing")
                        }
                        title={
                          lead.consentAt
                            ? ist(lead.consentAt)
                            : "No consent timestamp recorded"
                        }
                      >
                        {lead.consentAt && (
                          <CheckCircle2 size={13} aria-hidden="true" />
                        )}
                        {lead.consentAt ? "Recorded" : "Not recorded"}
                      </span>
                    </td>
                    <td className="admin-lead-created">
                      {dateOnly(lead.createdAt)}
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
        {loading ? (
          <p role="status" className="admin-empty">
            Loading leads...
          </p>
        ) : (
          !leads.length && (
            <div className="admin-lead-empty">
              <Contact size={28} aria-hidden="true" />
              <h2>No leads match these filters.</h2>
              <p>Try another search or adjust the status and creation dates.</p>
              <button className="button secondary" onClick={clear}>
                Clear filters
              </button>
            </div>
          )
        )}
        <div className="admin-pagination admin-lead-pagination">
          <span>
            {loading ? "Loading directory..." : total + " leads - Page " + page}
          </span>
          <div className="admin-actions">
            <button
              className="admin-link"
              disabled={page === 1 || loading}
              onClick={() => {
                setLoading(true);
                setPage((value) => value - 1);
              }}
            >
              Previous
            </button>
            <button
              className="admin-link"
              disabled={page * 30 >= total || loading}
              onClick={() => {
                setLoading(true);
                setPage((value) => value + 1);
              }}
            >
              Next
            </button>
          </div>
        </div>
      </section>
      <Drawer
        title={detail?.companyName || "Lead details"}
        description={detail?.fullName || "Lead contact and linked meetings."}
        className="admin-lead-drawer"
        open={detail !== null}
        onClose={() => setDetail(null)}
        badge={
          detail && (
            <span className={"admin-badge lead-" + detail.status.toLowerCase()}>
              {label(detail.status)}
            </span>
          )
        }
        footer={
          detail?.meetings.length ? (
            <Link
              className="button"
              href={
                "/admin/meetings?meeting=" +
                encodeURIComponent(detail.meetings[0]._id)
              }
            >
              View linked meeting
              <ArrowUpRight size={15} aria-hidden="true" />
            </Link>
          ) : (
            <p className="admin-muted">No linked meeting yet.</p>
          )
        }
      >
        {detail && (
          <>
            <dl className="admin-lead-detail-grid">
              <div>
                <dt>Work email</dt>
                <dd>{detail.email}</dd>
              </div>
              <div>
                <dt>Mobile</dt>
                <dd>{detail.phoneE164 || "Not available"}</dd>
              </div>
              <div>
                <dt>Assigned host</dt>
                <dd>{assignedHost(detail)}</dd>
              </div>
              <div>
                <dt>Created (IST)</dt>
                <dd>
                  {detail.createdAt ? ist(detail.createdAt) : "Not available"}
                </dd>
              </div>
              <div>
                <dt>Consent recorded</dt>
                <dd>
                  {detail.consentAt
                    ? ist(detail.consentAt)
                    : "No consent timestamp recorded"}
                </dd>
              </div>
              {detail.consentSource && (
                <div>
                  <dt>Consent source</dt>
                  <dd>{detail.consentSource}</dd>
                </div>
              )}
            </dl>
            <section className="admin-lead-linked" aria-label="Linked meetings">
              <h3>Linked meetings</h3>
              {detail.meetings.length ? (
                detail.meetings.map((meeting) => (
                  <article key={meeting._id}>
                    <span className={"admin-badge " + meeting.status}>
                      {label(meeting.status)}
                    </span>
                    <Link
                      className="admin-link"
                      href={
                        "/admin/meetings?meeting=" +
                        encodeURIComponent(meeting._id)
                      }
                    >
                      {ist(meeting.startUtc)}
                      <ArrowUpRight size={14} aria-hidden="true" />
                    </Link>
                  </article>
                ))
              ) : (
                <p>No meeting is linked to this lead.</p>
              )}
            </section>
          </>
        )}
      </Drawer>
    </>
  );
}
