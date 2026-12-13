import { cookies } from "next/headers";
import { createHash } from "node:crypto";
import { requireAdmin } from "@/infrastructure/admin/context";
import { env } from "@/config/server";
import { oauthState } from "@/infrastructure/google/security";
import { AdminError } from "@/application/admin/errors";
import { json } from "@/infrastructure/http";
export const runtime = "nodejs";
export async function GET() {
  try {
    await requireAdmin();
    if (
      !env.SALES_EMAIL ||
      !env.GOOGLE_CLIENT_ID ||
      !env.GOOGLE_CLIENT_SECRET ||
      !env.GOOGLE_CALENDAR_TOKEN_KEY ||
      !env.ADMIN_JWT_SECRET ||
      !env.GOOGLE_REDIRECT_URI
    )
      return json(
        {
          error:
            "Configure SALES_EMAIL, Google credentials, token encryption key, ADMIN_JWT_SECRET and GOOGLE_REDIRECT_URI.",
          code: "CALENDAR_NOT_CONNECTED",
        },
        503,
      );
    const { nonce, state } = oauthState(
      env.SALES_EMAIL.toLowerCase(),
      env.ADMIN_JWT_SECRET,
    );
    (await cookies()).set("sales-google-state", nonce, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/auth/google",
      maxAge: 600,
    });
    const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
    url.search = new URLSearchParams({
      client_id: env.GOOGLE_CLIENT_ID,
      redirect_uri: env.GOOGLE_REDIRECT_URI,
      response_type: "code",
      access_type: "offline",
      prompt: "consent",
      login_hint: env.SALES_EMAIL,
      scope:
        "openid email https://www.googleapis.com/auth/calendar.events https://www.googleapis.com/auth/calendar.freebusy",
      state,
      code_challenge: createHash("sha256").update(nonce).digest("base64url"),
      code_challenge_method: "S256",
    }).toString();
    return new Response(null, {
      status: 303,
      headers: {
        Location: url.href,
        "Cache-Control": "no-store",
        "Referrer-Policy": "no-referrer",
      },
    });
  } catch (e) {
    return json(
      {
        error:
          e instanceof AdminError
            ? e.message
            : "Calendar setup is unavailable.",
      },
      e instanceof AdminError ? e.status : 503,
    );
  }
}
