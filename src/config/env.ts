import { z } from "zod";
import { calPresentersSchema } from "./cal-presenters";

const optionalText = z.preprocess(
  (value) => (value === "" ? undefined : value),
  z.string().trim().min(1).optional(),
);
const optionalUrl = z.preprocess(
  (value) => (value === "" ? undefined : value),
  z
    .url()
    .refine((value) => /^https?:\/\//.test(value), "Use an HTTP(S) URL")
    .optional(),
);

export const envSchema = z
  .object({
    APP_ENV: z
      .enum(["development", "preview", "production"])
      .default("development"),
    NEXT_PUBLIC_SITE_URL: optionalUrl,
    NEXT_PUBLIC_GET_STARTED_URL: optionalUrl,
    NEXT_PUBLIC_PRIVACY_URL: optionalUrl,
    NEXT_PUBLIC_TERMS_URL: optionalUrl,
    CALCOM_PRESENTERS: z.preprocess((value) => {
      if (!value) return [];
      if (typeof value !== "string") return value;
      try {
        return JSON.parse(value);
      } catch {
        return value;
      }
    }, calPresentersSchema),
    SCHEDULING_PROVIDER: z.enum(["google", "calcom"]).default("google"),
    GOOGLE_CLIENT_ID: optionalText,
    GOOGLE_CLIENT_SECRET: optionalText,
    FATHOM_API_KEY: optionalText,
    LOCAL_OUTBOX_WORKER: z.enum(["true", "false"]).default("false"),
    FATHOM_WEBHOOK_SECRET: z.preprocess(
      (v) => (v === "" ? undefined : v),
      z
        .string()
        .regex(/^whsec_[A-Za-z0-9+/]+={0,2}$/)
        .optional(),
    ),
    LLM_PROVIDER: z
      .enum(["openai", "openai-compatible", "anthropic"])
      .default("openai"),
    LLM_API_KEY: optionalText,
    LLM_MODEL: optionalText,
    LLM_BASE_URL: optionalUrl,
    LLM_API_VERSION: optionalText,
    SALES_EMAIL: z.preprocess(
      (v) => (v === "" ? undefined : v),
      z.email().optional(),
    ),
    GOOGLE_REDIRECT_URI: optionalUrl,
    ADMIN_JWT_SECRET: z.preprocess(
      (v) => (v === "" ? undefined : v),
      z.string().min(32).optional(),
    ),
    GOOGLE_CALENDAR_CREATE_MEET: z.enum(["true", "false"]).default("false"),
    GOOGLE_CALENDAR_HOST_EMAILS: z.preprocess(
      (v) => (v === "" ? undefined : v),
      z
        .string()
        .refine((v) => {
          const emails = v.split(",").map((s) => s.trim().toLowerCase());
          return (
            emails.length === 2 &&
            new Set(emails).size === 2 &&
            emails.every((email) => z.email().safeParse(email).success)
          );
        }, "Configure two different Google Calendar email addresses")
        .optional(),
    ),
    GOOGLE_CALENDAR_TOKEN_KEY: z.preprocess(
      (v) => (v === "" ? undefined : v),
      z
        .string()
        .regex(/^[a-f0-9]{64}$/i, "Use a 32-byte hex encryption key")
        .optional(),
    ),
    GOOGLE_CALENDAR_SETUP_SECRET: z.preprocess(
      (v) => (v === "" ? undefined : v),
      z.string().min(32).optional(),
    ),
    BOOKING_DURATION_MINUTES: z.coerce
      .number()
      .int()
      .min(10)
      .max(120)
      .default(30),
    BOOKING_BUFFER_MINUTES: z.coerce.number().int().min(0).max(120).default(10),
    BOOKING_NOTICE_MINUTES: z.coerce
      .number()
      .int()
      .min(0)
      .max(10080)
      .default(120),
    BOOKING_HORIZON_DAYS: z.coerce.number().int().min(1).max(90).default(30),
    BOOKING_START_HOUR: z.coerce
      .number()
      .multipleOf(0.5)
      .min(0)
      .max(23.5)
      .default(10.5),
    BOOKING_END_HOUR: z.coerce.number().int().min(1).max(24).default(18),
    BOOKING_WEEKDAYS: z
      .string()
      .regex(/^[0-6](,[0-6])*$/)
      .default("1,2,3,4,5"),
    NEXT_PUBLIC_GTM_ID: z.preprocess(
      (v) => (v === "" ? undefined : v),
      z
        .string()
        .regex(/^GTM-[A-Z0-9]+$/)
        .optional(),
    ),
    MONGODB_URI: z.preprocess(
      (value) => (value === "" ? undefined : value),
      z
        .string()
        .trim()
        .regex(/^mongodb(?:\+srv)?:\/\//, "Use a MongoDB connection URI")
        .optional(),
    ),
    DATABASE_URL: optionalText,
    DIRECT_URL: optionalText,
    UPSTASH_REDIS_REST_URL: optionalUrl,
    UPSTASH_REDIS_REST_TOKEN: optionalText,
    RESEND_API_KEY: optionalText,
    EMAIL_FROM: optionalText,
    CALCOM_WEBHOOK_SECRET: optionalText,
    CRM_ADAPTER: z.enum(["mock", "http", "sheets"]).default("mock"),
    CRM_BASE_URL: optionalUrl,
    CRM_CONTRACT_VERIFIED: z.enum(["true", "false"]).default("false"),
    CRM_API_KEY: optionalText,
    CRON_SECRET: optionalText,
    SENTRY_DSN: optionalUrl,
    NEXT_PUBLIC_SENTRY_DSN: optionalUrl,
    SENTRY_ORG: optionalText,
    SENTRY_PROJECT: optionalText,
    SENTRY_AUTH_TOKEN: optionalText,
    NEXT_PUBLIC_CONTACT_EMAIL: optionalText,
    NEXT_PUBLIC_CONTACT_PHONE: optionalText,
    ROUTE_QUALIFIER_EMAIL: optionalText,
    ROUTE_PRESENTER_EMAILS: optionalText,
    ROUTE_CLOSING_EMAILS: optionalText,
    META_API_VERSION: z
      .string()
      .regex(/^v[0-9]+\.[0-9]+$/)
      .default("v23.0"),
    META_CAPI_TOKEN: optionalText,
    META_PIXEL_ID: z.preprocess(
      (v) => (v === "" ? undefined : v),
      z
        .string()
        .regex(/^[0-9]{10,20}$/, "Use the numeric dataset ID")
        .optional(),
    ),
    META_CAPI_ACCESS_TOKEN: optionalText,
    META_TEST_EVENT_CODE: optionalText,
    LEADS_SHEET_WEBHOOK_URL: optionalUrl,
    LEADS_SHEET_SECRET: z.preprocess(
      (v) => (v === "" ? undefined : v),
      z.string().min(24).optional(),
    ),
  })
  .superRefine((env, ctx) => {
    if (env.MONGODB_URI && env.SCHEDULING_PROVIDER !== "google")
      ctx.addIssue({
        code: "custom",
        path: ["SCHEDULING_PROVIDER"],
        message: "The MongoDB backend uses the sales-account Google provider",
      });
    if (env.BOOKING_END_HOUR <= env.BOOKING_START_HOUR)
      ctx.addIssue({
        code: "custom",
        path: ["BOOKING_END_HOUR"],
        message: "End hour must follow start hour",
      });
    const require = (key: keyof typeof env) => {
      if (!env[key])
        ctx.addIssue({
          code: "custom",
          path: [key],
          message: "Required for this configuration",
        });
    };
    if (env.LEADS_SHEET_WEBHOOK_URL || env.LEADS_SHEET_SECRET) {
      require("LEADS_SHEET_WEBHOOK_URL");
      require("LEADS_SHEET_SECRET");
    }
    if (env.CRM_ADAPTER === "http") {
      require("CRM_BASE_URL");
      require("CRM_API_KEY");
    }
    if (env.CRM_ADAPTER === "sheets") {
      ctx.addIssue({
        code: "custom",
        path: ["CRM_ADAPTER"],
        message:
          "Sheets adapter is not implemented; use mock until integration is available",
      });
    }
    if (env.APP_ENV === "production") {
      (
        [
          "NEXT_PUBLIC_SITE_URL",
          "NEXT_PUBLIC_PRIVACY_URL",
          "NEXT_PUBLIC_TERMS_URL",
          "UPSTASH_REDIS_REST_URL",
          "UPSTASH_REDIS_REST_TOKEN",
          "RESEND_API_KEY",
          "EMAIL_FROM",
          "CRON_SECRET",
          "NEXT_PUBLIC_CONTACT_EMAIL",
          "ROUTE_QUALIFIER_EMAIL",
          "ROUTE_PRESENTER_EMAILS",
        ] as const
      ).forEach(require);
      if (env.MONGODB_URI) {
        require("ADMIN_JWT_SECRET");
      } else {
        require("DATABASE_URL");
        require("DIRECT_URL");
      }
      (env.SCHEDULING_PROVIDER === "google"
        ? ([
            "GOOGLE_CLIENT_ID",
            "GOOGLE_CLIENT_SECRET",
            "GOOGLE_CALENDAR_TOKEN_KEY",
          ] as const)
        : (["CALCOM_WEBHOOK_SECRET"] as const)
      ).forEach(require);
      if (env.SCHEDULING_PROVIDER === "google") {
        if (env.MONGODB_URI) {
          require("SALES_EMAIL");
          require("GOOGLE_REDIRECT_URI");
        } else {
          require("GOOGLE_CALENDAR_HOST_EMAILS");
          require("GOOGLE_CALENDAR_SETUP_SECRET");
        }
      }
      if (env.SCHEDULING_PROVIDER === "calcom" && !env.CALCOM_PRESENTERS.length)
        ctx.addIssue({
          code: "custom",
          path: ["CALCOM_PRESENTERS"],
          message: "Configure at least one Cal.com presenter",
        });
      if (env.CRM_CONTRACT_VERIFIED !== "true")
        ctx.addIssue({
          code: "custom",
          path: ["CRM_CONTRACT_VERIFIED"],
          message:
            "Verify the CRM mapping and idempotency contract before production",
        });
      if (env.CRM_ADAPTER !== "http")
        ctx.addIssue({
          code: "custom",
          path: ["CRM_ADAPTER"],
          message: "Production requires the real HTTP CRM adapter",
        });
    }
  });

/** Validate server configuration without exposing values in error messages. */
export function parseEnv(input: Record<string, string | undefined>) {
  const result = envSchema.safeParse({
    ...input,
    APP_ENV:
      input.APP_ENV ||
      (input.VERCEL_ENV === "production"
        ? "production"
        : input.VERCEL_ENV === "preview"
          ? "preview"
          : "development"),
  });
  if (!result.success) {
    throw new Error(
      `Invalid environment configuration:\n${result.error.issues.map((issue) => `- ${issue.path.join(".")}: ${issue.message}`).join("\n")}`,
    );
  }
  return result.data;
}
