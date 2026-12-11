import { z } from "zod";
import type { BusyPeriod } from "@/domain/scheduling";
import { AppError } from "@/application/CreateOrUpdateLead";
import { safeMeetingUrl } from "@/lib/security";
import { decryptRefreshToken } from "./security";

const eventSchema = z.object({
  id: z.string(),
  status: z.string(),
  description: z.string().optional(),
  start: z.object({ dateTime: z.string().optional() }).optional(),
  end: z.object({ dateTime: z.string().optional() }).optional(),
  hangoutLink: z.string().optional(),
  conferenceData: z
    .object({
      entryPoints: z
        .array(z.object({ entryPointType: z.string(), uri: z.string() }))
        .optional(),
      createRequest: z
        .object({
          status: z.object({ statusCode: z.string() }).optional(),
        })
        .optional(),
    })
    .optional(),
  attendees: z
    .array(z.object({ email: z.string().optional() }).passthrough())
    .optional(),
  htmlLink: z.string().optional(),
  extendedProperties: z
    .object({ private: z.record(z.string(), z.string()).optional() })
    .optional(),
});
export type GoogleEvent = z.infer<typeof eventSchema>;
export function googleMeetingUrl(event: GoogleEvent) {
  return (
    safeMeetingUrl(event.hangoutLink) ||
    safeMeetingUrl(
      event.conferenceData?.entryPoints?.find(
        (entry) => entry.entryPointType === "video",
      )?.uri,
    )
  );
}
export class GoogleApiError extends Error {
  constructor(public status: number) {
    super("Google Calendar request failed");
  }
}
export class GoogleRefreshError extends AppError {
  constructor(
    public readonly code: "GOOGLE_REFRESH_RECONNECT" | "GOOGLE_REFRESH_FAILED",
  ) {
    super(
      503,
      "We can’t reach the calendar right now. Please try again later.",
    );
  }
}
export class GoogleCalendar {
  constructor(
    private config: {
      clientId: string;
      clientSecret: string;
      tokenKey: string;
    },
    private http: typeof fetch = fetch,
  ) {}
  async accessToken(encryptedToken: string) {
    const response = await this.http("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: this.config.clientId,
        client_secret: this.config.clientSecret,
        refresh_token: decryptRefreshToken(
          encryptedToken,
          this.config.tokenKey,
        ),
        grant_type: "refresh_token",
      }),
      signal: AbortSignal.timeout(12000),
      cache: "no-store",
    });
    if (!response.ok) {
      const body: unknown = await response.json().catch(() => null);
      const reconnect =
        typeof body === "object" &&
        body !== null &&
        "error" in body &&
        body.error === "invalid_grant";
      throw new GoogleRefreshError(
        reconnect ? "GOOGLE_REFRESH_RECONNECT" : "GOOGLE_REFRESH_FAILED",
      );
    }
    return z.object({ access_token: z.string() }).parse(await response.json())
      .access_token;
  }
  private async request(token: string, path: string, init?: RequestInit) {
    const response = await this.http(
      `https://www.googleapis.com/calendar/v3/${path}`,
      {
        ...init,
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        cache: "no-store",
        signal: AbortSignal.timeout(12000),
      },
    );
    if (!response.ok) throw new GoogleApiError(response.status);
    return response.json();
  }
  async busy(
    token: string,
    calendarId: string,
    start: string,
    end: string,
  ): Promise<BusyPeriod[]> {
    const response = z
      .object({
        calendars: z.record(
          z.string(),
          z.object({
            errors: z.array(z.unknown()).optional(),
            busy: z.array(
              z.object({
                start: z.iso.datetime({ offset: true }),
                end: z.iso.datetime({ offset: true }),
              }),
            ),
          }),
        ),
      })
      .parse(
        await this.request(token, "freeBusy", {
          method: "POST",
          body: JSON.stringify({
            timeMin: start,
            timeMax: end,
            items: [{ id: calendarId }],
          }),
        }),
      );
    const calendar = response.calendars[calendarId];
    if (!calendar || calendar.errors?.length)
      throw new AppError(
        503,
        "Calendar availability is temporarily unavailable. Please try again.",
      );
    return calendar.busy;
  }
  async event(
    token: string,
    calendarId: string,
    eventId: string,
  ): Promise<GoogleEvent | null> {
    try {
      return eventSchema.parse(
        await this.request(
          token,
          `calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(eventId)}`,
        ),
      );
    } catch (error) {
      if (error instanceof GoogleApiError && error.status === 404) return null;
      throw error;
    }
  }
  async create(
    token: string,
    calendarId: string,
    data: {
      eventId: string;
      leadId: string;
      topic?: string | null;
      start: string;
      end: string;
    },
  ) {
    const topic = data.topic || "AI CRM";
    const event = await this.request(
      token,
      `calendars/${encodeURIComponent(calendarId)}/events?sendUpdates=none&conferenceDataVersion=1`,
      {
        method: "POST",
        body: JSON.stringify({
          id: data.eventId,
          summary: `Bizgenix demo: ${topic}`,
          description: `Demo topic: ${topic}\nTo change this appointment, contact the organizer through this calendar invitation.`,
          start: { dateTime: data.start, timeZone: "Asia/Kolkata" },
          end: { dateTime: data.end, timeZone: "Asia/Kolkata" },
          conferenceData: {
            createRequest: {
              requestId: data.eventId,
              conferenceSolutionKey: { type: "hangoutsMeet" },
            },
          },
          transparency: "opaque",
          guestsCanModify: false,
          guestsCanInviteOthers: false,
          extendedProperties: {
            private: {
              leadId: data.leadId,
              source: "bizgenix-website",
              inviteWithMeet: "true",
            },
          },
        }),
      },
    );
    return eventSchema.parse(event);
  }

  async inviteGuest(
    token: string,
    calendarId: string,
    event: GoogleEvent,
    guest: { email: string; displayName: string },
  ) {
    const meetingUrl = googleMeetingUrl(event);
    if (!meetingUrl)
      throw new AppError(503, "Google is still creating your meeting link.");
    const description = event.description?.includes(meetingUrl)
      ? event.description
      : [event.description, `Join with Google Meet\n${meetingUrl}`]
          .filter(Boolean)
          .join("\n\n");
    await this.request(
      token,
      `calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(event.id)}?sendUpdates=all&conferenceDataVersion=1`,
      {
        method: "PATCH",
        body: JSON.stringify({
          description,
          attendees: [...(event.attendees || []), guest],
        }),
      },
    );
  }
}
