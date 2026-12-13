import { randomUUID } from "node:crypto";
import {
  Schema,
  type Connection,
  type InferSchemaType,
  type Model,
} from "mongoose";

const options = {
  timestamps: true,
  versionKey: false,
  strict: "throw" as const,
  autoIndex: false,
  autoCreate: false,
  bufferCommands: false,
} as const;
const id = () => ({ type: String, default: randomUUID });
const email = () => ({
  type: String,
  required: true,
  trim: true,
  lowercase: true,
  match: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
});
const clock = () => ({
  type: String,
  required: true,
  match: /^(?:[01]\d|2[0-3]):[0-5]\d$/,
});
const intervalSchema = new Schema(
  { start: clock(), end: clock() },
  { _id: false, strict: "throw" },
);
intervalSchema.pre("validate", function () {
  if (this.start && this.end && this.start >= this.end)
    this.invalidate("end", "End must follow start.");
});
const availabilitySchema = new Schema(
  {
    timezone: { type: String, enum: ["Asia/Kolkata"], default: "Asia/Kolkata" },
    workingDays: {
      type: [Number],
      default: () => [1, 2, 3, 4, 5],
      validate: {
        validator: (days: number[]) =>
          days.length > 0 &&
          new Set(days).size === days.length &&
          days.every((day) => Number.isInteger(day) && day >= 0 && day <= 6),
        message: "Use distinct weekday numbers from 0 to 6.",
      },
    },
    workingHours: {
      type: intervalSchema,
      required: true,
      default: () => ({ start: "10:30", end: "18:00" }),
    },
    breaks: {
      type: [intervalSchema],
      default: () => [{ start: "13:00", end: "15:00" }],
    },
    slotDuration: { type: Number, enum: [30, 60], default: 30 },
    bufferMinutes: {
      type: Number,
      min: 0,
      max: 120,
      default: 10,
      validate: Number.isInteger,
    },
    minNoticeHours: { type: Number, min: 0, max: 168, default: 2 },
    maxDaysAhead: {
      type: Number,
      min: 1,
      max: 90,
      default: 30,
      validate: Number.isInteger,
    },
  },
  { _id: false, strict: "throw" },
);
availabilitySchema.pre("validate", function () {
  const hours = this.workingHours;
  if (!hours) return;
  const sorted = [...this.breaks].sort((a, b) =>
    a.start.localeCompare(b.start),
  );
  for (let index = 0; index < sorted.length; index++) {
    const current = sorted[index];
    if (current.start < hours.start || current.end > hours.end)
      this.invalidate("breaks", "Breaks must be within working hours.");
    if (index > 0 && sorted[index - 1].end > current.start)
      this.invalidate("breaks", "Breaks must not overlap.");
  }
});

export const hostSchema = new Schema(
  {
    _id: id(),
    name: { type: String, required: true, trim: true },
    email: email(),
    calendarId: { type: String, required: true, trim: true },
    isActive: { type: Boolean, default: true },
    deletedAt: { type: Date, default: null },
    availability: {
      type: availabilitySchema,
      required: true,
      default: () => ({}),
    },
    timeOff: {
      type: [
        new Schema(
          {
            startUtc: { type: Date, required: true },
            endUtc: { type: Date, required: true },
          },
          { _id: false },
        ),
      ],
      default: () => [],
    },
    // Every allocation transaction increments this host document to prevent write skew.
    bookingRevision: { type: Number, default: 0 },
  },
  options,
);
hostSchema.index({ email: 1 }, { unique: true });
hostSchema.index({ calendarId: 1 }, { unique: true });
hostSchema.index({ isActive: 1 });

