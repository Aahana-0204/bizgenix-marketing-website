import type { Metadata } from "next";
import { notFound } from "next/navigation";
import AdminCalendar from "@/components/booking/AdminCalendar";
import { site } from "@/config/site";

export const metadata: Metadata = {
  title: "Demo calendar admin | Bizgenix",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default function Page() {
  if (site.schedulingProvider !== "google") notFound();
  return (
    <AdminCalendar hosts={site.googleHosts} duration={site.bookingDuration} />
  );
}
