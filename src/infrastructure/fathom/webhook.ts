import { createHmac, timingSafeEqual } from "node:crypto";
export function verifyFathomWebhook(
  raw: string,
  headers: Headers,
  secret: string,
  now = Date.now(),
) {
  const id = headers.get("webhook-id") || "",
    stamp = headers.get("webhook-timestamp") || "",
    signatures = headers.get("webhook-signature") || "";
  if (
    !id ||
    id.length > 256 ||
    !/^\d{1,13}$/.test(stamp) ||
    signatures.length > 8192 ||
    !secret.startsWith("whsec_")
  )
    return false;
  const timestamp = Number(stamp);
  if (
    !Number.isSafeInteger(timestamp) ||
    Math.abs(now - timestamp * 1000) > 300000
  )
    return false;
  const encoded = secret.slice(6);
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(encoded)) return false;
  const key = Buffer.from(encoded, "base64");
  if (key.length < 16) return false;
  const expected = createHmac("sha256", key)
    .update(`${id}.${stamp}.${raw}`)
    .digest();
  return signatures.split(/\s+/).some((signature) => {
    const [version, value, ...extra] = signature.split(",");
    if (
      version !== "v1" ||
      extra.length ||
      !value ||
      !/^[A-Za-z0-9+/]+={0,2}$/.test(value)
    )
      return false;
    const actual = Buffer.from(value, "base64");
    return (
      actual.length === expected.length && timingSafeEqual(actual, expected)
    );
  });
}
