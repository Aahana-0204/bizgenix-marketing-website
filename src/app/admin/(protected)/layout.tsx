import AdminThemeProvider from "@/components/admin/AdminThemeProvider";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/infrastructure/admin/context";
import { AdminError } from "@/application/admin/errors";
import Shell from "@/components/admin/Shell";
export const dynamic = "force-dynamic";
export default async function Layout({
  children,
}: {
  children: React.ReactNode;
}) {
  let session;
  try {
    session = await requireAdmin();
  } catch (e) {
    if (e instanceof AdminError && e.status === 401) redirect("/admin/login");
    throw e;
  }
  return (
    <AdminThemeProvider initialTheme={session.admin.theme || "light"}>
      <Shell email={session.admin.email}>{children}</Shell>
    </AdminThemeProvider>
  );
}
