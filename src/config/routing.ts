import { env } from "./server";
import { googleCalendarHostEmails } from "./google-calendar-hosts";
export const routing = {
  qualifier: env.ROUTE_QUALIFIER_EMAIL,
  presenters: (env.ROUTE_PRESENTER_EMAILS || "")
    .split(",")
    .map((v) => v.trim())
    .filter(Boolean),
  closing: (env.ROUTE_CLOSING_EMAILS || "")
    .split(",")
    .map((v) => v.trim())
    .filter(Boolean),
};
/** Closing recipients are deliberately excluded before post-demo handover. */
export function recipients(
  kind: "lead" | "booking" | "direct-booking",
  presenter?: string | null,
) {
  const host = presenter?.toLowerCase();
  if (
    kind === "direct-booking" &&
    host &&
    googleCalendarHostEmails(env.GOOGLE_CALENDAR_HOST_EMAILS).includes(host)
  ) {
    return routing.qualifier && routing.qualifier.toLowerCase() !== host
      ? [routing.qualifier, host]
      : [host];
  }
  return [
    ...new Set(
      [
        routing.qualifier,
        ...(kind !== "lead"
          ? presenter && routing.presenters.includes(presenter)
            ? [presenter]
            : routing.presenters
          : []),
      ].filter((v): v is string => Boolean(v)),
    ),
  ];
}
