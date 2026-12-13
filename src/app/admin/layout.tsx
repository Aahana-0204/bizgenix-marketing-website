import type { Metadata } from "next";
import "./admin.css";
import "./workspace.css";
import "./meeting-drawer.css";
import "./reschedule.css";
import "./hosts.css";
import "./leads.css";
import "./prompts.css";
import "./recordings.css";
import "./settings.css";
import "./login.css";
import "./access.css";
import "./dashboard.css";
import "./theme.css";
export const metadata: Metadata = {
  title: "Admin | Bizgenix",
  robots: { index: false, follow: false },
  alternates: { canonical: null },
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
