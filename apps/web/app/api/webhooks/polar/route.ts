import { NextResponse } from "next/server";
import { serverEnv } from "@/lib/env";
import { polarVerdict } from "@/lib/payments/providers";
import { recordVerdict } from "@/lib/payments/record";
import { verifyStandardWebhook } from "@/lib/payments/signatures";

/** Polar webhooks (Standard Webhooks signature); order.paid / order.refunded credit or revoke. */
export async function POST(request: Request) {
  const polar = serverEnv.polar;
  if (!polar) return NextResponse.json({ error: "not_configured" }, { status: 503 });
  const raw = await request.text();
  const ok = verifyStandardWebhook({
    id: request.headers.get("webhook-id"),
    timestamp: request.headers.get("webhook-timestamp"),
    signature: request.headers.get("webhook-signature"),
    body: raw,
    secret: polar.webhookSecret,
  });
  if (!ok) return NextResponse.json({ error: "invalid_signature" }, { status: 401 });
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }
  const verdict = polarVerdict(body);
  if (!verdict) return NextResponse.json({ ignored: true });
  return (await recordVerdict("polar", verdict))
    ? NextResponse.json({ status: verdict.status })
    : NextResponse.json({ error: "retry" }, { status: 500 });
}
