import { randomUUID } from "node:crypto";
import mongoose, { type Connection } from "mongoose";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  ensureMongoIndexes,
  mongoModels,
} from "@/infrastructure/mongodb/models";
import { seedHosts } from "../../scripts/seed-mongodb.mjs";

let replica: MongoMemoryReplSet;
let connection: Connection;
let models: ReturnType<typeof mongoModels>;

beforeAll(async () => {
  // Always isolated: never read MONGODB_URI or touch the application's database.
  replica = await MongoMemoryReplSet.create({
    replSet: { count: 1, storageEngine: "wiredTiger" },
  });
  connection = await mongoose
    .createConnection(replica.getUri("booking_models_test"), {
      autoIndex: false,
      autoCreate: false,
    })
    .asPromise();
  models = await ensureMongoIndexes(connection);
}, 180000);

afterAll(async () => {
  await connection?.close();
  await replica?.stop();
});

function meeting(hostId: string, startUtc = new Date("2030-01-07T05:00:00Z")) {
  return {
    leadId: randomUUID(),
    hostId,
    requestKey: randomUUID(),
    startUtc,
    endUtc: new Date(startUtc.getTime() + 1800000),
  };
}

describe("MongoDB models on a replica set", () => {
  it("seeds both hosts with defaults and preserves existing settings on rerun", async () => {
    await seedHosts(connection, {});
    const first = await models.Host.findOne({ name: "Khushi" }).orFail();
    expect(first.toObject().availability).toEqual({
      timezone: "Asia/Kolkata",
      workingDays: [1, 2, 3, 4, 5],
      workingHours: { start: "10:30", end: "18:00" },
      breaks: [{ start: "13:00", end: "15:00" }],
      slotDuration: 30,
      bufferMinutes: 10,
      minNoticeHours: 2,
      maxDaysAhead: 30,
    });
    first.availability.slotDuration = 60;
    first.isActive = false;
    await first.save();
    await seedHosts(connection, {});
    const again = await models.Host.findById(first._id).orFail();
    expect(again.availability.slotDuration).toBe(60);
    expect(again.isActive).toBe(false);
    expect(again.createdAt).toEqual(first.createdAt);
    expect(await models.Host.countDocuments()).toBe(2);
  });

  it("rejects same-host active duplicates but permits the same time with two hosts", async () => {
    const hostId = randomUUID();
    const pending = await models.Meeting.create(meeting(hostId));
    await expect(models.Meeting.create(meeting(hostId))).rejects.toMatchObject({
      code: 11000,
    });
    await pending.updateOne({ status: "confirmed" });
    await expect(models.Meeting.create(meeting(hostId))).rejects.toMatchObject({
      code: 11000,
    });
    await expect(
      models.Meeting.create(meeting(randomUUID())),
    ).resolves.toBeDefined();
    await pending.updateOne({ status: "failed" });
    await expect(models.Meeting.create(meeting(hostId))).resolves.toBeDefined();
  });

  it("enforces the active-slot unique index for concurrent inserts", async () => {
    const hostId = randomUUID();
    const results = await Promise.allSettled([
      models.Meeting.create(meeting(hostId)),
      models.Meeting.create(meeting(hostId)),
    ]);
    expect(
      results.filter((result) => result.status === "fulfilled"),
    ).toHaveLength(1);
    expect(
      results.filter((result) => result.status === "rejected"),
    ).toHaveLength(1);
  });

  it("supports transaction rollback across meeting and lead records", async () => {
    const data = meeting(randomUUID());
    const session = await connection.startSession();
    try {
      await expect(
        session.withTransaction(async () => {
          await models.Meeting.create([data], { session });
          await models.Lead.create(
            [
              {
                _id: data.leadId,
                dedupeKey: randomUUID(),
                kind: "DEMO_BOOKING",
                fullName: "Test Guest",
                companyName: "Test Company",
                email: "guest@example.test",
                phoneE164: "+919876543210",
                consentAt: new Date(),
                consentSource: "test",
              },
            ],
            { session },
          );
          throw new Error("rollback-check");
        }),
      ).rejects.toThrow("rollback-check");
      expect(
        await models.Meeting.exists({ requestKey: data.requestKey }),
      ).toBeNull();
      expect(await models.Lead.exists({ _id: data.leadId })).toBeNull();
    } finally {
      await session.endSession();
    }
  });

  it("stores offset timestamps as UTC and rejects invalid meeting intervals", async () => {
    const document = await models.Meeting.create({
      ...meeting(randomUUID()),
      startUtc: "2030-01-07T10:30:00+05:30",
      endUtc: "2030-01-07T11:00:00+05:30",
    });
    const stored = await models.Meeting.findById(document._id).orFail();
    expect(stored.startUtc.toISOString()).toBe("2030-01-07T05:00:00.000Z");
    expect(stored.endUtc.toISOString()).toBe("2030-01-07T05:30:00.000Z");
    expect(stored.fathomMeetingId).toBeNull();
    await expect(
      models.Meeting.create({
        ...meeting(randomUUID()),
        endUtc: new Date("2000-01-01T00:00:00Z"),
      }),
    ).rejects.toThrow("Meeting end must follow");
  });

  it("rejects invalid availability settings", async () => {
    const base = {
      name: "Test",
      email: "host@example.test",
      calendarId: "host@example.test",
    };
    await expect(
      new models.Host({
        ...base,
        availability: { slotDuration: 45 },
      }).validate(),
    ).rejects.toThrow();
    await expect(
      new models.Host({
        ...base,
        availability: { workingDays: [1, 1] },
      }).validate(),
    ).rejects.toThrow();
    await expect(
      new models.Host({
        ...base,
        availability: { breaks: [{ start: "09:00", end: "10:00" }] },
      }).validate(),
    ).rejects.toThrow("within working hours");
  });

  it("excludes encrypted refresh tokens from ordinary queries", async () => {
    const token = await models.OAuthToken.create({
      email: "sales@example.test",
      encryptedRefreshToken: "encrypted-test-value",
      scopes: ["calendar.events", "calendar.freebusy"],
    });
    expect(
      (await models.OAuthToken.findById(token._id).orFail())
        .encryptedRefreshToken,
    ).toBeUndefined();
    expect(
      (
        await models.OAuthToken.findById(token._id)
          .select("+encryptedRefreshToken")
          .orFail()
      ).encryptedRefreshToken,
    ).toBe("encrypted-test-value");
  });
});
