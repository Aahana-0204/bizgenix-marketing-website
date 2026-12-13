"use client";
import { Sun, Moon, Check } from "lucide-react";
import { useAdminTheme } from "./AdminThemeProvider";
export default function ThemeSettings() {
  const { theme, busy, error, choose } = useAdminTheme();
  return (
    <section className="admin-card" aria-labelledby="appearance-settings-title">
      <div className="admin-settings-section-heading">
        <div>
          <Sun size={19} />
          <div>
            <h2 id="appearance-settings-title">Appearance</h2>
            <p>Choose your sales workspace theme.</p>
          </div>
        </div>
      </div>
      <fieldset className="admin-theme-options" disabled={busy}>
        <legend className="sr-only">Workspace theme</legend>
        {(["light", "dark"] as const).map((value) => (
          <label
            className="admin-theme-choice"
            key={value}
            data-selected={theme === value}
          >
            <input
              type="radio"
              name="workspace-theme"
              aria-label={`${value === "light" ? "Light" : "Dark"} theme`}
              checked={theme === value}
              value={value}
              onChange={() => void choose(value)}
            />
            <div
              className="admin-theme-preview"
              data-preview={value}
              aria-hidden="true"
            >
              <span />
              <div>
                <i />
                <i />
                <i />
              </div>
            </div>
            <strong>
              {value === "light" ? <Sun size={14} /> : <Moon size={14} />}{" "}
              {value === "light" ? "Light" : "Dark"}
              {theme === value && (
                <Check className="admin-theme-selected" size={15} />
              )}
            </strong>
            <small>
              {value === "light"
                ? "Bright surfaces and green accents."
                : "Deep green surfaces for low-light work."}
            </small>
          </label>
        ))}
      </fieldset>
      <p className="admin-settings-caption" role="status">
        {busy ? "Saving theme..." : "Saved automatically for your account."}
      </p>
      {error && (
        <p role="alert" className="admin-error">
          {error}
        </p>
      )}
    </section>
  );
}
