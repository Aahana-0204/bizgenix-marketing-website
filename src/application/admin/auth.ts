import { compare } from "bcryptjs";
import { SignJWT, jwtVerify } from "jose";
import { createHash } from "node:crypto";
import type { Connection } from "mongoose";
import { mongoModels } from "@/infrastructure/mongodb/models";
import { AdminError } from "./errors";

export const ADMIN_COOKIE = "bizgenix-admin";
const issuer = "bizgenix-admin";
const audience = "bizgenix-admin-panel";
export function jwtKey(secret?: string) {
  if (!secret || secret.length < 32)
    throw new AdminError(
      503,
      "AUTH_NOT_CONFIGURED",
      "Admin authentication needs configuration.",
    );
  return new TextEncoder().encode(secret);
}
export async function signAdmin(id: string, version: number, secret: string) {
  return new SignJWT({ version })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(id)
    .setIssuer(issuer)
    .setAudience(audience)
    .setIssuedAt()
    .setExpirationTime("8h")
    .sign(jwtKey(secret));
}
export async function verifyAdminToken(token: string, secret: string) {
  try {
    return (
      await jwtVerify(token, jwtKey(secret), {
        algorithms: ["HS256"],
        issuer,
        audience,
      })
    ).payload;
  } catch {
    throw new AdminError(401, "UNAUTHORIZED", "Please sign in to continue.");
  }
}
export async function authenticate(
  connection: Connection,
  token: string,
  secret: string,
) {
  const payload = await verifyAdminToken(token, secret);
  const admin = await mongoModels(connection).AdminUser.findOne({
    _id: payload.sub,
    isActive: true,
  });
  if (!admin || payload.version !== admin.tokenVersion)
    throw new AdminError(
      401,
      "UNAUTHORIZED",
      "Your session has expired. Please sign in.",
    );
  return admin;
}
export async function login(
  connection: Connection,
  email: string,
  password: string,
  secret: string,
) {
  jwtKey(secret);
  const { AdminUser, LoginAttempt } = mongoModels(connection);
  // Account-based limit works across processes and cannot be bypassed by spoofing IP headers.
  const window = Math.floor(Date.now() / 900000);
  const key = createHash("sha256").update(`${email}:${window}`).digest("hex");
  const attempt = await LoginAttempt.findOneAndUpdate(
    { _id: key },
    {
      $inc: { count: 1 },
      $setOnInsert: { expiresAt: new Date((window + 2) * 900000) },
    },
    { upsert: true, returnDocument: "after" },
  );
  if (attempt.count > 10)
    throw new AdminError(
      429,
      "RATE_LIMITED",
      "Too many sign-in attempts. Try again in 15 minutes.",
    );
  const admin = await AdminUser.findOne({ email, isActive: true }).select(
    "+passwordHash",
  );
  // Perform a bcrypt comparison even for an unknown account.
  const valid = await compare(
    password,
    admin?.passwordHash ||
      "$2b$12$LQv3c1yqBWVHxkd0LHAkCOYz6Ttxjf5T4TtM5.j0uPe5M5P.h3w7K",
  );
  if (!admin || !valid)
    throw new AdminError(
      401,
      "INVALID_CREDENTIALS",
      "Email or password is incorrect.",
    );
  // Successful authentication clears failed attempts for this account/window.
  await LoginAttempt.deleteOne({ _id: key });
  return signAdmin(admin._id, admin.tokenVersion, secret);
}