export const leadSchema = new Schema(
  {
    _id: id(),
    dedupeKey: { type: String, required: true },
    kind: {
      type: String,
      enum: ["DEMO_BOOKING", "PLAN_ENQUIRY"],
      required: true,
    },
    fullName: { type: String, required: true },
    companyName: { type: String, required: true },
    email: email(),
    phoneE164: { type: String, required: true },
    industry: String,
    teamSize: String,
    interestedIn: String,
    painPoint: String,
    planInterest: String,
    status: {
      type: String,
      enum: ["NEW", "QUALIFIED", "BOOKED", "CANCELLED", "CONTACTED", "LOST"],
      default: "NEW",
    },
    assignedHostId: { type: String, ref: "Host", default: null },
    assignedOwner: { type: String, default: null },
    followUpAt: Date,
    qualificationNotes: String,
    consentAt: { type: Date, required: true },
    consentSource: { type: String, required: true },
    marketingConsent: { type: Boolean, default: false },
    attribution: { type: Map, of: String, default: () => ({}) },
    utmSource: String,
    utmMedium: String,
    utmCampaign: String,
    utmContent: String,
    utmTerm: String,
    gclid: String,
    fbclid: String,
    fbp: String,
    fbc: String,
    landingPageUrl: String,
    referrer: String,
    crmLeadId: String,
    crmSyncedAt: Date,
  },
  options,
);
leadSchema.index({ dedupeKey: 1 }, { unique: true });
leadSchema.index({ email: 1 });
leadSchema.index({ createdAt: 1 });

export const meetingSchema = new Schema(
  {
    _id: id(),
    leadId: { type: String, ref: "Lead", required: true },
    hostId: { type: String, ref: "Host", required: true },
    requestKey: { type: String, required: true },
    startUtc: { type: Date, required: true },
    endUtc: { type: Date, required: true },
    status: {
      type: String,
      enum: [
        "pending",
        "confirmed",
        "failed",
        "cancelled",
        "completed",
        "transcribed",
        "analyzed",
      ],
      default: "pending",
    },
    googleEventId: { type: String, default: null },
    meetLink: { type: String, default: null },
    fathomMeetingId: { type: String, default: null },
    processingUntil: { type: Date, default: null },
    failureCode: { type: String, default: null },
    recoveryRequired: { type: Boolean, default: false },
    notes: { type: String, default: "", maxlength: 4000 },
    deletedAt: { type: Date, default: null },
    completedAt: { type: Date, default: null },
    transcript: { type: String, default: null },
    transcriptSegments: { type: [Schema.Types.Mixed], default: undefined },
    transcriptHash: { type: String, default: null },
    transcribedAt: { type: Date, default: null },
    analyzedAt: { type: Date, default: null },
    currentAnalysisId: { type: String, default: null },
    currentAnalysisRevision: { type: Number, default: 0 },
    analysisRevision: { type: Number, default: 0 },
    analysisStatus: {
      type: String,
      enum: [
        "not_started",
        "queued",
        "processing",
        "analyzed",
        "analysis_failed",
      ],
      default: "not_started",
    },
    analysisError: { type: String, default: null },
    thankYouSentAt: { type: Date, default: null },
    thankYouQueuedAt: { type: Date, default: null },
    autoAnalysisQueuedAt: { type: Date, default: null },
    thankYouProviderId: { type: String, default: null },
    thankYouFirstAttemptAt: { type: Date, default: null },
    thankYouState: {
      type: String,
      enum: ["pending", "sending", "sent", "needs_review"],
      default: "pending",
    },
    thankYouMessage: {
      type: new Schema(
        { from: String, to: String, subject: String, text: String },
        { _id: false },
      ),
      default: null,
    },
    automationError: { type: String, default: null },
  },
  options,
);
meetingSchema.pre("validate", function () {
  if (this.startUtc && this.endUtc && this.endUtc <= this.startUtc)
    this.invalidate("endUtc", "Meeting end must follow its start.");
});
meetingSchema.index(
  { hostId: 1, startUtc: 1 },
  {
    name: "unique_active_host_start",
    unique: true,
    partialFilterExpression: { status: { $in: ["pending", "confirmed"] } },
  },
);
meetingSchema.index({ hostId: 1, status: 1, startUtc: 1, endUtc: 1 });
meetingSchema.index({ requestKey: 1 }, { unique: true });
meetingSchema.index(
  { googleEventId: 1 },
  {
    unique: true,
    partialFilterExpression: { googleEventId: { $type: "string" } },
  },
);
meetingSchema.index({ leadId: 1, createdAt: -1 });
meetingSchema.index({ status: 1, processingUntil: 1, updatedAt: 1 });
meetingSchema.index({ status: 1, endUtc: 1, thankYouSentAt: 1 });
meetingSchema.index({ deletedAt: 1, startUtc: 1 });
meetingSchema.index(
  { fathomMeetingId: 1 },
  {
    unique: true,
    partialFilterExpression: { fathomMeetingId: { $type: "string" } },
  },
);

