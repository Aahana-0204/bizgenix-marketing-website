import { createHash } from "node:crypto";
import { z } from "zod";
import type { Connection } from "mongoose";
import { mongoModels } from "@/infrastructure/mongodb/models";
import { decryptRefreshToken } from "./security";
import { AdminError } from "@/application/admin/errors";
import { logger } from "@/infrastructure/logger";

export type SalesConfig = {
  salesEmail?: string;
  clientId?: string;
  clientSecret?: string;
  tokenKey?: string;
};
export const salesEventSchema = z
  .object({
    id: z.string(),
    status: z.string(),
    etag: z.string().optional(),
    iCalUID: z.string().optional(),
    hangoutLink: z.url().optional(),
    description: z.string().optional(),
    start: z
      .object({ dateTime: z.string().optional(), date: z.string().optional() })
      .optional(),
    end: z
      .object({ dateTime: z.string().optional(), date: z.string().optional() })
      .optional(),
    attendees: z
      .array(
        z
          .object({ email: z.string(), responseStatus: z.string().optional() })
          .passthrough(),
      )
      .optional(),
    transparency: z.string().optional(),
    extendedProperties: z
      .object({ private: z.record(z.string(), z.string()).optional() })
      .optional(),
  })
  .passthrough();
export type SalesEvent = z.infer<typeof salesEventSchema>;
export type Busy = { start: string; end: string };
const cache = new Map<string, { until: number; busy: Busy[] }>();
export function clearSalesBusyCache() {
  cache.clear();
}
export const deterministicEventId = (id: string) =>
  createHash("sha256").update(`bizgenix:${id}`).digest("hex");

