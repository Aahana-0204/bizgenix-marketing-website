import { redirect } from "next/navigation";
import { requireAdmin } from "@/infrastructure/admin/context";
import { AdminError } from "@/application/admin/errors";
import Login from "@/components/admin/Login";
import localFont from "next/font/local";
const heading = localFont({
  src: "../../fonts/AlataLatin.woff2",
  display: "swap",
  variable: "--admin-login-heading",
  weight: "400",
});
const body = localFont({
  src: "../../fonts/InstrumentSansLatin.woff2",
  display: "swap",
  variable: "--admin-login-body",
  weight: "400 700",
});
export default async function Page() {
  let authenticated = false;
  try {
    await requireAdmin();
    authenticated = true;
  } catch (error) {
    if (!(error instanceof AdminError && error.status === 401)) throw error;
  }
  if (authenticated) redirect("/admin/dashboard");
  return (
    <div className={`${heading.variable} ${body.variable}`}>
      <Login />
    </div>
  );
}