export const settingSchema = new Schema(
  {
    _id: id(),
    key: { type: String, required: true },
    value: { type: Schema.Types.Mixed, required: true },
  },
  options,
);
settingSchema.index({ key: 1 }, { unique: true });

export const oauthTokenSchema = new Schema(
  {
    _id: id(),
    provider: { type: String, enum: ["google"], default: "google" },
    email: email(),
    encryptedRefreshToken: { type: String, required: true, select: false },
    scopes: { type: [String], required: true },
    needsReconnect: { type: Boolean, default: false },
    connectedAt: { type: Date, default: Date.now },
    lastErrorCode: { type: String, default: null },
  },
  options,
);
oauthTokenSchema.index({ provider: 1, email: 1 }, { unique: true });

export const outboxJobSchema = new Schema(
  {
    _id: id(),
    type: {
      type: String,
      enum: [
        "CRM_UPSERT_LEAD",
        "CRM_UPDATE_BOOKING",
        "NOTIFY_TEAM",
        "META_CAPI",
        "FATHOM_INGEST",
        "THANK_YOU_EMAIL",
        "ANALYZE_MEETING",
      ],
      required: true,
    },
    payload: {
      type: new Schema(
        {
          leadId: String,
          meetingId: String,
          recordingId: String,
          analysisRunId: String,
          bookingUid: String,
          conversion: Boolean,
        },
        { _id: false, strict: "throw" },
      ),
      required: true,
    },
    idempotencyKey: { type: String, required: true },
    status: {
      type: String,
      enum: ["pending", "processing", "done", "failed"],
      default: "pending",
    },
    attempts: { type: Number, min: 0, default: 0 },
    nextRunAt: { type: Date, default: Date.now },
    leaseToken: { type: String, default: null },
    leaseExpiresAt: { type: Date, default: null },
    lastError: { type: String, default: null },
  },
  options,
);
outboxJobSchema.index({ idempotencyKey: 1 }, { unique: true });
outboxJobSchema.index({ status: 1, nextRunAt: 1, createdAt: 1 });
outboxJobSchema.index({ status: 1, leaseExpiresAt: 1 });

export type HostRecord = InferSchemaType<typeof hostSchema>;
export type LeadRecord = InferSchemaType<typeof leadSchema>;
export type MeetingRecord = InferSchemaType<typeof meetingSchema>;
export type OAuthTokenRecord = InferSchemaType<typeof oauthTokenSchema>;

