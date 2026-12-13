"use client";
import { useEffect, useState } from "react";
import { Users, Copy, Check } from "lucide-react";
import { adminApi } from "./api";
import type { DashboardAccount } from "@/shared/admin-access";
type AccessData = {
  accounts: DashboardAccount[];
  currentId: string;
  canManage: boolean;
};
type Invitation = {
  setupUrl: string;
  delivery: "sent" | "failed" | "not_configured";
  expiresAt: string;
};
export default function AdminAccounts() {
  const [data, setData] = useState<AccessData | null>(null),
    [name, setName] = useState(""),
    [email, setEmail] = useState(""),
    [role, setRole] = useState<"owner" | "admin">("admin"),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [busy, setBusy] = useState(false),
    [invitation, setInvitation] = useState<Invitation | null>(null),
    [copied, setCopied] = useState(false),
    [confirmId, setConfirmId] = useState(""),
    [draftRoles, setDraftRoles] = useState<Record<string, string>>({});
  useEffect(() => {
    let live = true;
    adminApi<AccessData>("users")
      .then((result) => {
        if (live) setData(result);
      })
      .catch((e) => {
        if (live) setError(e.message);
      });
    return () => {
      live = false;
    };
  }, []);
  const refresh = async () => setData(await adminApi<AccessData>("users"));
  async function change(
    account: DashboardAccount,
    isActive: boolean,
    nextRole: string = account.role,
  ) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await adminApi(`users/${account._id}`, {
        method: "PATCH",
        body: JSON.stringify({ isActive, role: nextRole }),
      });
      setConfirmId("");
      setNotice(
        isActive
          ? "Account access saved."
          : "Account deactivated. Existing sessions and setup links are revoked.",
      );
      await refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section
      className="admin-card admin-account-section"
      aria-labelledby="dashboard-access-title"
    >
      <div className="admin-settings-section-heading">
        <div>
          <Users size={19} />
          <div>
            <h2 id="dashboard-access-title">Dashboard accounts</h2>
            <p>Give your team access to this same sales workspace.</p>
          </div>
        </div>
        <span className="admin-badge confirmed">
          {data ? `${data.accounts.length} accounts` : "Loading..."}
        </span>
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
      {data && !data.canManage && (
        <p className="admin-settings-caption">
          Only a workspace owner can invite people or change account access.
        </p>
      )}
      {data?.canManage && (
        <form
          className="admin-account-invite"
          aria-label="Invite dashboard account"
          onSubmit={async (event) => {
            event.preventDefault();
            setBusy(true);
            setError("");
            setNotice("");
            setInvitation(null);
            setCopied(false);
            try {
              const result = await adminApi<Invitation>("users", {
                method: "POST",
                body: JSON.stringify({ name, email, role }),
              });
              setInvitation(result);
              setName("");
              setEmail("");
              setRole("admin");
              setNotice(
                "Invitation created. The account becomes active after its password is set.",
              );
              await refresh();
            } catch (e) {
              setError((e as Error).message);
            } finally {
              setBusy(false);
            }
          }}
        >
          <label>
            Account name
            <input
              required
              minLength={2}
              maxLength={120}
              value={name}
              disabled={busy}
              onChange={(e) => setName(e.target.value)}
            />
          </label>
          <label>
            Account email
            <input
              required
              type="email"
              autoComplete="off"
              maxLength={254}
              value={email}
              disabled={busy}
              onChange={(e) => setEmail(e.target.value)}
            />
          </label>
          <label>
            Account role
            <select
              value={role}
              disabled={busy}
              onChange={(e) => setRole(e.target.value as "owner" | "admin")}
            >
              <option value="admin">Administrator</option>
              <option value="owner">Owner</option>
            </select>
          </label>
          <button className="button" disabled={busy}>
            {busy ? "Working..." : "Invite account"}
          </button>
          <p className="admin-settings-caption">
            Administrators manage sales data. Owners can also manage dashboard
            accounts. Each person sets their own password.
          </p>
        </form>
      )}
      {invitation && (
        <div className="admin-account-invitation">
          <strong>Private account setup link</strong>
          <p>
            {invitation.delivery === "sent"
              ? "The invitation email was accepted by the email provider."
              : invitation.delivery === "failed"
                ? "The invitation email could not be sent. Share this private setup link directly or retry the invitation."
                : "Email delivery is not configured. Share this private setup link directly."}
          </p>
          <label>
            Setup link
            <input
              readOnly
              value={invitation.setupUrl}
              onFocus={(e) => e.target.select()}
            />
          </label>
          <div className="admin-actions">
            <button
              type="button"
              className="button secondary"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(invitation.setupUrl);
                  setCopied(true);
                } catch {
                  setError(
                    "Copy failed. Select and copy the setup link manually.",
                  );
                }
              }}
            >
              {copied ? <Check size={14} /> : <Copy size={14} />}{" "}
              {copied ? "Copied" : "Copy setup link"}
            </button>
            <button
              type="button"
              className="admin-link"
              onClick={() => setInvitation(null)}
            >
              Hide setup link
            </button>
          </div>
          <small>
            Expires{" "}
            {new Date(invitation.expiresAt).toLocaleString("en-IN", {
              timeZone: "Asia/Kolkata",
            })}{" "}
            IST. Opening an old link after resending will not work.
          </small>
        </div>
      )}
      <div className="admin-account-list">
        {data?.accounts.map((account) => (
          <article
            className="admin-account-row"
            key={account._id}
            aria-label={`${account.email} account`}
          >
            <div>
              <strong>{account.name || account.email}</strong>
              <small>
                {account.email}
                {account._id === data.currentId ? " (you)" : ""}
              </small>
              <span
                className={`admin-badge ${account.isActive ? "confirmed" : "pending"}`}
              >
                {account.invitationPending
                  ? "Invited"
                  : account.isActive
                    ? "Active"
                    : "Inactive"}
              </span>
            </div>
            <div className="admin-account-access">
              <span>
                {account.role === "owner" ? "Owner" : "Administrator"}
              </span>
              {data.canManage && account._id !== data.currentId && (
                <>
                  <label>
                    Role for {account.email}
                    <select
                      aria-label={`Role for ${account.email}`}
                      disabled={busy}
                      value={draftRoles[account._id] || account.role}
                      onChange={(e) =>
                        setDraftRoles({
                          ...draftRoles,
                          [account._id]: e.target.value,
                        })
                      }
                    >
                      <option value="admin">Administrator</option>
                      <option value="owner">Owner</option>
                    </select>
                  </label>
                  <button
                    className="admin-link"
                    disabled={
                      busy ||
                      !draftRoles[account._id] ||
                      draftRoles[account._id] === account.role
                    }
                    onClick={() =>
                      void change(
                        account,
                        account.isActive,
                        draftRoles[account._id],
                      )
                    }
                  >
                    Save role
                  </button>
                  {account.invitationPending && (
                    <button
                      className="admin-link"
                      disabled={busy}
                      onClick={async () => {
                        setBusy(true);
                        setError("");
                        setInvitation(null);
                        setCopied(false);
                        try {
                          setInvitation(
                            await adminApi<Invitation>(
                              `users/${account._id}/resend-invitation`,
                              { method: "POST", body: "{}" },
                            ),
                          );
                          setNotice(
                            "A new invitation was generated. Earlier setup links are revoked.",
                          );
                          await refresh();
                        } catch (e) {
                          setError((e as Error).message);
                        } finally {
                          setBusy(false);
                        }
                      }}
                    >
                      Resend invitation
                    </button>
                  )}
                  {confirmId === account._id ? (
                    <div className="admin-account-confirm">
                      <p>Deactivate {account.email} and revoke its access?</p>
                      <button
                        className="admin-link"
                        disabled={busy}
                        onClick={() => void change(account, false)}
                      >
                        Confirm deactivate
                      </button>
                      <button
                        className="admin-link"
                        disabled={busy}
                        onClick={() => setConfirmId("")}
                      >
                        Keep access
                      </button>
                    </div>
                  ) : account.isActive || account.invitationPending ? (
                    <button
                      className="admin-link"
                      disabled={busy}
                      onClick={() => setConfirmId(account._id)}
                    >
                      Deactivate
                    </button>
                  ) : (
                    <button
                      className="admin-link"
                      disabled={busy}
                      onClick={() => void change(account, true)}
                    >
                      Reactivate
                    </button>
                  )}
                </>
              )}
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
