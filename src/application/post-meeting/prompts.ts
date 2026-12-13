import type { Connection } from "mongoose";
import { mongoModels } from "@/infrastructure/mongodb/models";
import {
  defaultPrompt,
  promptInput,
  defaultEmailTemplate,
  emailTemplateInput,
} from "@/shared/post-meeting";

export async function publishPrompt(
  connection: Connection,
  text: string,
  updatedBy: string,
  onlyIfMissing = false,
) {
  text = promptInput.parse({ text }).text;
  const { Prompt, Setting } = mongoModels(connection);
  if (onlyIfMissing) {
    const active = await Prompt.findOne({ isActive: true });
    if (active) return active;
  }
  try {
    await Setting.updateOne(
      { _id: "post-meeting-prompt-counter" },
      { $setOnInsert: { key: "postMeetingPromptCounter", value: 0 } },
      { upsert: true },
    );
  } catch (e) {
    if ((e as { code?: number }).code !== 11000) throw e;
  }
  const session = await connection.startSession();
  try {
    return await session.withTransaction(async () => {
      const counter = await Setting.findOneAndUpdate(
        { _id: "post-meeting-prompt-counter" },
        { $inc: { value: 1 } },
        { session, returnDocument: "after" },
      ).orFail();
      const active = await Prompt.findOne({ isActive: true }).session(session);
      if (onlyIfMissing && active) return active;
      await Prompt.updateMany(
        { isActive: true },
        { $set: { isActive: false } },
        { session },
      );
      const [prompt] = await Prompt.create(
        [{ text, version: Number(counter.value), isActive: true, updatedBy }],
        { session },
      );
      return prompt;
    });
  } finally {
    await session.endSession();
  }
}
export async function activePrompt(connection: Connection) {
  return publishPrompt(connection, defaultPrompt, "system", true);
}
export async function thankYouTemplate(connection: Connection) {
  const { Setting } = mongoModels(connection);
  const setting = await Setting.findOneAndUpdate(
    { key: "thankYouTemplate" },
    { $setOnInsert: { value: defaultEmailTemplate } },
    { upsert: true, returnDocument: "after" },
  );
  return emailTemplateInput.parse(setting.value);
}
export function renderThankYou(
  template: { subject: string; text: string },
  values: Record<"name" | "company" | "host" | "date", string>,
) {
  const render = (text: string) =>
    text.replace(
      /\{\{\s*(name|company|host|date)\s*\}\}/g,
      (_, key: keyof typeof values) => values[key],
    );
  return {
    subject: render(template.subject).replace(/[\r\n]/g, " "),
    text: render(template.text),
  };
}