export class SalesCalendar {
  constructor(
    private connection: Connection,
    private config: SalesConfig,
    private http: typeof fetch = fetch,
  ) {}
  async status() {
    const token = this.config.salesEmail
      ? await mongoModels(this.connection).OAuthToken.findOne({
          provider: "google",
          email: this.config.salesEmail.toLowerCase(),
        })
      : null;
    return {
      connected: Boolean(token && !token.needsReconnect),
      needsReconnect: Boolean(token?.needsReconnect),
      email: this.config.salesEmail || null,
      configured: Boolean(
        this.config.salesEmail &&
        this.config.clientId &&
        this.config.clientSecret &&
        this.config.tokenKey,
      ),
      lastErrorCode: token?.lastErrorCode || null,
    };
  }
  private async accessToken() {
    const c = this.config;
    if (!c.salesEmail || !c.clientId || !c.clientSecret || !c.tokenKey)
      throw new AdminError(
        503,
        "CALENDAR_NOT_CONNECTED",
        "Configure the sales account Google connection.",
      );
    const { OAuthToken } = mongoModels(this.connection);
    const token = await OAuthToken.findOne({
      provider: "google",
      email: c.salesEmail.toLowerCase(),
    }).select("+encryptedRefreshToken");
    if (!token || token.needsReconnect)
      throw new AdminError(
        503,
        "CALENDAR_NOT_CONNECTED",
        "Reconnect the sales Google account.",
      );
    let refreshToken: string;
    try {
      refreshToken = decryptRefreshToken(
        token.encryptedRefreshToken,
        c.tokenKey,
      );
    } catch {
      throw new AdminError(
        503,
        "CALENDAR_NOT_CONNECTED",
        "The saved Google token cannot be decrypted. Reconnect the sales account.",
      );
    }
    let response: Response;
    try {
      response = await this.http("https://oauth2.googleapis.com/token", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          client_id: c.clientId,
          client_secret: c.clientSecret,
          refresh_token: refreshToken,
          grant_type: "refresh_token",
        }),
        signal: AbortSignal.timeout(12000),
        cache: "no-store",
      });
    } catch {
      throw new AdminError(
        503,
        "GOOGLE_UNAVAILABLE",
        "Google could not be reached. Retry this operation.",
        true,
      );
    }
    const body = await response.json().catch(() => ({}));
    if (!response.ok) {
      const reason =
        typeof body.error === "string" ? body.error : "token_refresh_failed";
      logger.error(
        {
          code: "SALES_GOOGLE_TOKEN_FAILED",
          googleStatus: response.status,
          reason,
        },
        "Google token refresh failed",
      );
      if (
        ["invalid_grant", "invalid_client", "unauthorized_client"].includes(
          reason,
        )
      ) {
        await OAuthToken.updateOne(
          { _id: token._id },
          { $set: { needsReconnect: true, lastErrorCode: reason } },
        );
        throw new AdminError(
          503,
          "CALENDAR_NOT_CONNECTED",
          `Sales account needs reconnecting (${reason}).`,
        );
      }
      throw new AdminError(
        response.status === 429 ? 429 : 503,
        response.status === 429 ? "RATE_LIMITED" : "GOOGLE_UNAVAILABLE",
        "Google token refresh failed. Try again later.",
        true,
      );
    }
    const parsed = z
      .object({ access_token: z.string().min(1) })
      .safeParse(body);
    if (!parsed.success)
      throw new AdminError(
        503,
        "GOOGLE_UNAVAILABLE",
        "Google returned an invalid token response.",
        true,
      );
    return parsed.data.access_token;
  }
  private async request(path: string, init: RequestInit = {}) {
    let token: string;
    try {
      token = await this.accessToken();
    } catch (error) {
      // Authentication failed before any Calendar mutation was sent.
      if (error instanceof AdminError) error.writeNotCommitted = true;
      throw error;
    }
    let response: Response;
    try {
      response = await this.http(
        `https://www.googleapis.com/calendar/v3/${path}`,
        {
          ...init,
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
            ...init.headers,
          },
          signal: AbortSignal.timeout(15000),
          cache: "no-store",
        },
      );
    } catch {
      throw new AdminError(
        503,
        "GOOGLE_UNAVAILABLE",
        "Google did not respond. Retry the saved operation to verify its outcome.",
        true,
      );
    }
    const data =
      response.status === 204 ? null : await response.json().catch(() => null);
    if (!response.ok) {
      const reason =
        typeof data?.error?.errors?.[0]?.reason === "string"
          ? data.error.errors[0].reason
          : "unknown";
      const message =
        typeof data?.error?.message === "string"
          ? data.error.message.slice(0, 300)
          : "Google Calendar request failed.";
      logger.error(
        {
          code: "SALES_GOOGLE_REQUEST_FAILED",
          googleStatus: response.status,
          reason,
          googleMessage: message,
        },
        "Google Calendar request failed",
      );
      if (response.status === 429 || /rateLimit|quotaExceeded/i.test(reason))
        throw new AdminError(
          429,
          "RATE_LIMITED",
          `Google rate limit: ${reason}`,
          true,
          true,
        );
      if (response.status === 401) {
        await mongoModels(this.connection).OAuthToken.updateOne(
          { email: this.config.salesEmail?.toLowerCase(), provider: "google" },
          { $set: { needsReconnect: true, lastErrorCode: reason } },
        );
        throw new AdminError(
          503,
          "CALENDAR_NOT_CONNECTED",
          "Reconnect the sales Google account.",
          false,
          true,
        );
      }
      throw new AdminError(
        response.status,
        response.status >= 500
          ? "GOOGLE_UNAVAILABLE"
          : `GOOGLE_${response.status}`,
        `${message} (${reason})`,
        response.status >= 500,
        response.status >= 400 &&
          response.status < 500 &&
          response.status !== 409,
      );
    }
    return data;
  }
  async busy(
    calendarId: string,
    from: string,
    to: string,
    fresh = false,
  ): Promise<Busy[]> {
    const key = `${this.config.salesEmail}:${calendarId}:${from}:${to}`;
    const hit = cache.get(key);
    if (!fresh && hit && hit.until > Date.now()) return hit.busy;
    const data = await this.request("freeBusy", {
      method: "POST",
      body: JSON.stringify({
        timeMin: from,
        timeMax: to,
        items: [{ id: calendarId }],
      }),
    });
    const calendar = data?.calendars?.[calendarId];
    if (!calendar || calendar.errors?.length || !Array.isArray(calendar.busy)) {
      const reason =
        calendar?.errors
          ?.map((e: { reason?: string }) => e.reason || "unknown")
          .join(", ") || "missing_calendar_data";
      logger.warn(
        { code: "CALENDAR_NOT_SHARED", reason },
        "Host calendar unavailable",
      );
      throw new AdminError(
        422,
        "CALENDAR_NOT_SHARED",
        `Calendar not shared or inaccessible: ${reason}. Share it with the sales account.`,
      );
    }
    const parsed = z
      .array(
        z
          .object({
            start: z.iso.datetime({ offset: true }),
            end: z.iso.datetime({ offset: true }),
          })
          .refine((v) => Date.parse(v.end) > Date.parse(v.start)),
      )
      .safeParse(calendar.busy);
    if (!parsed.success)
      throw new AdminError(
        422,
        "CALENDAR_NOT_SHARED",
        "Google returned incomplete calendar data; no slots can be offered.",
      );
    if (cache.size > 500) cache.clear();
    cache.set(key, { until: Date.now() + 45000, busy: parsed.data });
    return parsed.data;
  }
  async event(eventId: string): Promise<SalesEvent | null> {
    try {
      return salesEventSchema.parse(
        await this.request(
          `calendars/primary/events/${encodeURIComponent(eventId)}`,
        ),
      );
    } catch (e) {
      if (
        e instanceof AdminError &&
        ["GOOGLE_404", "GOOGLE_410"].includes(e.code)
      )
        return null;
      throw e;
    }
  }
  // Free/busy has no event IDs. For rescheduling, enumerate events and exclude
  // only this meeting's iCalUID, never subtract an anonymous busy interval.
  async busyExcluding(
    calendarId: string,
    from: string,
    to: string,
    eventId: string,
  ): Promise<Busy[]> {
    await this.busy(calendarId, from, to, true); // Still fail closed on sharing errors.
    const own = await this.event(eventId);
    if (!own?.iCalUID)
      throw new AdminError(
        409,
        "EVENT_NOT_FOUND",
        "The original calendar event cannot be verified.",
      );
    const busy: Busy[] = [];
    let page = "";
    do {
      const query = new URLSearchParams({
        timeMin: from,
        timeMax: to,
        singleEvents: "true",
        maxResults: "2500",
        ...(page ? { pageToken: page } : {}),
      });
      const data = await this.request(
        `calendars/${encodeURIComponent(calendarId)}/events?${query}`,
      );
      const parsed = z
        .object({
          items: z.array(salesEventSchema),
          nextPageToken: z.string().optional(),
        })
        .safeParse(data);
      if (!parsed.success)
        throw new AdminError(
          422,
          "CALENDAR_NOT_SHARED",
          "Detailed calendar access is required to safely reschedule this meeting.",
        );
      for (const item of parsed.data.items) {
        if (
          item.iCalUID === own.iCalUID ||
          item.status === "cancelled" ||
          item.transparency === "transparent"
        )
          continue;
        const start =
          item.start?.dateTime ||
          (item.start?.date ? `${item.start.date}T00:00:00+05:30` : null);
        const end =
          item.end?.dateTime ||
          (item.end?.date ? `${item.end.date}T00:00:00+05:30` : null);
        if (
          !start ||
          !end ||
          !Number.isFinite(Date.parse(start)) ||
          !Number.isFinite(Date.parse(end))
        )
          throw new AdminError(
            422,
            "CALENDAR_NOT_SHARED",
            "Incomplete calendar event data; availability cannot be verified.",
          );
        busy.push({ start, end });
      }
      page = parsed.data.nextPageToken || "";
    } while (page);
    return busy;
  }
  async create(id: string, body: Record<string, unknown>) {
    const eventId = deterministicEventId(id);
    try {
      return salesEventSchema.parse(
        await this.request(
          "calendars/primary/events?sendUpdates=all&conferenceDataVersion=1",
          {
            method: "POST",
            body: JSON.stringify({
              ...body,
              id: eventId,
              conferenceData: {
                createRequest: {
                  requestId: id,
                  conferenceSolutionKey: { type: "hangoutsMeet" },
                },
              },
            }),
          },
        ),
      );
    } catch (e) {
      if (e instanceof AdminError && e.code === "GOOGLE_409") {
        const event = await this.event(eventId);
        if (event) return event;
      }
      throw e;
    }
  }
  async patch(eventId: string, body: Record<string, unknown>) {
    return salesEventSchema.parse(
      await this.request(
        `calendars/primary/events/${encodeURIComponent(eventId)}?sendUpdates=all&conferenceDataVersion=1`,
        { method: "PATCH", body: JSON.stringify(body) },
      ),
    );
  }
  async remove(eventId: string) {
    try {
      await this.request(
        `calendars/primary/events/${encodeURIComponent(eventId)}?sendUpdates=all`,
        { method: "DELETE" },
      );
    } catch (e) {
      if (!(
        e instanceof AdminError && ["GOOGLE_404", "GOOGLE_410"].includes(e.code)
      ))
        throw e;
    }
  }
}
