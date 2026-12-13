import type { Connection } from "mongoose";
import { mongoModels } from "@/infrastructure/mongodb/models";
import { thankYouTemplate, renderThankYou } from "./prompts";
import { JobFailure } from "@/application/JobFailure";
import type {
  ThankYouSender,
  ThankYouMessage,
} from "@/infrastructure/email/thank-you";

export async function sendThankYou(
  connection: Connection,
  meetingId: string,
  sender: ThankYouSender,
  now = new Date(),
) {
  const { Meeting, Lead, Host, MeetingOperation } = mongoModels(connection);
  let meeting = await Meeting.findById(meetingId);
  if (
    !meeting ||
    meeting.deletedAt ||
    meeting.thankYouSentAt ||
    !["completed", "transcribed", "analyzed"].includes(meeting.status)
  )
    return;
  if (meeting.thankYouState === "needs_review")
    throw new JobFailure(
      "EMAIL_NEEDS_REVIEW",
      "The earlier delivery must be reviewed before sending again.",
      false,
    );
  if (await MeetingOperation.exists({ _id: meetingId }))
    throw new JobFailure(
      "MEETING_CHANGE_PENDING",
      "A calendar change is pending; email delivery will retry.",
    );
  if (!sender.from || sender.configured === false)
    throw new JobFailure(
      "EMAIL_NOT_CONFIGURED",
      "Configure EMAIL_FROM and RESEND_API_KEY before sending thank-you emails.",
      false,
    );
  if (!meeting.thankYouMessage) {
    const lead = await Lead.findById(meeting.leadId).orFail(),
      host = await Host.findById(meeting.hostId).orFail(),
      template = await thankYouTemplate(connection);
    const message = {
      from: sender.from,
      to: lead.email,
      ...renderThankYou(template, {
        name: lead.fullName,
        company: lead.companyName,
        host: host.name,
        date: new Intl.DateTimeFormat("en-IN", {
          timeZone: "Asia/Kolkata",
          dateStyle: "medium",
        }).format(meeting.startUtc),
      }),
    };
    await Meeting.updateOne(
      { _id: meetingId, thankYouMessage: null, thankYouSentAt: null },
      {
        $set: {
          thankYouMessage: message,
          thankYouFirstAttemptAt: now,
          thankYouState: "sending",
        },
      },
    );
    meeting = await Meeting.findById(meetingId).orFail();
  }
  if (meeting.thankYouSentAt) return;
  if (
    !meeting.thankYouFirstAttemptAt ||
    now.getTime() - meeting.thankYouFirstAttemptAt.getTime() >= 23 * 3600000
  ) {
    await Meeting.updateOne(
      { _id: meetingId, thankYouSentAt: null },
      {
        $set: {
          thankYouState: "needs_review",
          automationError:
            "Email outcome is unverified beyond the provider's idempotency window. Review Resend before sending manually.",
        },
      },
    );
    throw new JobFailure(
      "EMAIL_NEEDS_REVIEW",
      "Email outcome requires review; no automatic duplicate will be sent.",
      false,
    );
  }
  try {
    const result = await sender.send(
      meeting.toObject().thankYouMessage as ThankYouMessage,
      `thankyou:${meetingId}`,
    );
    await Meeting.updateOne(
      { _id: meetingId, thankYouSentAt: null },
      {
        $set: {
          thankYouSentAt: now,
          thankYouProviderId: result.id,
          thankYouState: "sent",
          automationError: null,
        },
      },
    );
  } catch (error) {
    await Meeting.updateOne(
      { _id: meetingId, thankYouSentAt: null },
      {
        $set: {
          automationError:
            error instanceof JobFailure
              ? `${error.code}: ${error.message}`
              : "Thank-you email outcome is unverified; the saved message will be retried.",
        },
      },
    );
    throw error;
  }
}
