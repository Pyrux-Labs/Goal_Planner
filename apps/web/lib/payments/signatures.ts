import { createHmac, timingSafeEqual } from "node:crypto";

const safeEqual = (a: Buffer, b: Buffer) => a.length === b.length && timingSafeEqual(a, b);

/**
 * Mercado Pago `x-signature: ts=…,v1=…`: HMAC-SHA256 (hex) of
 * `id:{data.id};request-id:{x-request-id};ts:{ts};` with the webhook secret.
 * Parts whose value is missing are left out of the manifest.
 */
export function verifyMercadoPago({
  signature,
  requestId,
  dataId,
  secret,
  now = Date.now(),
  toleranceSeconds = 600,
}: {
  signature: string | null;
  requestId: string | null;
  dataId: string | null;
  secret: string;
  now?: number;
  toleranceSeconds?: number;
}): boolean {
  if (!signature) return false;
  const parts = new Map(
    signature.split(",").map((p) => {
      const [k = "", ...v] = p.trim().split("=");
      return [k, v.join("=")] as const;
    }),
  );
  const ts = parts.get("ts");
  const v1 = parts.get("v1");
  if (!ts || !v1 || !/^[0-9a-f]{64}$/i.test(v1)) return false;
  // ts is in milliseconds in current payloads, seconds in older ones.
  const tsMs = ts.length > 11 ? Number(ts) : Number(ts) * 1000;
  if (!Number.isFinite(tsMs) || Math.abs(now - tsMs) > toleranceSeconds * 1000) return false;
  const id = dataId && /^[a-z0-9]+$/i.test(dataId) ? dataId.toLowerCase() : dataId;
  const manifest = `${id ? `id:${id};` : ""}${requestId ? `request-id:${requestId};` : ""}ts:${ts};`;
  const expected = createHmac("sha256", secret).update(manifest).digest();
  return safeEqual(expected, Buffer.from(v1, "hex"));
}

/**
 * Standard Webhooks (Polar): `webhook-signature: v1,<base64>` (several,
 * space-separated) over `{id}.{timestamp}.{body}`. Polar's dashboard secret is
 * used as raw bytes; a `whsec_` secret is base64.
 */
export function verifyStandardWebhook({
  id,
  timestamp,
  signature,
  body,
  secret,
  now = Date.now(),
  toleranceSeconds = 300,
}: {
  id: string | null;
  timestamp: string | null;
  signature: string | null;
  body: string;
  secret: string;
  now?: number;
  toleranceSeconds?: number;
}): boolean {
  if (!id || !timestamp || !signature || !/^\d+$/.test(timestamp)) return false;
  if (Math.abs(now / 1000 - Number(timestamp)) > toleranceSeconds) return false;
  const key = secret.startsWith("whsec_") ? Buffer.from(secret.slice(6), "base64") : Buffer.from(secret, "utf8");
  const expected = createHmac("sha256", key).update(`${id}.${timestamp}.${body}`).digest();
  return signature
    .split(" ")
    .map((s) => s.split(","))
    .some(([version, sig]) => version === "v1" && sig !== undefined && safeEqual(expected, Buffer.from(sig, "base64")));
}
