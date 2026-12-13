import { container } from "@/composition/container";
import { json } from "@/infrastructure/http";
import { env } from "@/config/server";
import { mongoConnection } from "@/infrastructure/mongodb/client";
export async function GET() {
  try {
    if (env.MONGODB_URI) {
      await (await mongoConnection()).db!.command({ ping: 1 });
      return json({ status: "ok", database: "connected", provider: "mongodb" });
    }
    const db = container().db;
    if (db) await db.$queryRaw`SELECT 1`;
    return json({
      status: db ? "ok" : "preview",
      database: db ? "connected" : "not-configured",
    });
  } catch {
    return json({ status: "unavailable" }, 503);
  }
}
