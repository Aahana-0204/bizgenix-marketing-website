import { container } from "@/composition/container";
import { handle, json } from "@/infrastructure/http";
import { verifyStatusToken } from "@/lib/security";
import { AppError } from "@/application/CreateOrUpdateLead";
import { verifyCalReference } from "@/lib/cal-booking-reference";
export async function GET(request: Request) {
  return handle(async () => {
    const params = new URL(request.url).searchParams;
    const id = params.get("leadId");
    const token =
      request.headers.get("authorization")?.replace(/^Bearer /, "") || "";
    const services = container();
    const since =
      id && id.length <= 100
        ? verifyStatusToken(id, token, services.secret)
        : null;
    if (!id || !since) throw new AppError(404, "Booking not found.");
    const uid = params.get("uid");
    const reference = request.headers.get("x-cal-booking-reference");
    const proof = reference && verifyCalReference(reference, services.secret);
    if (
      (uid || reference) &&
      (!uid || uid.length > 200 || !proof || proof.leadId !== id)
    )
      throw new AppError(404, "Booking not found.");
    const booking = await services.bookings.latest(
      id,
      since,
      uid && proof ? { uid, referenceHash: proof.referenceHash } : undefined,
    );
    return json(
      booking
        ? {
            status: booking.status,
            startAt: booking.startAt.toISOString(),
            timezone: booking.timezone,
            uid: booking.calBookingUid,
            meetingUrl: booking.meetingUrl,
            conversion: booking.conversion === true,
          }
        : { status: "PENDING" },
    );
  });
}
