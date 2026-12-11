import type { PrismaClient } from "@prisma/client";
import { Resend } from "resend";
import type { Delivery, Job, CrmGateway } from "@/domain/models";
import { env } from "@/config/server";
import { recipients } from "@/config/routing";
import { googleCalendarHostName } from "@/config/google-calendar-hosts";
import { toLead } from "./prisma/repositories";
import { hash, safeMeetingUrl } from "@/lib/security";
export class ExternalDelivery implements Delivery {
  constructor(
    private db: PrismaClient,
    private crm: CrmGateway,
  ) {}
  private async sendEmail(job: Job, to: string, subject: string, text: string) {
    if (!env.RESEND_API_KEY || !env.EMAIL_FROM)
      throw new Error("NOTIFICATION_NOT_CONFIGURED");
    const resend = new Resend(env.RESEND_API_KEY);
    const result = await resend.emails.send(
      { from: env.EMAIL_FROM, to, subject, text },
      { idempotencyKey: `${job.idempotencyKey}:${hash(to).slice(0, 12)}` },
    );
    if (result.error) throw new Error("EMAIL_DELIVERY_FAILED");
  }
  async send(job: Job) {
    const row = await this.db.lead.findUniqueOrThrow({
      where: { id: job.payload.leadId },
    });
    const lead = toLead(row);
    const booking = job.payload.bookingUid
      ? await this.db.booking.findUniqueOrThrow({
          where: { calBookingUid: job.payload.bookingUid },
        })
      : null;
    if (job.type === "CRM_UPSERT_LEAD") {
      const result = await this.crm.upsertLead(lead, job.idempotencyKey);
      await this.db.lead.update({
        where: { id: lead.id },
        data: { crmLeadId: result.id, crmSyncedAt: new Date() },
      });
      return;
    }
    if (job.type === "CRM_UPDATE_BOOKING" && booking) {
      if (!lead.crmLeadId) {
        const result = await this.crm.upsertLead(
          lead,
          `ensure:${lead.dedupeKey}`,
        );
        lead.crmLeadId = result.id;
        await this.db.lead.update({
          where: { id: lead.id },
          data: { crmLeadId: result.id, crmSyncedAt: new Date() },
        });
      }
      await this.crm.attachBooking(lead, booking, job.idempotencyKey);
      return;
    }
    if (job.type === "NOTIFY_GUEST" && booking) {
      if (
        !["CONFIRMED", "RESCHEDULED"].includes(booking.status) ||
        booking.eventAt.toISOString() !== job.payload.bookingEventAt ||
        booking.endAt.getTime() <= Date.now()
      )
        return;
      const rescheduled = booking.status === "RESCHEDULED";
      const time = new Intl.DateTimeFormat("en-IN", {
        dateStyle: "full",
        timeStyle: "short",
        timeZone: booking.timezone,
      }).format(booking.startAt);
      const meetingUrl = safeMeetingUrl(booking.meetingUrl ?? undefined);
      const meeting = meetingUrl
        ? `Join with Google Meet: ${meetingUrl}`
        : booking.provider === "manual"
          ? "Your host will send the calendar invitation and meeting link separately."
          : "Your Google Calendar invitation has the meeting details.";
      const text = [
        `Hi ${lead.fullName},`,
        rescheduled
          ? "Your Bizgenix CRM demo has been rescheduled."
          : "Your Bizgenix CRM demo is confirmed.",
        `When: ${time} (India Standard Time)`,
        booking.presenter &&
          `Host: ${googleCalendarHostName(booking.presenter)}`,
        lead.interestedIn && `Demo topic: ${lead.interestedIn}`,
        meeting,
      ]
        .filter(Boolean)
        .join("\n\n");
      await this.sendEmail(
        job,
        lead.email,
        rescheduled
          ? "Your Bizgenix CRM demo has moved"
          : "Your Bizgenix CRM demo is confirmed",
        text,
      );
      return;
    }
    if (job.type === "NOTIFY_TEAM") {
      const to =
        booking?.provider === "calcom"
          ? recipients("lead").filter(
              (email) =>
                email.toLowerCase() !== booking.presenter?.toLowerCase() &&
                email.toLowerCase() !== lead.email.toLowerCase(),
            )
          : recipients(booking ? "direct-booking" : "lead", booking?.presenter);
      if (!to.length && booking?.provider === "calcom") return;
      if (!to.length) throw new Error("NOTIFICATION_NOT_CONFIGURED");
      // Separate messages prevent exposing recipient lists and minimize presenter data.
      const results = await Promise.allSettled(
        to.map(async (email) => {
          const qualifier = email === env.ROUTE_QUALIFIER_EMAIL;
          const text = qualifier
            ? `Lead ${lead.id}\n${lead.fullName} | ${lead.companyName}\nEmail: ${lead.email}\nPhone: ${lead.phoneE164}\nInterest: ${lead.interestedIn || lead.planInterest || lead.kind}\nIndustry: ${lead.industry || "Not supplied"}\nTeam: ${lead.teamSize}\nChallenge: ${lead.painPoint || "Not supplied"}${booking ? `\nBooking: ${booking.status}\n${booking.startAt.toISOString()} (${booking.timezone})` : ""}`
            : `Demo ${booking?.status}: ${lead.companyName}\nContact: ${lead.fullName} (${lead.email})\nTime: ${booking?.startAt.toISOString()} (${booking?.timezone})\nMeeting: ${booking?.provider === "manual" ? "Send or update the guest’s Google Calendar invitation, then mark it sent in the demo calendar admin" : booking?.meetingUrl || "See the calendar event"}\nLead reference: ${lead.id}`;
          await this.sendEmail(
            job,
            email,
            booking ? `CRM demo: ${booking.status}` : "New CRM enquiry",
            text,
          );
        }),
      );
      const failure = results.find((result) => result.status === "rejected");
      if (failure) throw failure.reason;
      return;
    }
    if (job.type === "META_CAPI" && booking) {
      if (!lead.marketingConsent) return;
      const token = env.META_CAPI_TOKEN || env.META_CAPI_ACCESS_TOKEN;
      if (!token || !env.META_PIXEL_ID) throw new Error("META_NOT_CONFIGURED");
      const response = await fetch(
        `https://graph.facebook.com/${env.META_API_VERSION}/${env.META_PIXEL_ID}/events`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            data: [
              {
                event_name: "demo_booking_confirmed",
                event_time: Math.floor(booking.eventAt.getTime() / 1000),
                event_id: booking.calBookingUid,
                action_source: "website",
                event_source_url:
                  lead.attribution.landing_page_url || env.NEXT_PUBLIC_SITE_URL,
                user_data: {
                  external_id: [hash(lead.id)],
                  fbp: lead.attribution._fbp,
                  fbc: lead.attribution._fbc,
                },
              },
            ],
            ...(env.META_TEST_EVENT_CODE
              ? { test_event_code: env.META_TEST_EVENT_CODE }
              : {}),
          }),
          signal: AbortSignal.timeout(10000),
        },
      );
      if (!response.ok) throw new Error(`META_HTTP_${response.status}`);
      return;
    }
    throw new Error("UNKNOWN_OUTBOX_JOB");
  }
}
