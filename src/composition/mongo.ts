import "server-only";
import { env } from "@/config/server";
import { mongoConnection } from "@/infrastructure/mongodb/client";
import { mongoModels } from "@/infrastructure/mongodb/models";
import {
  MongoLeadRepository,
  MongoOutboxRepository,
  mongoLead,
  mongoBooking,
} from "@/infrastructure/mongodb/repositories";
import { ExternalDelivery } from "@/infrastructure/delivery";
import { HttpCrmGateway } from "@/infrastructure/crm/http/gateway";
import { MockCrmGateway } from "@/infrastructure/crm/mock";
import { withLeadsSheet } from "@/infrastructure/crm/sheet-mirror";
import { CreateOrUpdateLead } from "@/application/CreateOrUpdateLead";
import { ProcessOutbox } from "@/application/ProcessOutbox";
import { LocalLimiter, UpstashLimiter } from "@/infrastructure/limiter";
import { reportFailure } from "@/infrastructure/logger";
import { AdminError } from "@/application/admin/errors";
import { FathomClient } from "@/infrastructure/fathom/client";
import { LlmClient } from "@/infrastructure/llm/client";
import { ResendThankYouSender } from "@/infrastructure/email/thank-you";
import { PostMeetingDelivery } from "@/application/post-meeting/delivery";
const limiter =
  env.UPSTASH_REDIS_REST_URL && env.UPSTASH_REDIS_REST_TOKEN
    ? new UpstashLimiter(
        env.UPSTASH_REDIS_REST_URL,
        env.UPSTASH_REDIS_REST_TOKEN,
      )
    : new LocalLimiter();
export async function mongoServices() {
  const connection = await mongoConnection(),
    models = mongoModels(connection),
    leads = new MongoLeadRepository(connection),
    jobs = new MongoOutboxRepository(connection);
  const crm = withLeadsSheet(
    env.CRM_ADAPTER === "http"
      ? new HttpCrmGateway(env.CRM_BASE_URL!, env.CRM_API_KEY!)
      : new MockCrmGateway(),
    env,
  );
  const legacyDelivery = new ExternalDelivery(
    {
      getLead: async (id) =>
        mongoLead((await models.Lead.findById(id).orFail()).toObject()),
      getBooking: async (uid) => {
        const meeting = await models.Meeting.findOne({
          googleEventId: uid.replace(/^google:/, ""),
        }).orFail();
        const host = await models.Host.findById(meeting.hostId);
        return mongoBooking(meeting.toObject(), host?.email);
      },
      setCrmId: async (id, crmId) => {
        await models.Lead.updateOne(
          { _id: id },
          { $set: { crmLeadId: crmId, crmSyncedAt: new Date() } },
        );
      },
    },
    crm,
  );
  const delivery = new PostMeetingDelivery(
    connection,
    legacyDelivery,
    new FathomClient(env.FATHOM_API_KEY),
    new LlmClient({
      provider: env.LLM_PROVIDER,
      apiKey: env.LLM_API_KEY,
      model: env.LLM_MODEL,
      baseUrl: env.LLM_BASE_URL,
      apiVersion: env.LLM_API_VERSION,
    }),
    new ResendThankYouSender(env.RESEND_API_KEY, env.EMAIL_FROM),
  );
  const secret = env.CRON_SECRET || env.ADMIN_JWT_SECRET;
  if (!secret)
    throw new AdminError(
      503,
      "SESSION_NOT_CONFIGURED",
      "Configure a stable booking session secret.",
    );
  return {
    connection,
    models,
    leads,
    jobs,
    secret,
    limiter,
    createLead: new CreateOrUpdateLead(leads, limiter),
    outbox: new ProcessOutbox(jobs, delivery, (id) =>
      reportFailure("MONGO_OUTBOX_EXHAUSTED", id),
    ),
  };
}
