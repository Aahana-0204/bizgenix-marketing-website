import { pathToFileURL } from "node:url";
import mongoose from "mongoose";
import { ensureMongoIndexes } from "../src/infrastructure/mongodb/models.ts";

/**
 * @param {import("mongoose").Connection} connection
 * @param {Record<string, string | undefined>} input
 */
export async function seedHosts(connection, input = process.env) {
  const models = await ensureMongoIndexes(connection);
  const hosts = [
    {
      name: "Khushi",
      email: input.KHUSHI_EMAIL || "khushi@bizgenix.ai",
      calendarId: input.KHUSHI_CALENDAR_ID,
    },
    {
      name: "Pranesh",
      email: input.PRANESH_EMAIL || "pranesh@bizgenix.ai",
      calendarId: input.PRANESH_CALENDAR_ID,
    },
  ];
  for (const host of hosts) {
    const email = host.email.trim().toLowerCase();
    const now = new Date();
    const document = new models.Host({
      ...host,
      email,
      calendarId: host.calendarId || email,
      createdAt: now,
      updatedAt: now,
    });
    await document.validate();
    // Re-running the seed never overwrites an administrator's host settings.
    await models.Host.updateOne(
      { email },
      { $setOnInsert: document.toObject() },
      { upsert: true, runValidators: true, timestamps: false },
    );
  }
  return models.Host.find({
    email: { $in: hosts.map((host) => host.email.trim().toLowerCase()) },
  });
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  if (!process.env.MONGODB_URI)
    throw new Error("Set MONGODB_URI before seeding hosts.");
  const connection = await mongoose
    .createConnection(process.env.MONGODB_URI, {
      autoIndex: false,
      autoCreate: false,
      serverSelectionTimeoutMS: 10000,
    })
    .asPromise();
  try {
    const topology = await connection.db.admin().command({ hello: 1 });
    if (!topology.setName && topology.msg !== "isdbgrid")
      throw new Error(
        "Use a replica-set MongoDB URI; booking requires transactions.",
      );
    const hosts = await seedHosts(connection);
    console.log(
      `MongoDB ready: ${hosts.length} demo hosts. Existing settings preserved.`,
    );
  } finally {
    await connection.close();
  }
}
