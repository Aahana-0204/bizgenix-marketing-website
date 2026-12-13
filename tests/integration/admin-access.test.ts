import { randomUUID, createHash } from "node:crypto";
import { hash } from "bcryptjs";
import mongoose, { type Connection } from "mongoose";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import {
  beforeAll,
  beforeEach,
  afterAll,
  describe,
  it,
  expect,
  vi,
} from "vitest";
import {
  ensureMongoIndexes,
  mongoModels,
} from "@/infrastructure/mongodb/models";
import {
  AdminAccess,
  type AccessMailer,
  recoveryNotice,
} from "@/application/admin/access";
import { login, authenticate } from "@/application/admin/auth";
let replica: MongoMemoryReplSet,
  connection: Connection,
  m: ReturnType<typeof mongoModels>;
const secret = "QA-admin-access-secret-at-least-32-characters",
  password = "QA-original-password",
  nextPassword = "QA-new-secure-password";
beforeAll(async () => {
  replica = await MongoMemoryReplSet.create({
    replSet: { count: 1, storageEngine: "wiredTiger" },
  });
  connection = await mongoose
    .createConnection(replica.getUri("QA_admin_access"))
    .asPromise();
  m = await ensureMongoIndexes(connection);
}, 180000);
beforeEach(async () => {
  for (const model of Object.values(m)) await model.collection.deleteMany({});
});
afterAll(async () => {
  await connection?.close();
  await replica?.stop();
});
async function fixture(configured = true) {
  const owner = await m.AdminUser.create({
    email: "qa-owner@example.test",
    passwordHash: await hash(password, 4),
  });
  const sent: { to: string; subject: string; text: string; key: string }[] = [];
  const failure = vi.fn();
  const mailer: AccessMailer = {
    configured,
    send: async (to, subject, text, key) => {
      sent.push({ to, subject, text, key });
      return { id: randomUUID() };
    },
  };
  const service = new AdminAccess(
    connection,
    "http://localhost:3110",
    mailer,
    failure,
  );
  return { owner, service, sent, mailer, failure };
}
const raw = (url: string) =>
  new URLSearchParams(new URL(url).hash.slice(1)).get("token")!;
const emailToken = (text: string) =>
  raw(
    text.match(
      /http:\/\/localhost:3110\/admin\/reset-password#token=[a-f0-9]+/,
    )![0],
  );
