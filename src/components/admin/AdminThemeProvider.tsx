"use client";
import { createContext, useContext, useEffect, useState } from "react";
import { adminApi } from "./api";
type Theme = "light" | "dark";
const Context = createContext<{
  theme: Theme;
  busy: boolean;
  error: string;
  choose: (value: Theme) => Promise<void>;
} | null>(null);
export function useAdminTheme() {
  const value = useContext(Context);
  if (!value) throw new Error("Admin theme provider is missing.");
  return value;
}
export default function AdminThemeProvider({
  initialTheme,
  children,
}: {
  initialTheme: Theme;
  children: React.ReactNode;
}) {
  const [theme, setTheme] = useState(initialTheme),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  useEffect(() => {
    document.documentElement.dataset.adminTheme = theme;
    return () => {
      delete document.documentElement.dataset.adminTheme;
    };
  }, [theme]);
  async function choose(value: Theme) {
    if (value === theme || busy) return;
    setBusy(true);
    setError("");
    try {
      const result = await adminApi<{ theme: Theme }>("auth/preferences", {
        method: "PATCH",
        body: JSON.stringify({ theme: value }),
      });
      setTheme(result.theme);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Context.Provider value={{ theme, busy, error, choose }}>
      <div className="admin-theme-scope" data-admin-theme={theme}>
        {children}
      </div>
    </Context.Provider>
  );
}