export const adminUserSchema = new Schema(
  {
    _id: id(),
    email: email(),
    passwordHash: { type: String, required: true, select: false },
    name: { type: String, trim: true, default: "" },
    role: { type: String, enum: ["owner", "admin"] },
    invitationPending: { type: Boolean, default: false },
    theme: { type: String, enum: ["light", "dark"], default: "light" },
    isActive: { type: Boolean, default: true },
    tokenVersion: { type: Number, default: 0 },
  },
  options,
);
adminUserSchema.index({ email: 1 }, { unique: true });
export const adminActionTokenSchema = new Schema(
  {
    _id: { type: String, required: true },
    adminId: { type: String, required: true },
    purpose: { type: String, enum: ["reset", "invite"], required: true },
    authVersion: { type: Number, required: true },
    expiresAt: { type: Date, required: true },
    usedAt: { type: Date, default: null },
  },
  options,
);
adminActionTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
adminActionTokenSchema.index({ adminId: 1 });
export const loginAttemptSchema = new Schema(
  {
    _id: { type: String, required: true },
    count: { type: Number, default: 0 },
    expiresAt: { type: Date, required: true },
  },
  { ...options, timestamps: false },
);
loginAttemptSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
// A durable mutation holds both the old meeting and target slot until Google is
// verified. It is never expired automatically after an ambiguous network result.
export const meetingOperationSchema = new Schema(
  {
    _id: { type: String, required: true },
    action: {
      type: String,
      enum: ["create", "update", "cancel", "delete"],
      required: true,
    },
    targetHostId: { type: String, required: true },
    startUtc: { type: Date, required: true },
    endUtc: { type: Date, required: true },
    notes: { type: String, default: "" },
    leaseToken: { type: String, default: null },
    leaseExpiresAt: { type: Date, default: null },
    // Missing on older operations means an earlier write may have committed.
    writeState: {
      type: String,
      enum: ["not_started", "unknown"],
      default: "unknown",
    },
  },
  options,
);
meetingOperationSchema.index({ targetHostId: 1, startUtc: 1, endUtc: 1 });

export const fathomEventSchema = new Schema(
  {
    _id: { type: String, required: true },
    recordingId: { type: String, required: true },
    payloadHash: { type: String, required: true },
    receivedAt: { type: Date, default: Date.now },
    processedAt: { type: Date, default: null },
  },
  options,
);
fathomEventSchema.index({ recordingId: 1, processedAt: 1 });
export const fathomRecordingSchema = new Schema(
  {
    _id: { type: String, required: true },
    title: { type: String, required: true },
    meetingUrl: { type: String, default: null },
    fathomUrl: { type: String, required: true },
    scheduledStartUtc: { type: Date, required: true },
    scheduledEndUtc: { type: Date, required: true },
    recordingEndUtc: { type: Date, required: true },
    payload: { type: Schema.Types.Mixed, required: true, select: false },
    matchedMeetingId: { type: String, default: null },
    matchSource: {
      type: String,
      enum: ["automatic", "manual"],
      default: "automatic",
    },
    state: {
      type: String,
      enum: ["pending", "unmatched", "matched", "failed"],
      default: "pending",
    },
    reason: { type: String, default: null },
    linkedBy: { type: String, default: null },
  },
  options,
);
fathomRecordingSchema.index({ state: 1, createdAt: -1 });
export const promptSchema = new Schema(
  {
    _id: id(),
    text: { type: String, required: true, immutable: true, maxlength: 30000 },
    version: { type: Number, required: true, immutable: true },
    isActive: { type: Boolean, default: true },
    updatedBy: { type: String, required: true, immutable: true },
  },
  { ...options, timestamps: { createdAt: true, updatedAt: false } },
);
promptSchema.index({ version: 1 }, { unique: true });
promptSchema.index(
  { isActive: 1 },
  { unique: true, partialFilterExpression: { isActive: true } },
);
export const analysisRunSchema = new Schema(
  {
    _id: id(),
    meetingId: { type: String, required: true },
    requestKey: { type: String, required: true },
    promptVersion: { type: Number, required: true },
    promptText: { type: String, required: true, select: false },
    transcriptHash: { type: String, required: true },
    transcript: { type: String, default: "", select: false },
    revision: { type: Number, required: true },
    requestedBy: { type: String, required: true },
    status: {
      type: String,
      enum: ["queued", "processing", "succeeded", "failed"],
      default: "queued",
    },
    invalidAttempts: { type: Number, default: 0 },
    error: { type: String, default: null },
    rawResponses: { type: [String], default: () => [], select: false },
    provider: { type: String, default: null },
    model: { type: String, default: null },
  },
  options,
);
analysisRunSchema.index({ requestKey: 1 }, { unique: true });
analysisRunSchema.index({ meetingId: 1, createdAt: -1 });
export const analysisSchema = new Schema(
  {
    _id: id(),
    meetingId: { type: String, required: true },
    runId: { type: String, required: true },
    promptVersion: { type: Number, required: true },
    revision: { type: Number, required: true },
    verdict: {
      type: String,
      enum: ["interested", "not_interested", "unclear"],
      required: true,
    },
    score: { type: Number, min: 0, max: 100, required: true },
    reasons: { type: [String], required: true },
    summary: { type: String, required: true },
    nextStep: { type: String, required: true },
    rawResponse: { type: String, required: true, select: false },
    provider: String,
    model: String,
  },
  { ...options, timestamps: { createdAt: true, updatedAt: false } },
);
analysisSchema.index({ runId: 1 }, { unique: true });
analysisSchema.index({ meetingId: 1, createdAt: -1 });

