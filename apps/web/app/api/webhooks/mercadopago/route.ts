import { NextResponse } from "next/server";
import { serverEnv } from "@/lib/env";
import { mercadoPagoVerdict } from "@/lib/payments/providers";
import { recordVerdict } from "@/lib/payments/record";
import { verifyMercadoPago } from "@/lib/payments/signatures";

/** Mercado Pago notifications: verify x-signature, then ask MP for the payment's real state. */
export async function POST(request: Request) {
  const mp = serverEnv.mercadopago;
  if (!mp) return NextResponse.json({ error: "not_configured" }, { status: 503 });
  const url = new URL(request.url);
  const body: unknown = await request.json().catch(() => null);
  const bodyId =
    typeof body === "object" && body !== null && "data" in body && typeof body.data === "object" && body.data !== null && "id" in body.data
      ? String(body.data.id)
      : null;
  const dataId = url.searchParams.get("data.id") ?? bodyId;
  const ok = verifyMercadoPago({
    signature: request.headers.get("x-signature"),
    requestId: request.headers.get("x-request-id"),
    dataId,
    secret: mp.webhookSecret,
  });
  if (!ok) return NextResponse.json({ error: "invalid_signature" }, { status: 401 });

  const type = url.searchParams.get("type") ?? (typeof body === "object" && body !== null && "type" in body ? String(body.type) : "");
  if (type !== "payment" || !dataId) return NextResponse.json({ ignored: true });
  const verdict = await mercadoPagoVerdict(dataId);
  if (!verdict) return NextResponse.json({ ignored: true });
  // 500 makes Mercado Pago retry later.
  return (await recordVerdict("mercadopago", verdict))
    ? NextResponse.json({ status: verdict.status })
    : NextResponse.json({ error: "retry" }, { status: 500 });
}
