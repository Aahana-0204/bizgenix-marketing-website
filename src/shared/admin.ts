import { z } from "zod";
import type { AnalysisView, AnalysisRunView } from "./post-meeting";
const clock = z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/);
const interval = z
  .object({ start: clock, end: clock })
  .refine((v) => v.end > v.start, "End must follow start");
export function normalizeCalendarId(value: string) {
  const input = value.trim();
  try {
    const url = new URL(input);
    if (
      url.protocol === "https:" &&
      url.hostname === "calendar.google.com" &&
      url.pathname.endsWith("/embed")
    )
      return (url.searchParams.get("src") || "").trim();
  } catch {
    // Plain Google Calendar IDs are accepted directly.
  }
  return input;
}
const calendarIdInput = z
  .string()
  .trim()
  .max(2048)
  .transform(normalizeCalendarId)
  .pipe(
    z
      .string()
      .min(1, "Enter a Google Calendar ID or embed link.")
      .max(254)
      .refine(
        (value) => !/\s|:\/\//.test(value),
        "Use a Calendar ID or a https://calendar.google.com/calendar/embed link.",
      ),
  );
export const calendarAccessInput = z.object({ calendarId: calendarIdInput });
export const hostInput = z.object({
  name: z.string().trim().min(1).max(120),
  email: z.email().transform((v) => v.toLowerCase()),
  calendarId: calendarIdInput,
  isActive: z.boolean(),
  availability: z.object({
    timezone: z.literal("Asia/Kolkata"),
    workingDays: z
      .array(z.number().int().min(0).max(6))
      .min(1)
      .max(7)
      .refine((v) => new Set(v).size === v.length),
    workingHours: interval,
    breaks: z.array(interval).max(10),
    slotDuration: z.union([z.literal(30), z.literal(60)]),
    bufferMinutes: z.number().int().min(0).max(120),
    minNoticeHours: z.number().min(0).max(168),
    maxDaysAhead: z.number().int().min(1).max(90),
  }),
  timeOff: z
    .array(
      z
        .object({ startUtc: z.iso.datetime(), endUtc: z.iso.datetime() })
        .refine((v) => v.endUtc > v.startUtc, "Time off end must follow start"),
    )
    .max(100),
});
export type HostInput = z.infer<typeof hostInput>;
export type AdminHost = HostInput & { _id: string; deletedAt?: string | null };
export const defaultHost: HostInput = {
  name: "",
  email: "",
  calendarId: "",
  isActive: true,
  availability: {
    timezone: "Asia/Kolkata",
    workingDays: [1, 2, 3, 4, 5],
    workingHours: { start: "10:30", end: "18:00" },
    breaks: [{ start: "13:00", end: "15:00" }],
    slotDuration: 30,
    bufferMinutes: 10,
    minNoticeHours: 2,
    maxDaysAhead: 30,
  },
  timeOff: [],
};
export type AdminLead = {
  _id: string;
  fullName: string;
  companyName: string;
  email: string;
  phoneE164: string;
  status: string;
  assignedHostId?: string | null;
  createdAt?: string;
  consentAt?: string | null;
  consentSource?: string | null;
  meetings: AdminMeeting[];
};
export type AdminMeeting = {
  _id: string;
  leadId: string;
  hostId: string;
  startUtc: string;
  endUtc: string;
  status: string;
  meetLink?: string;
  createdAt?: string;
  completedAt?: string | null;
  notes: string;
  recoveryRequired: boolean;
  lead?: Omit<AdminLead, "meetings">;
  host?: AdminHost;
  operationPending?: boolean;
  transcript?: string | null;
  transcribedAt?: string | null;
  analysisStatus?:
    "not_started" | "queued" | "processing" | "analyzed" | "analysis_failed";
  analysisError?: string | null;
  fathomMeetingId?: string | null;
  thankYouSentAt?: string | null;
  thankYouState?: string;
  automationError?: string | null;
  analysis?: AnalysisView;
  analyses?: AnalysisView[];
  analysisRuns?: AnalysisRunView[];
  currentAnalysisId?: string | null;
  thankYouJob?: { status: string; lastError?: string; attempts: number } | null;
};
export type AdminSlot = {
  startUtc: string;
  endUtc: string;
  hostId: string;
  hostName: string;
};
export const meetingInput = z.object({
  leadId: z.string().min(1).max(100),
  hostId: z.string().min(1).max(100),
  startUtc: z.iso.datetime(),
  notes: z.string().max(4000).default(""),
  requestKey: z.uuid(),
});
export const updateMeetingInput = z.object({
  hostId: z.string().min(1).max(100).optional(),
  startUtc: z.iso.datetime().optional(),
  notes: z.string().max(4000).optional(),
  action: z.enum(["update", "cancel", "delete"]).default("update"),
});
