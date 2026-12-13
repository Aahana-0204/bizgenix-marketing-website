import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import mongoose from "mongoose";
import { ensureMongoIndexes } from "../src/infrastructure/mongodb/models.ts";

// Only this run's explicitly allocated IDs are written or removed. No delivery
// worker or Google API is invoked by this database smoke check.
const run = `smoke-${randomUUID()}`;
const ids = {
  hosts: [randomUUID(), randomUUID()],
  lead: randomUUID(),
  meetings: [randomUUID(), randomUUID(), randomUUID()],
  setting: randomUUID(),
  token: randomUUID(),
  job: randomUUID(),
};
let connection;
let models;
let failed = false;
const check = (message) => console.log(`PASS: ${message}`);

try {
  if (!process.env.MONGODB_URI) throw new Error("MONGODB_URI_MISSING");
  connection = await mongoose
    .createConnection(process.env.MONGODB_URI, {
      autoIndex: false,
      autoCreate: false,
      bufferCommands: false,
      serverSelectionTimeoutMS: 15000,
    })
    .asPromise();
  await connection.db.command({ ping: 1 });
  check("Configured MongoDB connection and ping");
  const topology = await connection.db.admin().command({ hello: 1 });
  assert.ok(
    topology.setName || topology.msg === "isdbgrid",
    "REPLICA_SET_REQUIRED",
  );
  check("Replica-set / transaction-capable topology");
  models = await ensureMongoIndexes(connection);
  const index = (await models.Meeting.collection.indexes()).find(
    (entry) => entry.name === "unique_active_host_start",
  );
  assert.equal(index?.unique, true);
  assert.deepEqual(index.partialFilterExpression, {
    status: { $in: ["pending", "confirmed"] },
  });
  check("Required partial unique index is installed");

  await models.Host.create(
    ids.hosts.map((_id, index) => ({
      _id,
      name: `DUMMY CHECK ${run} Host ${index + 1}`,
      email: `${run}-host${index + 1}@example.test`,
      calendarId: `${run}-host${index + 1}@example.test`,
      isActive: false,
    })),
  );
  const host = await models.Host.findById(ids.hosts[0]).orFail();
  assert.equal(host.availability.timezone, "Asia/Kolkata");
  assert.equal(host.availability.slotDuration, 30);
  assert.equal(host.availability.breaks[0].start, "13:00");
  check("Dummy hosts persist with expected availability defaults (inactive)");

  await models.Setting.create({
    _id: ids.setting,
    key: run,
    value: { dummy: true },
  });
  // Deliberately unusable, clearly labeled token for a synthetic account.
  await models.OAuthToken.create({
    _id: ids.token,
    email: `${run}@example.test`,
    encryptedRefreshToken: `DUMMY-NOT-A-TOKEN-${run}`,
    scopes: [],
    needsReconnect: true,
  });
  assert.equal(
    (await models.OAuthToken.findById(ids.token).orFail())
      .encryptedRefreshToken,
    undefined,
  );
  check("Setting persistence and token exclusion from ordinary queries");

  const startUtc = new Date("2030-01-07T10:30:00+05:30");
  const endUtc = new Date(startUtc.getTime() + 30 * 60000);
  const meeting = (index) => ({
    _id: ids.meetings[index],
    leadId: ids.lead,
    hostId: ids.hosts[index === 1 ? 1 : 0],
    requestKey: `${run}-${index}`,
    startUtc,
    endUtc,
  });
  const session = await connection.startSession();
  try {
    await assert.rejects(
      session.withTransaction(async () => {
        await models.Setting.create([{ key: `${run}-rollback`, value: true }], {
          session,
        });
        throw new Error("INTENTIONAL_ROLLBACK");
      }),
      /INTENTIONAL_ROLLBACK/,
    );
    assert.equal(
      await models.Setting.countDocuments({ key: `${run}-rollback` }),
      0,
    );
    check("Transaction rollback leaves no record");

    await session.withTransaction(async () => {
      await models.Lead.create(
        [
          {
            _id: ids.lead,
            dedupeKey: run,
            kind: "DEMO_BOOKING",
            fullName: `DUMMY CHECK ${run}`,
            companyName: "DUMMY DATABASE CHECK",
            email: `${run}@example.test`,
            phoneE164: "+919999999999",
            consentAt: new Date(),
            consentSource: "manual_database_smoke_check",
            marketingConsent: false,
          },
        ],
        { session },
      );
      await models.Host.updateOne(
        { _id: ids.hosts[0] },
        { $inc: { bookingRevision: 1 } },
        { session },
      );
      await models.Meeting.create([meeting(0)], { session });
    });
    check("Lead and pending meeting commit together in a Mongo transaction");

    await assert.rejects(
      models.Meeting.create(meeting(2)),
      (error) => error.code === 11000,
    );
    check("Same-host duplicate active slot is rejected");
    await models.Meeting.create(meeting(1));
    check("Two hosts can hold the same time independently");

    await session.withTransaction(async () => {
      await models.Meeting.updateOne(
        { _id: ids.meetings[0] },
        {
          $set: {
            status: "confirmed",
            googleEventId: `${run}-dummy-event`,
            meetLink: null,
          },
        },
        { session, runValidators: true },
      );
      await models.Lead.updateOne(
        { _id: ids.lead },
        {
          $set: {
            status: "BOOKED",
            assignedHostId: ids.hosts[0],
            assignedOwner: host.email,
          },
        },
        { session, runValidators: true },
      );
      // 'done' prevents any future worker from sending this synthetic job.
      await models.OutboxJob.create(
        [
          {
            _id: ids.job,
            type: "CRM_UPDATE_BOOKING",
            payload: { leadId: ids.lead, meetingId: ids.meetings[0] },
            idempotencyKey: run,
            status: "done",
          },
        ],
        { session },
      );
    });
    const lead = await models.Lead.findById(ids.lead).orFail();
    const confirmed = await models.Meeting.findById(ids.meetings[0]).orFail();
    assert.equal(lead.status, "BOOKED");
    assert.equal(lead.assignedHostId, ids.hosts[0]);
    assert.equal(confirmed.status, "confirmed");
    assert.equal(confirmed.startUtc.toISOString(), "2030-01-07T05:00:00.000Z");
    assert.equal(
      await models.OutboxJob.countDocuments({ _id: ids.job, status: "done" }),
      1,
    );
    check(
      "Simulated confirmation persists UTC time, assigned host, Booked lead and inert outbox job",
    );

    await models.Meeting.updateOne(
      { _id: ids.meetings[0] },
      { $set: { status: "failed" } },
    );
    await models.Meeting.create(meeting(2));
    check("Failed meeting releases its unique slot");
  } finally {
    await session.endSession();
  }
} catch (error) {
  failed = true;
  // Never print a URI, credentials, full driver errors or server payloads.
  const safeCodes = ["MONGODB_URI_MISSING", "REPLICA_SET_REQUIRED"];
  console.error(
    JSON.stringify({
      result: "FAILED",
      name: error.name,
      code: error.code,
      reason: safeCodes.includes(error.message)
        ? error.message
        : "Database check failed; inspect configuration, access and topology.",
    }),
  );
} finally {
  if (models) {
    try {
      await models.OutboxJob.deleteMany({ _id: ids.job });
      await models.Meeting.deleteMany({ _id: { $in: ids.meetings } });
      await models.Lead.deleteMany({ _id: ids.lead });
      await models.OAuthToken.deleteMany({ _id: ids.token });
      await models.Setting.deleteMany({
        $or: [{ _id: ids.setting }, { key: `${run}-rollback` }],
      });
      await models.Host.deleteMany({ _id: { $in: ids.hosts } });
      const remaining = await Promise.all([
        models.OutboxJob.countDocuments({ _id: ids.job }),
        models.Meeting.countDocuments({ _id: { $in: ids.meetings } }),
        models.Lead.countDocuments({ _id: ids.lead }),
        models.OAuthToken.countDocuments({ _id: ids.token }),
        models.Setting.countDocuments({
          $or: [{ _id: ids.setting }, { key: `${run}-rollback` }],
        }),
        models.Host.countDocuments({ _id: { $in: ids.hosts } }),
      ]);
      assert.equal(
        remaining.reduce((sum, value) => sum + value, 0),
        0,
      );
      check("All dummy records removed; cleanup verified");
    } catch {
      failed = true;
      console.error(
        `CLEANUP_FAILED: inspect records with test run marker ${run}`,
      );
    }
  }
  await connection?.close();
}
process.exitCode = failed ? 1 : 0;
