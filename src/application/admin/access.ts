import { randomBytes, createHash } from "node:crypto";
import { hash } from "bcryptjs";
import type { Connection, ClientSession } from "mongoose";
import { mongoModels } from "@/infrastructure/mongodb/models";
import { AdminError } from "./errors";
import {
  inviteAccountInput,
  resetPasswordInput,
  updateAccountInput,
} from "@/shared/admin-access";
import type { z } from "zod";
export interface AccessMailer {
  configured: boolean;
  send(
    to: string,
    subject: string,
    text: string,
    key: string,
  ): Promise<unknown>;
}
const digest = (value: string) =>
  createHash("sha256").update(value).digest("hex");
export const recoveryNotice =
  "If an active account exists for this email, a password-reset link will be sent. Check your inbox and spam folder.";
export class AdminAccess {
  constructor(
    private connection: Connection,
    private siteUrl: string,
    private mailer: AccessMailer,
    private deliveryFailure: () => void = () => {},
  ) {}
  private get m() {
    return mongoModels(this.connection);
  }
  private async limit(key: string, max: number) {
    const window = Math.floor(Date.now() / 900000);
    const attempt = await this.m.LoginAttempt.findOneAndUpdate(
      { _id: digest(`access:${key}:${window}`) },
      {
        $inc: { count: 1 },
        $setOnInsert: { expiresAt: new Date((window + 2) * 900000) },
      },
      { upsert: true, returnDocument: "after" },
    );
    if (attempt.count > max)
      throw new AdminError(
        429,
        "RATE_LIMITED",
        "Too many requests. Try again in 15 minutes.",
      );
  }
  private async serialized<T>(
    work: (session: ClientSession) => Promise<T>,
  ): Promise<T> {
    await this.m.Setting.updateOne(
      { key: "adminAccountLock" },
      { $setOnInsert: { value: { revision: 0 } } },
      { upsert: true },
    ).catch((e) => {
      if (e.code !== 11000) throw e;
    });
    const session = await this.connection.startSession();
    try {
      return (await session.withTransaction(async () => {
        await this.m.Setting.updateOne(
          { key: "adminAccountLock" },
          { $inc: { "value.revision": 1 } },
          { session },
        );
        if (
          !(await this.m.AdminUser.exists({ role: "owner" }).session(session))
        ) {
          const first = await this.m.AdminUser.findOne({ isActive: true })
            .sort({ createdAt: 1, _id: 1 })
            .session(session);
          if (first)
            await this.m.AdminUser.updateOne(
              { _id: first._id },
              { $set: { role: "owner" } },
              { session },
            );
        }
        return work(session);
      }))!;
    } finally {
      await session.endSession();
    }
  }
  private async owner(actorId: string, session: ClientSession) {
    const actor = await this.m.AdminUser.findOne({
      _id: actorId,
      isActive: true,
    }).session(session);
    if (actor?.role !== "owner")
      throw new AdminError(
        403,
        "OWNER_REQUIRED",
        "Only a workspace owner can manage dashboard accounts.",
      );
  }
  private safe(account: Record<string, unknown>) {
    return {
      _id: account._id,
      name: account.name || "",
      email: account.email,
      role: account.role || "admin",
      isActive: account.isActive,
      invitationPending: Boolean(account.invitationPending),
      createdAt: account.createdAt,
    };
  }
  async list(actorId: string) {
    return this.serialized(async (session) => {
      const actor = await this.m.AdminUser.findOne({
        _id: actorId,
        isActive: true,
      }).session(session);
      if (!actor) throw new AdminError(401, "UNAUTHORIZED", "Please sign in.");
      const accounts = await this.m.AdminUser.find()
        .sort({ createdAt: 1, _id: 1 })
        .session(session)
        .lean();
      return {
        accounts: accounts.map((a) => this.safe(a)),
        currentId: actorId,
        canManage: actor.role === "owner",
      };
    });
  }
  private async issue(
    adminId: string,
    version: number,
    purpose: "reset" | "invite",
    session?: ClientSession,
  ) {
    const token = randomBytes(32).toString("hex"),
      expiresAt = new Date(
        Date.now() + (purpose === "reset" ? 30 * 60000 : 48 * 3600000),
      );
    await this.m.AdminActionToken.create(
      [
        {
          _id: digest(token),
          adminId,
          purpose,
          authVersion: version,
          expiresAt,
        },
      ],
      { session },
    );
    return {
      url: new URL(`/admin/reset-password#token=${token}`, this.siteUrl).href,
      expiresAt,
      key: digest(token),
    };
  }
  private async deliver(
    email: string,
    link: { url: string; key: string },
    purpose: "reset" | "invite",
  ) {
    if (!this.mailer.configured) return "not_configured" as const;
    try {
      await this.mailer.send(
        email,
        purpose === "invite"
          ? "You are invited to the Bizgenix sales dashboard"
          : "Reset your Bizgenix dashboard password",
        `${purpose === "invite" ? "You have been invited to the Bizgenix sales dashboard. Set your password to activate your account." : "A password reset was requested for your Bizgenix sales dashboard account."}\n\n${link.url}\n\nThis link can be used once and expires in ${purpose === "invite" ? "48 hours" : "30 minutes"}. If you did not expect this email, ignore it.`,
        `admin-access:${link.key}`,
      );
      return "sent" as const;
    } catch {
      this.deliveryFailure();
      return "failed" as const;
    }
  }
  async invite(actorId: string, input: z.infer<typeof inviteAccountInput>) {
    input = inviteAccountInput.parse(input);
    await this.limit(`invite:${actorId}`, 10);
    const passwordHash = await hash(randomBytes(32).toString("hex"), 12);
    const result = await this.serialized(async (session) => {
      await this.owner(actorId, session);
      if (
        await this.m.AdminUser.exists({ email: input.email }).session(session)
      )
        throw new AdminError(
          409,
          "ACCOUNT_EXISTS",
          "This email already has dashboard access. Use its account actions instead.",
        );
      if ((await this.m.AdminUser.countDocuments().session(session)) >= 100)
        throw new AdminError(
          422,
          "ACCOUNT_LIMIT",
          "This workspace supports up to 100 accounts.",
        );
      const [account] = await this.m.AdminUser.create(
        [{ ...input, passwordHash, isActive: false, invitationPending: true }],
        { session },
      );
      return {
        account: this.safe(account.toObject()),
        link: await this.issue(
          account._id,
          account.tokenVersion,
          "invite",
          session,
        ),
      };
    });
    const delivery = await this.deliver(input.email, result.link, "invite");
    return {
      account: result.account,
      setupUrl: result.link.url,
      expiresAt: result.link.expiresAt,
      delivery,
    };
  }
  async resend(actorId: string, id: string) {
    await this.limit(`invite:${actorId}`, 10);
    const result = await this.serialized(async (session) => {
      await this.owner(actorId, session);
      const account = await this.m.AdminUser.findOne({
        _id: id,
        invitationPending: true,
      }).session(session);
      if (!account)
        throw new AdminError(
          404,
          "INVITATION_NOT_FOUND",
          "No pending invitation exists for this account.",
        );
      await this.m.AdminUser.updateOne(
        { _id: id },
        { $inc: { tokenVersion: 1 } },
        { session },
      );
      return {
        email: account.email,
        link: await this.issue(id, account.tokenVersion + 1, "invite", session),
      };
    });
    return {
      setupUrl: result.link.url,
      expiresAt: result.link.expiresAt,
      delivery: await this.deliver(result.email, result.link, "invite"),
    };
  }
  async update(
    actorId: string,
    id: string,
    input: z.infer<typeof updateAccountInput>,
  ) {
    input = updateAccountInput.parse(input);
    return this.serialized(async (session) => {
      await this.owner(actorId, session);
      if (id === actorId)
        throw new AdminError(
          422,
          "SELF_ACCESS_CHANGE",
          "Ask another owner to change your own access.",
        );
      const target = await this.m.AdminUser.findById(id).session(session);
      if (!target)
        throw new AdminError(404, "ACCOUNT_NOT_FOUND", "Account not found.");
      if (
        target.role === "owner" &&
        target.isActive &&
        (!input.isActive || input.role !== "owner") &&
        (await this.m.AdminUser.countDocuments({
          role: "owner",
          isActive: true,
        }).session(session)) <= 1
      )
        throw new AdminError(
          422,
          "LAST_OWNER",
          "Keep at least one active owner.",
        );
      if (target.invitationPending && input.isActive)
        throw new AdminError(
          422,
          "INVITATION_PENDING",
          "This person must set their password using the invitation first.",
        );
      const account = await this.m.AdminUser.findOneAndUpdate(
        { _id: id },
        {
          $set: {
            ...input,
            ...(!input.isActive ? { invitationPending: false } : {}),
          },
          $inc: { tokenVersion: 1 },
        },
        { session, returnDocument: "after" },
      );
      return { account: this.safe(account!.toObject()) };
    });
  }
  async forgot(email: string, ip: string) {
    await this.limit(`reset-email:${email}`, 3);
    await this.limit(`reset-ip:${ip}`, 20);
    if (!this.mailer.configured)
      throw new AdminError(
        503,
        "EMAIL_NOT_CONFIGURED",
        "Password-reset email is not configured. Contact your workspace owner.",
      );
    const account = await this.m.AdminUser.findOne({ email, isActive: true });
    if (account) {
      const link = await this.issue(account._id, account.tokenVersion, "reset");
      await this.deliver(account.email, link, "reset");
    }
    return { message: recoveryNotice };
  }
  async reset(input: z.infer<typeof resetPasswordInput>, ip: string) {
    input = resetPasswordInput.parse(input);
    await this.limit(`reset-submit:${ip}`, 30);
    const key = digest(input.token),
      invalid = () =>
        new AdminError(
          422,
          "INVALID_RESET_LINK",
          "This link is invalid, expired, or already used. Request a new link.",
        );
    if (
      !(await this.m.AdminActionToken.exists({
        _id: key,
        usedAt: null,
        expiresAt: { $gt: new Date() },
      }))
    )
      throw invalid();
    const passwordHash = await hash(input.password, 12),
      session = await this.connection.startSession();
    try {
      await session.withTransaction(async () => {
        const token = await this.m.AdminActionToken.findOneAndUpdate(
          { _id: key, usedAt: null, expiresAt: { $gt: new Date() } },
          { $set: { usedAt: new Date() } },
          { session, returnDocument: "after" },
        );
        if (!token) throw invalid();
        const account = await this.m.AdminUser.findOneAndUpdate(
          {
            _id: token.adminId,
            tokenVersion: token.authVersion,
            ...(token.purpose === "reset"
              ? { isActive: true }
              : { invitationPending: true, isActive: false }),
          },
          {
            $set: { passwordHash, isActive: true, invitationPending: false },
            $inc: { tokenVersion: 1 },
          },
          { session, returnDocument: "after" },
        );
        if (!account) throw invalid();
      });
    } finally {
      await session.endSession();
    }
    return { message: "Password saved. Sign in with your new password." };
  }
}
