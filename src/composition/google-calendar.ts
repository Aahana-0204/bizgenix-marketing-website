import "server-only";
import { env } from "@/config/server";
import { googleCalendarHostEmails } from "@/config/google-calendar-hosts";
import { database } from "@/infrastructure/prisma/client";
import { GoogleCalendar } from "@/infrastructure/google/calendar";
import { GoogleScheduling } from "@/application/GoogleScheduling";
import { AppError } from "@/application/CreateOrUpdateLead";

export function googleSettings() {
  if (
    env.SCHEDULING_PROVIDER !== "google" ||
    !env.DATABASE_URL ||
    !env.NEXT_PUBLIC_SITE_URL ||
    !env.GOOGLE_CLIENT_ID ||
    !env.GOOGLE_CLIENT_SECRET ||
    !env.GOOGLE_CALENDAR_TOKEN_KEY ||
    !env.GOOGLE_CALENDAR_SETUP_SECRET ||
    !env.CRON_SECRET
  )
    throw new AppError(
      503,
      "We can’t check demo times right now. Please try again later.",
    );
  return {
    clientId: env.GOOGLE_CLIENT_ID,
    clientSecret: env.GOOGLE_CLIENT_SECRET,
    tokenKey: env.GOOGLE_CALENDAR_TOKEN_KEY,
    setupSecret: env.GOOGLE_CALENDAR_SETUP_SECRET,
    hosts: googleCalendarHostEmails(env.GOOGLE_CALENDAR_HOST_EMAILS),
    redirectUri: new URL(
      "/api/calendar/google/callback",
      env.NEXT_PUBLIC_SITE_URL,
    ).href,
  };
}
export function googleScheduling() {
  if (env.SCHEDULING_PROVIDER !== "google" || !env.DATABASE_URL)
    throw new AppError(503, "We can’t check demo times right now.");
  const google =
    env.GOOGLE_CLIENT_ID &&
    env.GOOGLE_CLIENT_SECRET &&
    env.GOOGLE_CALENDAR_TOKEN_KEY
      ? new GoogleCalendar({
          clientId: env.GOOGLE_CLIENT_ID,
          clientSecret: env.GOOGLE_CLIENT_SECRET,
          tokenKey: env.GOOGLE_CALENDAR_TOKEN_KEY,
        })
      : null;
  return new GoogleScheduling(
    database(),
    google,
    {
      durationMinutes: env.BOOKING_DURATION_MINUTES,
      bufferMinutes: env.BOOKING_BUFFER_MINUTES,
      noticeMinutes: env.BOOKING_NOTICE_MINUTES,
      horizonDays: env.BOOKING_HORIZON_DAYS,
      startHour: env.BOOKING_START_HOUR,
      endHour: env.BOOKING_END_HOUR,
      weekdays: env.BOOKING_WEEKDAYS.split(",").map(Number),
    },
    googleCalendarHostEmails(env.GOOGLE_CALENDAR_HOST_EMAILS),
  );
}