describe("dashboard account access and recovery", () => {
  it("makes the existing first account owner and never lists hashes or tokens", async () => {
    const f = await fixture();
    const result = await f.service.list(f.owner._id);
    expect(result.canManage).toBe(true);
    expect(result.accounts[0].role).toBe("owner");
    expect(JSON.stringify(result)).not.toContain("passwordHash");
    expect(JSON.stringify(result)).not.toContain("tokenVersion");
  });
  it("invites inactive, stores only the token digest, and activates once", async () => {
    const f = await fixture();
    const invite = await f.service.invite(f.owner._id, {
      name: "QA-Agent",
      email: "qa-agent@example.test",
      role: "admin",
    });
    expect(invite.delivery).toBe("sent");
    expect(f.sent[0].subject).toBe(
      "You are invited to the Bizgenix sales dashboard",
    );
    const token = raw(invite.setupUrl);
    const saved = await m.AdminActionToken.findOne();
    expect(saved!._id).toBe(createHash("sha256").update(token).digest("hex"));
    expect(JSON.stringify(saved)).not.toContain(token);
    await expect(
      login(connection, "qa-agent@example.test", nextPassword, secret),
    ).rejects.toMatchObject({ code: "INVALID_CREDENTIALS" });
    await f.service.reset({ token, password: nextPassword }, "activation");
    await expect(
      login(connection, "qa-agent@example.test", nextPassword, secret),
    ).resolves.toEqual(expect.any(String));
    await expect(
      f.service.reset({ token, password: nextPassword }, "reuse"),
    ).rejects.toMatchObject({ code: "INVALID_RESET_LINK" });
    expect(
      (await m.AdminUser.findOne({ email: "qa-agent@example.test" }))?.isActive,
    ).toBe(true);
  });
  it("keeps invitation setup available when email is unconfigured", async () => {
    const f = await fixture(false);
    const result = await f.service.invite(f.owner._id, {
      name: "QA-Off",
      email: "qa-off@example.test",
      role: "admin",
    });
    expect(result.delivery).toBe("not_configured");
    expect(raw(result.setupUrl)).toHaveLength(64);
    await expect(f.service.forgot(f.owner.email, "ip")).rejects.toMatchObject({
      code: "EMAIL_NOT_CONFIGURED",
    });
  });
  it("prevents ordinary admins from creating accounts or changing ownership", async () => {
    const f = await fixture();
    await f.service.list(f.owner._id);
    const admin = await m.AdminUser.create({
      email: "qa-admin@example.test",
      role: "admin",
      passwordHash: await hash(password, 4),
    });
    expect((await f.service.list(admin._id)).canManage).toBe(false);
    await expect(
      f.service.invite(admin._id, {
        name: "QA-Escalation",
        email: "qa-escalate@example.test",
        role: "owner",
      }),
    ).rejects.toMatchObject({ code: "OWNER_REQUIRED" });
    await expect(
      f.service.update(admin._id, f.owner._id, {
        isActive: false,
        role: "admin",
      }),
    ).rejects.toMatchObject({ code: "OWNER_REQUIRED" });
  });
  it("prevents self lockout and duplicate accounts", async () => {
    const f = await fixture();
    await expect(
      f.service.update(f.owner._id, f.owner._id, {
        isActive: false,
        role: "admin",
      }),
    ).rejects.toMatchObject({ code: "SELF_ACCESS_CHANGE" });
    await expect(
      f.service.invite(f.owner._id, {
        name: "QA-Duplicate",
        email: f.owner.email,
        role: "admin",
      }),
    ).rejects.toMatchObject({ code: "ACCOUNT_EXISTS" });
    expect(await m.AdminUser.countDocuments()).toBe(1);
  });
  it("invalidates previous invite links when resending", async () => {
    const f = await fixture();
    const first = await f.service.invite(f.owner._id, {
      name: "QA-Resend",
      email: "qa-resend@example.test",
      role: "admin",
    });
    const second = await f.service.resend(
      f.owner._id,
      String(first.account._id),
    );
    await expect(
      f.service.reset(
        { token: raw(first.setupUrl), password: nextPassword },
        "old",
      ),
    ).rejects.toMatchObject({ code: "INVALID_RESET_LINK" });
    await expect(
      f.service.reset(
        { token: raw(second.setupUrl), password: nextPassword },
        "new",
      ),
    ).resolves.toHaveProperty("message");
  });
  it("returns the same recovery response for existing and unknown addresses", async () => {
    const f = await fixture();
    const known = await f.service.forgot(f.owner.email, "one"),
      unknown = await f.service.forgot("qa-unknown@example.test", "two");
    expect(known).toEqual(unknown);
    expect(known).toEqual({ message: recoveryNotice });
    expect(f.sent).toHaveLength(1);
    expect(f.sent[0].subject).toBe("Reset your Bizgenix dashboard password");
    expect(JSON.stringify(known)).not.toContain("token");
  });
  it("resets passwords, rejects old passwords, and revokes all existing sessions", async () => {
    const f = await fixture();
    const old = await login(connection, f.owner.email, password, secret);
    await f.service.forgot(f.owner.email, "reset");
    await f.service.reset(
      { token: emailToken(f.sent[0].text), password: nextPassword },
      "submit",
    );
    await expect(authenticate(connection, old, secret)).rejects.toMatchObject({
      code: "UNAUTHORIZED",
    });
    await expect(
      login(connection, f.owner.email, password, secret),
    ).rejects.toMatchObject({ code: "INVALID_CREDENTIALS" });
    await expect(
      login(connection, f.owner.email, nextPassword, secret),
    ).resolves.toEqual(expect.any(String));
  });
  it("rejects expired, malformed, and concurrently replayed tokens", async () => {
    const f = await fixture();
    const first = await f.service.invite(f.owner._id, {
      name: "QA-Expired",
      email: "qa-expired@example.test",
      role: "admin",
    });
    await m.AdminActionToken.updateMany(
      {},
      { $set: { expiresAt: new Date(Date.now() - 1000) } },
    );
    await expect(
      f.service.reset(
        { token: raw(first.setupUrl), password: nextPassword },
        "expired",
      ),
    ).rejects.toMatchObject({ code: "INVALID_RESET_LINK" });
    await expect(
      f.service.reset({ token: "bad", password: nextPassword }, "bad"),
    ).rejects.toBeTruthy();
    const second = await f.service.invite(f.owner._id, {
      name: "QA-Race",
      email: "qa-race@example.test",
      role: "admin",
    });
    const results = await Promise.allSettled([
      f.service.reset(
        { token: raw(second.setupUrl), password: nextPassword },
        "a",
      ),
      f.service.reset(
        { token: raw(second.setupUrl), password: "QA-another-password" },
        "b",
      ),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(results.filter((r) => r.status === "rejected")).toHaveLength(1);
  });
  it("deactivation revokes sessions and outstanding reset links", async () => {
    const f = await fixture();
    await f.service.list(f.owner._id);
    const admin = await m.AdminUser.create({
      email: "qa-revoke@example.test",
      role: "admin",
      passwordHash: await hash(password, 4),
    });
    const old = await login(connection, admin.email, password, secret);
    await f.service.forgot(admin.email, "issue");
    const token = emailToken(f.sent[0].text);
    await f.service.update(f.owner._id, admin._id, {
      isActive: false,
      role: "admin",
    });
    await expect(authenticate(connection, old, secret)).rejects.toMatchObject({
      code: "UNAUTHORIZED",
    });
    await expect(
      f.service.reset({ token, password: nextPassword }, "blocked"),
    ).rejects.toMatchObject({ code: "INVALID_RESET_LINK" });
  });
  it("serializes concurrent owners so at least one active owner remains", async () => {
    const f = await fixture();
    await f.service.list(f.owner._id);
    const second = await m.AdminUser.create({
      email: "qa-owner-two@example.test",
      role: "owner",
      passwordHash: await hash(password, 4),
    });
    const results = await Promise.allSettled([
      f.service.update(f.owner._id, second._id, {
        isActive: false,
        role: "admin",
      }),
      f.service.update(second._id, f.owner._id, {
        isActive: false,
        role: "admin",
      }),
    ]);
    expect(
      results.filter((result) => result.status === "fulfilled"),
    ).toHaveLength(1);
    expect(
      await m.AdminUser.countDocuments({ role: "owner", isActive: true }),
    ).toBe(1);
  });
  it("rejects passwords that would exceed bcrypt's byte limit", async () => {
    const f = await fixture();
    const invite = await f.service.invite(f.owner._id, {
      name: "QA-Bytes",
      email: "qa-bytes@example.test",
      role: "admin",
    });
    await expect(
      f.service.reset(
        { token: raw(invite.setupUrl), password: "\u00e9".repeat(40) },
        "bytes",
      ),
    ).rejects.toBeTruthy();
    expect(
      (await m.AdminUser.findOne({ email: "qa-bytes@example.test" }))?.isActive,
    ).toBe(false);
  });
  it("rate limits recovery requests without exposing account existence", async () => {
    const f = await fixture();
    for (let i = 0; i < 3; i++)
      await f.service.forgot("qa-missing@example.test", "same");
    await expect(
      f.service.forgot("qa-missing@example.test", "same"),
    ).rejects.toMatchObject({ code: "RATE_LIMITED" });
    expect(f.sent).toHaveLength(0);
  });
  it("reports email failures safely while preserving private owner setup", async () => {
    const f = await fixture();
    f.mailer.send = async () => {
      throw new Error("private provider response");
    };
    const invite = await f.service.invite(f.owner._id, {
      name: "QA-Mail",
      email: "qa-mail@example.test",
      role: "admin",
    });
    expect(invite.delivery).toBe("failed");
    expect(invite.setupUrl).toContain("#token=");
    expect(JSON.stringify(invite)).not.toContain("private provider");
    expect(f.failure).toHaveBeenCalledOnce();
    await expect(f.service.forgot(f.owner.email, "failed")).resolves.toEqual({
      message: recoveryNotice,
    });
  });
});
