import type { Booking, CrmGateway, Lead } from "@/domain/models";

const REQUEST_TIMEOUT_MS = 15000;
const optional = (value?: string | null) => value || "";

/**
 * Copies each lead and booking into the marketing Google Sheet next to the real
 * CRM. The Apps Script upserts by lead ID, so outbox retries never add rows.
 * Both writes are attempted even if one fails; a failure retries the job.
 */
export class SheetMirrorGateway implements CrmGateway {
  constructor(
    private inner: CrmGateway,
    private url: string,
    private secret: string,
  ) {}
  async upsertLead(lead: Lead, key: string) {
    const [crm, sheet] = await Promise.allSettled([
      this.inner.upsertLead(lead, key),
      this.push(lead),
    ]);
    if (crm.status === "rejected") throw crm.reason;
    if (sheet.status === "rejected") throw sheet.reason;
    return crm.value;
  }
  async attachBooking(lead: Lead, booking: Booking, key: string) {
    const [crm, sheet] = await Promise.allSettled([
      this.inner.attachBooking(lead, booking, key),
      this.push(lead, booking),
    ]);
    if (crm.status === "rejected") throw crm.reason;
    if (sheet.status === "rejected") throw sheet.reason;
  }
  private async push(lead: Lead, booking?: Booking) {
    const source = lead.attribution;
    const response = await fetch(this.url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      // Apps Script cannot read request headers, so the secret is in the body.
      body: JSON.stringify({
        secret: this.secret,
        lead: {
          lead_id: lead.id,
          created_at: lead.createdAt.toISOString(),
          name: lead.fullName,
          company: lead.companyName,
          phone: lead.phoneE164,
          email: lead.email,
          kind: lead.kind,
          team_size: optional(lead.teamSize),
          industry: optional(lead.industry),
          challenge: optional(lead.painPoint),
          utm_source: optional(source.utm_source),
          utm_campaign: optional(source.utm_campaign),
          utm_content: optional(source.utm_content),
        },
        ...(booking
          ? {
              booking: {
                status: booking.status,
                start_at: booking.startAt.toISOString(),
                presenter: optional(booking.presenter),
              },
            }
          : {}),
      }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    if (!response.ok) throw new Error(`LEADS_SHEET_HTTP_${response.status}`);
    // Apps Script answers 200 even when the script fails.
    const result: unknown = await response.json().catch(() => null);
    if (
      !result ||
      typeof result !== "object" ||
      !("ok" in result) ||
      result.ok !== true
    )
      throw new Error("LEADS_SHEET_REJECTED");
  }
}
export function withLeadsSheet(
  crm: CrmGateway,
  config: {
    LEADS_SHEET_WEBHOOK_URL?: string;
    LEADS_SHEET_SECRET?: string;
  },
): CrmGateway {
  return config.LEADS_SHEET_WEBHOOK_URL && config.LEADS_SHEET_SECRET
    ? new SheetMirrorGateway(
        crm,
        config.LEADS_SHEET_WEBHOOK_URL,
        config.LEADS_SHEET_SECRET,
      )
    : crm;
}
