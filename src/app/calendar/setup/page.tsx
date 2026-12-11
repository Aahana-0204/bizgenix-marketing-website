import type { Metadata } from "next";
import { headers } from "next/headers";
import { CalendarSetup } from "@/components/booking/CalendarSetup";
import { env } from "@/config/server";
import { site } from "@/config/site";
export const metadata: Metadata = {
  title: "Connect demo calendars | Bizgenix",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ status?: string | string[] }>;
}) {
  if (env.NEXT_PUBLIC_SITE_URL) {
    const setup = new URL("/calendar/setup", env.NEXT_PUBLIC_SITE_URL);
    const requestHeaders = await headers();
    const host =
      requestHeaders.get("x-forwarded-host") ?? requestHeaders.get("host");
    const protocol = requestHeaders.get("x-forwarded-proto");
    if (
      host?.toLowerCase() !== setup.host ||
      (protocol && `${protocol}:` !== setup.protocol)
    ) {
      const loopback = ["localhost", "127.0.0.1", "[::1]"].includes(
        setup.hostname,
      );

      return (
        <main className="calendar-setup">
          <div className="calendar-setup-card">
            <h1>Open calendar setup at the configured address</h1>
            {loopback ? (
              <>
                <p>
                  On the PC running the app, open <strong>{setup.href}</strong>{" "}
                  and connect your Google account there.
                </p>
                <p>
                  To connect from another PC, use the shared HTTPS site where
                  the booking app is configured.
                </p>
              </>
            ) : (
              <p>
                <a href={setup.href} className="text-button">
                  Continue to calendar setup
                </a>
              </p>
            )}
          </div>
        </main>
      );
    }
  }
  const { status } = await searchParams;
  return (
    <CalendarSetup
      duration={site.bookingDuration}
      startHour={site.bookingRules.startHour}
      endHour={site.bookingRules.endHour}
      initialStatus={typeof status === "string" ? status : undefined}
    />
  );
}
