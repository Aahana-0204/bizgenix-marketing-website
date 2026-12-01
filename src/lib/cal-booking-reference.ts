import { createHmac } from "node:crypto";
import { hash, safeEqual } from "./security";

function sign(value: string, secret: string) {
  return createHmac("sha256", secret)
    .update(`cal-booking:${value}`)
    .digest("hex");
}

export function createCalReference(
  leadId: string,
  eventTypeId: number,
  issuedAt: Date,
  secret: string,
) {
  const value = `${leadId}.${eventTypeId}.${issuedAt.getTime()}`;
  return `${value}.${sign(value, secret)}`;
}

export function verifyCalReference(
  reference: string,
  secret: string,
  now = Date.now(),
) {
  const match =
    /^([\w-]{1,100})\.([1-9]\d{0,12})\.(\d{1,15})\.([a-f0-9]{64})$/.exec(
      reference,
    );
  if (!match) return null;
  const [, leadId, event, time, signature] = match;
  const issuedAt = Number(time);
  if (
    issuedAt > now + 30_000 ||
    now - issuedAt > 172_800_000 ||
    !safeEqual(signature, sign(`${leadId}.${event}.${time}`, secret))
  )
    return null;
  return { leadId, eventTypeId: Number(event), referenceHash: hash(reference) };
}
