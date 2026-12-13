import "server-only";
import { cookies } from "next/headers";
import { env } from "@/config/server";
import { mongoConnection } from "@/infrastructure/mongodb/client";
import { mongoModels } from "@/infrastructure/mongodb/models";
import {
  ADMIN_COOKIE,
  authenticate,
  jwtKey,
  verifyAdminToken,
} from "@/application/admin/auth";
import { AdminError } from "@/application/admin/errors";
import { SalesCalendar } from "@/infrastructure/google/sales-calendar";
export async function requireAdmin() {
  const token = (await cookies()).get(ADMIN_COOKIE)?.value;
  if (!token) throw new AdminError(401, "UNAUTHORIZED", "Please sign in.");
  jwtKey(env.ADMIN_JWT_SECRET);
  await verifyAdminToken(token, env.ADMIN_JWT_SECRET!);
  const connection = await mongoConnection();
  const admin = await authenticate(connection, token, env.ADMIN_JWT_SECRET!);
  return {
    admin,
    connection,
    models: mongoModels(connection),
    calendar: salesCalendar(connection),
  };
}
export function salesCalendar(
  connection: Awaited<ReturnType<typeof mongoConnection>>,
) {
  return new SalesCalendar(connection, {
    salesEmail: env.SALES_EMAIL,
    clientId: env.GOOGLE_CLIENT_ID,
    clientSecret: env.GOOGLE_CLIENT_SECRET,
    tokenKey: env.GOOGLE_CALENDAR_TOKEN_KEY,
  });
}
