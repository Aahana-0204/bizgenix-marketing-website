import { cookies } from "next/headers";
import { z } from "zod";
import { requireAdmin } from "@/infrastructure/admin/context";
import { env } from "@/config/server";
import {
  encryptRefreshToken,
  verifyOAuthState,
} from "@/infrastructure/google/security";
import { clearSalesBusyCache } from "@/infrastructure/google/sales-calendar";
import { reportFailure } from "@/infrastructure/logger";
export const runtime = "nodejs";
export async function GET(request: Request) {
  const jar = await cookies(),
    nonce = jar.get("sales-google-state")?.value || "";
  jar.set("sales-google-state", "", {
    path: "/auth/google",
    maxAge: 0,
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
  });
  const result = new URL(
    "/admin/hosts",
    env.NEXT_PUBLIC_SITE_URL || request.url,
  );
  try {
    const { models } = await requireAdmin();
    const query = new URL(request.url).searchParams;
    if (
      !env.ADMIN_JWT_SECRET ||
      !env.SALES_EMAIL ||
      !env.GOOGLE_CLIENT_ID ||
      !env.GOOGLE_CLIENT_SECRET ||
      !env.GOOGLE_REDIRECT_URI ||
      !env.GOOGLE_CALENDAR_TOKEN_KEY
    )
      throw new Error("Missing configuration");
    const email = verifyOAuthState(
      query.get("state") || "",
      nonce,
      env.ADMIN_JWT_SECRET,
    );
    if (
      email !== env.SALES_EMAIL.toLowerCase() ||
      !query.get("code") ||
      query.has("error")
    )
      throw new Error("Invalid OAuth state");
    const response = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: env.GOOGLE_CLIENT_ID,
        client_secret: env.GOOGLE_CLIENT_SECRET,
        redirect_uri: env.GOOGLE_REDIRECT_URI,
        code: query.get("code")!,
        grant_type: "authorization_code",
        code_verifier: nonce,
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(12000),
    });
    if (!response.ok) throw new Error("Token exchange failed");
    const token = z
      .object({
        access_token: z.string(),
        refresh_token: z.string(),
        scope: z.string(),
      })
      .parse(await response.json());
    const scopes = token.scope.split(" ");
    if (
      ![
        "https://www.googleapis.com/auth/calendar.events",
        "https://www.googleapis.com/auth/calendar.freebusy",
      ].every((s) => scopes.includes(s))
    )
      throw new Error("Missing calendar permissions");
    const identity = await fetch(
      "https://openidconnect.googleapis.com/v1/userinfo",
      {
        headers: { Authorization: `Bearer ${token.access_token}` },
        cache: "no-store",
        signal: AbortSignal.timeout(12000),
      },
    );
    if (!identity.ok) throw new Error("Identity failed");
    const account = z
      .object({ email: z.email(), email_verified: z.literal(true) })
      .parse(await identity.json());
    if (account.email.toLowerCase() !== email)
      throw new Error("Wrong sales account");
    await models.OAuthToken.findOneAndUpdate(
      { provider: "google", email },
      {
        $set: {
          encryptedRefreshToken: encryptRefreshToken(
            token.refresh_token,
            env.GOOGLE_CALENDAR_TOKEN_KEY,
          ),
          scopes,
          needsReconnect: false,
          lastErrorCode: null,
          connectedAt: new Date(),
        },
      },
      { upsert: true, runValidators: true },
    );
    clearSalesBusyCache();
    result.searchParams.set("google", "connected");
  } catch {
    reportFailure("SALES_GOOGLE_CONNECT_FAILED");
    result.searchParams.set("google", "failed");
  }
  return new Response(null, {
    status: 303,
    headers: {
      Location: result.href,
      "Cache-Control": "no-store",
      "Referrer-Policy": "no-referrer",
    },
  });
}
