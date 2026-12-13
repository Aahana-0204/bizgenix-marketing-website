"use client";
import { useRef, useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  Eye,
  EyeOff,
  LoaderCircle,
  ShieldCheck,
} from "lucide-react";
import { adminApi } from "./api";
import PasswordRecovery from "./PasswordRecovery";
export default function Login() {
  const router = useRouter();
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const [showPassword, setShowPassword] = useState(false),
    [rememberMe, setRememberMe] = useState(true),
    [showRecovery, setShowRecovery] = useState(false),
    [fields, setFields] = useState({ email: "", password: "" });
  const submitting = useRef(false);
  return (
    <div className="admin-login">
      <main className="admin-login-main">
        <article
          className="admin-login-card"
          aria-labelledby="admin-login-title"
        >
          <header
            className="admin-login-brand"
            aria-label="Bizgenix sales workspace"
          >
            <Image
              src="/brand/bizgenix-logo.png"
              width={165}
              height={56}
              alt="Bizgenix AI"
              className="admin-login-logo"
              priority
            />
          </header>
          <div className="admin-login-intro">
            <h1 id="admin-login-title">Sign in to Bizgenix</h1>
            <p>
              Enter your administrator credentials to manage demos, hosts, and
              leads.
            </p>
          </div>
          {error && (
            <div role="alert" className="admin-login-error">
              <AlertCircle size={18} aria-hidden="true" />
              <div>
                <strong>
                  {error.includes("[INVALID_CREDENTIALS]")
                    ? "Invalid credentials"
                    : "Unable to sign in"}
                </strong>
                <p>{error.replace(/\s+\[[A-Z_0-9]+\]$/, "")}</p>
              </div>
            </div>
          )}
          {!showRecovery && (
            <form
              className="admin-login-form"
              noValidate
              aria-busy={busy}
              onSubmit={async (event) => {
                event.preventDefault();
                if (submitting.current) return;
                setError("");
                const form = event.currentTarget;
                const data = new FormData(form);
                const email = String(data.get("email") || "").trim();
                const password = String(data.get("password") || "");
                const emailInput = form.elements.namedItem(
                  "email",
                ) as HTMLInputElement;
                const nextFields = {
                  email:
                    !email || !emailInput.validity.valid
                      ? "Enter a valid administrator email address."
                      : "",
                  password: !password ? "Enter your password." : "",
                };
                setFields(nextFields);
                if (nextFields.email || nextFields.password) {
                  (nextFields.email
                    ? emailInput
                    : (form.elements.namedItem("password") as HTMLInputElement)
                  ).focus();
                  return;
                }
                submitting.current = true;
                setBusy(true);
                try {
                  await adminApi("auth/login", {
                    method: "POST",
                    body: JSON.stringify({
                      email,
                      password,
                      rememberMe,
                    }),
                  });
                  router.replace("/admin/dashboard");
                  router.refresh();
                } catch (e) {
                  setError((e as Error).message);
                } finally {
                  submitting.current = false;
                  setBusy(false);
                }
              }}
            >
              <div className="admin-login-field">
                <label htmlFor="admin-email">Admin email</label>
                <input
                  id="admin-email"
                  name="email"
                  type="email"
                  autoComplete="username"
                  placeholder="admin@bizgenix.ai"
                  maxLength={254}
                  required
                  disabled={busy}
                  aria-invalid={Boolean(fields.email)}
                  aria-describedby={
                    fields.email ? "admin-email-error" : undefined
                  }
                  onChange={() =>
                    setFields((current) => ({ ...current, email: "" }))
                  }
                />
                {fields.email && (
                  <p id="admin-email-error" className="admin-login-field-error">
                    {fields.email}
                  </p>
                )}
              </div>
              <div className="admin-login-field">
                <div className="admin-login-password-label">
                  <label htmlFor="admin-password">Password</label>
                  <button
                    type="button"
                    className="admin-login-help"
                    aria-expanded={showRecovery}
                    aria-controls="admin-login-recovery"
                    onClick={() => setShowRecovery(!showRecovery)}
                  >
                    Forgot password?
                  </button>
                </div>
                <div className="admin-login-password">
                  <input
                    id="admin-password"
                    name="password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    placeholder="Enter your password"
                    maxLength={72}
                    disabled={busy}
                    aria-invalid={Boolean(fields.password)}
                    aria-describedby={
                      fields.password ? "admin-password-error" : undefined
                    }
                    onChange={() =>
                      setFields((current) => ({ ...current, password: "" }))
                    }
                    required
                  />
                  <button
                    type="button"
                    aria-label={
                      showPassword ? "Hide password" : "Show password"
                    }
                    aria-pressed={showPassword}
                    disabled={busy}
                    onClick={() => setShowPassword(!showPassword)}
                  >
                    {showPassword ? (
                      <EyeOff size={18} aria-hidden="true" />
                    ) : (
                      <Eye size={18} aria-hidden="true" />
                    )}
                  </button>
                </div>
                {fields.password && (
                  <p
                    id="admin-password-error"
                    className="admin-login-field-error"
                  >
                    {fields.password}
                  </p>
                )}
              </div>
              <label className="admin-login-remember">
                <input
                  name="rememberMe"
                  type="checkbox"
                  checked={rememberMe}
                  disabled={busy}
                  onChange={(event) => setRememberMe(event.target.checked)}
                />
                <span>Remember me on this device</span>
              </label>
              <button
                className="admin-login-submit"
                type="submit"
                disabled={busy}
              >
                {busy && (
                  <LoaderCircle
                    size={17}
                    className="admin-login-spinner"
                    aria-hidden="true"
                  />
                )}
                {busy ? "Signing in…" : "Sign in to Dashboard"}
              </button>
            </form>
          )}
          <div id="admin-login-recovery" hidden={!showRecovery}>
            {showRecovery && (
              <>
                <PasswordRecovery />
                <button
                  type="button"
                  className="admin-login-help"
                  onClick={() => setShowRecovery(false)}
                >
                  Back to sign in
                </button>
              </>
            )}
          </div>
          <div className="admin-login-trust">
            <span>
              <ShieldCheck size={16} aria-hidden="true" /> Admin access only
            </span>
            <span>IST / 8-hour sessions</span>
          </div>
        </article>
      </main>
      <footer className="admin-login-footer">
        Protected by Bizgenix Admin Auth
      </footer>
    </div>
  );
}
