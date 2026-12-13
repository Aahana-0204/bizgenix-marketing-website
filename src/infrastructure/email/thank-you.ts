import { Resend } from "resend";
import { JobFailure } from "@/application/JobFailure";
export type ThankYouMessage = {
  from: string;
  to: string;
  subject: string;
  text: string;
};
export interface ThankYouSender {
  from?: string;
  configured?: boolean;
  send(message: ThankYouMessage, key: string): Promise<{ id: string }>;
}
export class ResendThankYouSender implements ThankYouSender {
  constructor(
    private apiKey?: string,
    public from?: string,
  ) {}
  get configured() {
    return Boolean(this.apiKey && this.from);
  }
  async send(message: ThankYouMessage, key: string) {
    if (!this.apiKey)
      throw new JobFailure(
        "EMAIL_NOT_CONFIGURED",
        "Configure RESEND_API_KEY.",
        false,
      );
    const result = await new Resend(this.apiKey).emails.send(message, {
      idempotencyKey: key,
    });
    if (result.error)
      throw new JobFailure(
        "THANK_YOU_DELIVERY_FAILED",
        `Resend rejected the thank-you email (${result.error.name}).`,
      );
    if (!result.data?.id)
      throw new JobFailure(
        "EMAIL_RESULT_UNVERIFIED",
        "Resend did not return an email ID.",
      );
    return { id: result.data.id };
  }
}
