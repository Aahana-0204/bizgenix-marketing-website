"use client";
import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { adminApi } from "./api";
import { newPassword } from "@/shared/admin-access";
export default function PasswordReset() {
  const [token, setToken] = useState(""),
    [password, setPassword] = useState(""),
    [confirm, setConfirm] = useState(""),
    [busy, setBusy] = useState(false),
    [done, setDone] = useState(false),
    [ready, setReady] = useState(false),
    [error, setError] = useState("");
  const tokenRef = useRef<string | null>(null);
  useEffect(() => {
    if (tokenRef.current === null)
      tokenRef.current =
        new URLSearchParams(window.location.hash.slice(1)).get("token") || "";
    const value = tokenRef.current;
    window.history.replaceState(null, "", window.location.pathname);
    const frame = requestAnimationFrame(() => {
      setToken(value);
      setReady(true);
    });
    return () => cancelAnimationFrame(frame);
  }, []);
  return (
    <div className="admin-login">
      <main className="admin-login-main">
        <article
          className="admin-login-card"
          aria-labelledby="password-reset-title"
        >
          <Image
            src="/brand/bizgenix-logo.png"
            width={165}
            height={56}
            alt="Bizgenix AI"
            className="admin-login-logo"
            priority
          />
          <div className="admin-login-intro">
            <h1 id="password-reset-title">Set your password</h1>
            <p>
              Use this page to reset your password or activate an invited
              dashboard account.
            </p>
          </div>
          {done ? (
            <p role="status">Password saved. Sign in with your new password.</p>
          ) : !ready ? (
            <p role="status">Checking your link...</p>
          ) : !token ? (
            <p role="alert" className="admin-login-field-error">
              No setup token was provided. Request a new link from the login
              page or your workspace owner.
            </p>
          ) : (
            <form
              className="admin-login-form"
              onSubmit={async (event) => {
                event.preventDefault();
                setError("");
                const valid = newPassword.safeParse(password);
                if (!valid.success) {
                  setError(valid.error.issues[0].message);
                  return;
                }
                if (password !== confirm) {
                  setError("Passwords do not match.");
                  return;
                }
                setBusy(true);
                try {
                  await adminApi("auth/reset-password", {
                    method: "POST",
                    body: JSON.stringify({ token, password }),
                  });
                  setPassword("");
                  setConfirm("");
                  setToken("");
                  setDone(true);
                } catch (e) {
                  setError((e as Error).message);
                } finally {
                  setBusy(false);
                }
              }}
            >
              <div className="admin-login-field">
                <label htmlFor="new-password">New password</label>
                <input
                  id="new-password"
                  type="password"
                  autoComplete="new-password"
                  minLength={12}
                  maxLength={72}
                  required
                  disabled={busy}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </div>
              <div className="admin-login-field">
                <label htmlFor="confirm-password">Confirm password</label>
                <input
                  id="confirm-password"
                  type="password"
                  autoComplete="new-password"
                  minLength={12}
                  maxLength={72}
                  required
                  disabled={busy}
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                />
              </div>
              <p className="admin-settings-caption">
                Use at least 12 characters, up to 72 UTF-8 bytes. Saving revokes
                all previous sessions for this account.
              </p>
              {error && (
                <p role="alert" className="admin-login-field-error">
                  {error}
                </p>
              )}
              <button className="admin-login-submit" disabled={busy}>
                {busy ? "Saving..." : "Save password"}
              </button>
            </form>
          )}
          <Link className="admin-login-help" href="/admin/login">
            Back to sign in
          </Link>
        </article>
      </main>
    </div>
  );
}
