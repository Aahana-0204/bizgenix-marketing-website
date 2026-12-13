import { randomUUID } from "node:crypto";
import mongoose, { type Connection } from "mongoose";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import {
  beforeAll,
  beforeEach,
  afterAll,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import {
  ensureMongoIndexes,
  mongoModels,
} from "@/infrastructure/mongodb/models";
import { AdminHosts } from "@/application/admin/hosts";
import { AdminAvailability } from "@/application/admin/availability";
import { AdminError } from "@/application/admin/errors";
import type { SalesCalendar } from "@/infrastructure/google/sales-calendar";
import { defaultHost, hostInput } from "@/shared/admin";
import { indiaDate } from "@/domain/scheduling";

let replica: MongoMemoryReplSet,
  connection: Connection,
  models: ReturnType<typeof mongoModels>;
const busy = vi.fn<SalesCalendar["busy"]>().mockResolvedValue([]);
const calendar = { busy } as unknown as SalesCalendar;
const input = (isActive = true) =>
  hostInput.parse({
    ...structuredClone(defaultHost),
    name: "QA-Engineer",
    email: "qa-engineer@example.test",
    calendarId: "qa-engineer@example.test",
    isActive,
  });
beforeAll(async () => {
  replica = await MongoMemoryReplSet.create({
    replSet: { count: 1, storageEngine: "wiredTiger" },
  });
  connection = await mongoose
    .createConnection(replica.getUri("QA_hosts_management"), {
      autoIndex: false,
    })
    .asPromise();
  models = await ensureMongoIndexes(connection);
}, 180000);
beforeEach(async () => {
  for (const model of Object.values(models))
    await model.collection.deleteMany({});
  busy.mockReset();
  busy.mockResolvedValue([]);
});
afterAll(async () => {
  await connection?.close();
  await replica?.stop();
});
describe("Host management with Mongo transactions", () => {
  it("verifies a draft calendar without creating a host", async () => {
    const result = await new AdminHosts(connection, calendar).testCalendar(
      input().calendarId,
    );
    expect(result).toMatchObject({ ok: true, calendarId: input().calendarId });
    expect(busy).toHaveBeenCalledWith(
      input().calendarId,
      expect.any(String),
      expect.any(String),
      true,
    );
    expect(await models.Host.countDocuments()).toBe(0);
  });
  it("requires fresh access before saving an active engineer", async () => {
    const host = await new AdminHosts(connection, calendar).save(input());
    expect(host.isActive).toBe(true);
    expect(host.deletedAt).toBeNull();
    expect(busy).toHaveBeenCalledTimes(1);
  });
  it("fails closed for an unshared or disconnected calendar and preserves drafts", async () => {
    const service = new AdminHosts(connection, calendar);
    for (const code of [
      "CALENDAR_NOT_SHARED",
      "CALENDAR_NOT_CONNECTED",
      "GOOGLE_UNAVAILABLE",
    ]) {
      busy.mockRejectedValueOnce(
        new AdminError(503, code, "QA-calendar unavailable"),
      );
      await expect(service.save(input())).rejects.toMatchObject({ code });
      expect(await models.Host.countDocuments()).toBe(0);
    }
    busy.mockClear();
    const draft = await service.save(input(false));
    expect(busy).not.toHaveBeenCalled();
    busy.mockRejectedValueOnce(
      new AdminError(422, "CALENDAR_NOT_SHARED", "QA-not shared"),
    );
    await expect(service.save(input(), draft._id)).rejects.toMatchObject({
      code: "CALENDAR_NOT_SHARED",
    });
    expect((await models.Host.findById(draft._id).orFail()).isActive).toBe(
      false,
    );
    await expect(service.save(input(), draft._id)).resolves.toMatchObject({
      isActive: true,
    });
  });
  it("validates schedule before Google and checks changed calendar before updating", async () => {
    const service = new AdminHosts(connection, calendar),
      host = await service.save(input());
    busy.mockClear();
    const changed = { ...input(), calendarId: "qa-new@example.test" };
    busy.mockRejectedValueOnce(
      new AdminError(422, "CALENDAR_NOT_SHARED", "QA-not shared"),
    );
    await expect(service.save(changed, host._id)).rejects.toMatchObject({
      code: "CALENDAR_NOT_SHARED",
    });
    expect((await models.Host.findById(host._id).orFail()).calendarId).toBe(
      input().calendarId,
    );
    await service.save(changed, host._id);
    expect(busy).toHaveBeenLastCalledWith(
      changed.calendarId,
      expect.any(String),
      expect.any(String),
      true,
    );
    busy.mockClear();
    await expect(
      service.save(
        {
          ...changed,
          availability: {
            ...changed.availability,
            breaks: [{ start: "09:00", end: "10:00" }],
          },
        },
        host._id,
      ),
    ).rejects.toThrow("within working hours");
    expect(busy).not.toHaveBeenCalled();
  });
  it("edits existing schedules without requiring another Google request", async () => {
    const service = new AdminHosts(connection, calendar),
      host = await service.save(input());
    busy.mockClear();
    await service.save(
      {
        ...input(),
        name: "QA-Renamed",
        availability: { ...input().availability, slotDuration: 60 },
      },
      host._id,
    );
    expect(busy).not.toHaveBeenCalled();
    expect(
      (await models.Host.findById(host._id).orFail()).availability.slotDuration,
    ).toBe(60);
  });
  it("soft deletes idempotently, preserves meetings, removes slots and restores inactive", async () => {
    const service = new AdminHosts(connection, calendar),
      host = await service.save(input());
    const meeting = await models.Meeting.create({
      leadId: randomUUID(),
      hostId: host._id,
      requestKey: randomUUID(),
      startUtc: new Date(Date.now() + 86400000),
      endUtc: new Date(Date.now() + 88200000),
      status: "confirmed",
      googleEventId: "QA-event",
      meetLink: "https://meet.google.com/qa-test-room",
    });
    const deleted = await service.remove(host._id),
      repeated = await service.remove(host._id);
    expect(deleted.deletedAt).toBeInstanceOf(Date);
    expect(deleted.isActive).toBe(false);
    expect(repeated.deletedAt).toEqual(deleted.deletedAt);
    expect(await models.Host.countDocuments({ deletedAt: null })).toBe(0);
    expect(
      (await models.Meeting.findById(meeting._id).orFail()).toObject(),
    ).toMatchObject({
      status: "confirmed",
      googleEventId: "QA-event",
      hostId: host._id,
    });
    const date = indiaDate(new Date(Date.now() + 86400000));
    expect(
      (await new AdminAvailability(connection, calendar).list(date, date))
        .slots,
    ).toEqual([]);
    await expect(service.save(input(), host._id)).rejects.toMatchObject({
      code: "HOST_NOT_FOUND",
    });
    const restored = await service.remove(host._id, true);
    expect(restored.deletedAt).toBeNull();
    expect(restored.isActive).toBe(false);
    busy.mockClear();
    await service.save(input(), host._id);
    expect(busy).toHaveBeenCalledTimes(1);
    await service.remove(host._id, true);
    expect((await models.Host.findById(host._id).orFail()).isActive).toBe(true);
  });
  it("rejects deletion or editing while a calendar operation holds the host", async () => {
    const service = new AdminHosts(connection, calendar),
      host = await service.save(input());
    await models.MeetingOperation.create({
      _id: randomUUID(),
      action: "create",
      targetHostId: host._id,
      startUtc: new Date(),
      endUtc: new Date(Date.now() + 1800000),
      notes: "QA-pending",
    });
    await expect(service.remove(host._id)).rejects.toMatchObject({
      code: "OPERATION_PENDING",
    });
    await expect(
      service.save({ ...input(), name: "QA-change" }, host._id),
    ).rejects.toMatchObject({ code: "OPERATION_PENDING" });
    const unchanged = await models.Host.findById(host._id).orFail();
    expect(unchanged.isActive).toBe(true);
    expect(unchanged.deletedAt).toBeNull();
    expect(unchanged.name).toBe("QA-Engineer");
  });
  it("keeps a deleted host's identity reserved for safe restoration", async () => {
    const service = new AdminHosts(connection, calendar),
      host = await service.save(input(false));
    await service.remove(host._id);
    await expect(service.save(input(false))).rejects.toMatchObject({
      code: 11000,
    });
    expect(await models.Host.countDocuments()).toBe(1);
  });
});