// Register per connection: Next.js reloads and replica-set tests must not share models.
export function mongoModels(connection: Connection) {
  return {
    Host:
      (connection.models.Host as Model<HostRecord>) ||
      connection.model("Host", hostSchema, "hosts"),
    Lead:
      (connection.models.Lead as Model<LeadRecord>) ||
      connection.model("Lead", leadSchema, "leads"),
    Meeting:
      (connection.models.Meeting as Model<MeetingRecord>) ||
      connection.model("Meeting", meetingSchema, "meetings"),
    Setting:
      (connection.models.Setting as Model<
        InferSchemaType<typeof settingSchema>
      >) || connection.model("Setting", settingSchema, "settings"),
    OAuthToken:
      (connection.models.OAuthToken as Model<OAuthTokenRecord>) ||
      connection.model("OAuthToken", oauthTokenSchema, "oauth_tokens"),
    OutboxJob:
      (connection.models.OutboxJob as Model<
        InferSchemaType<typeof outboxJobSchema>
      >) || connection.model("OutboxJob", outboxJobSchema, "outbox_jobs"),
    AdminUser:
      (connection.models.AdminUser as Model<
        InferSchemaType<typeof adminUserSchema>
      >) || connection.model("AdminUser", adminUserSchema, "admin_users"),
    AdminActionToken:
      (connection.models.AdminActionToken as Model<
        InferSchemaType<typeof adminActionTokenSchema>
      >) ||
      connection.model(
        "AdminActionToken",
        adminActionTokenSchema,
        "admin_action_tokens",
      ),
    LoginAttempt:
      (connection.models.LoginAttempt as Model<
        InferSchemaType<typeof loginAttemptSchema>
      >) ||
      connection.model(
        "LoginAttempt",
        loginAttemptSchema,
        "admin_login_attempts",
      ),
    MeetingOperation:
      (connection.models.MeetingOperation as Model<
        InferSchemaType<typeof meetingOperationSchema>
      >) ||
      connection.model(
        "MeetingOperation",
        meetingOperationSchema,
        "meeting_operations",
      ),
    FathomEvent:
      (connection.models.FathomEvent as Model<
        InferSchemaType<typeof fathomEventSchema>
      >) || connection.model("FathomEvent", fathomEventSchema, "fathom_events"),
    FathomRecording:
      (connection.models.FathomRecording as Model<
        InferSchemaType<typeof fathomRecordingSchema>
      >) ||
      connection.model(
        "FathomRecording",
        fathomRecordingSchema,
        "fathom_recordings",
      ),
    Prompt:
      (connection.models.Prompt as Model<
        InferSchemaType<typeof promptSchema>
      >) || connection.model("Prompt", promptSchema, "prompts"),
    AnalysisRun:
      (connection.models.AnalysisRun as Model<
        InferSchemaType<typeof analysisRunSchema>
      >) || connection.model("AnalysisRun", analysisRunSchema, "analysis_runs"),
    Analysis:
      (connection.models.Analysis as Model<
        InferSchemaType<typeof analysisSchema>
      >) || connection.model("Analysis", analysisSchema, "analyses"),
  };
}

export async function ensureMongoIndexes(connection: Connection) {
  const models = mongoModels(connection);
  // Add required indexes without dropping any existing indexes or data.
  for (const model of Object.values(models)) await model.createIndexes();
  return models;
}
