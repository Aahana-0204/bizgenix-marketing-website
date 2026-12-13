"use client";
import { useState } from "react";
import { adminApi } from "./api";
export default function PasswordRecovery() {
  const [email, setEmail] = useState(""),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState(""),
    [error, setError] = useState("");
  return (
    <section className="admin-login-recovery" aria-labelledby="recovery-title">
      <h2 id="recovery-title">Reset your password</h2>
      <p>Enter your admin email to receive a single-use password-reset link.</p>
      <form
        className="admin-login-form"
        onSubmit={async (event) => {
          event.preventDefault();
          setBusy(true);
          setMessage("");
          setError("");
          try {
            const result = await adminApi<{ message: string }>(
              "auth/forgot-password",
              { method: "POST", body: JSON.stringify({ email }) },
            );
            setMessage(result.message);
          } catch (e) {
            setError((e as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        <label htmlFor="recovery-email">Recovery email</label>
        <input
          id="recovery-email"
          type="email"
          autoComplete="email"
          required
          maxLength={254}
          value={email}
          disabled={busy}
          onChange={(e) => setEmail(e.target.value)}
        />
        <button className="admin-login-submit" disabled={busy}>
          {busy ? "Sending..." : "Send reset link"}
        </button>
      </form>
      {message && <p role="status">{message}</p>}
      {error && (
        <p role="alert" className="admin-login-field-error">
          {error}
        </p>
      )}
    </section>
  );
}
