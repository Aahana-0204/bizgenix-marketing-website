import type { CalEvent } from "@/shared/schemas";
/** Provider confirmation overrides an event type's requiresConfirmation setting. */
export function bookingStatus(
  event: CalEvent,
): "PENDING" | "CONFIRMED" | "RESCHEDULED" | "CANCELLED" {
  const status = event.payload.status?.toUpperCase();
  if (
    event.triggerEvent === "BOOKING_CANCELLED" ||
    event.triggerEvent === "BOOKING_REJECTED" ||
    status === "CANCELLED" ||
    status === "REJECTED"
  )
    return "CANCELLED";
  if (event.triggerEvent === "BOOKING_CONFIRMED") return "CONFIRMED";
  if (
    event.triggerEvent === "BOOKING_REQUESTED" ||
    status === "PENDING" ||
    (event.payload.requiresConfirmation &&
      status !== "ACCEPTED" &&
      status !== "CONFIRMED")
  )
    return "PENDING";
  return event.triggerEvent === "BOOKING_RESCHEDULED"
    ? "RESCHEDULED"
    : "CONFIRMED";
}
