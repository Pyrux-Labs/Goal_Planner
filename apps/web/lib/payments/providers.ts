import "server-only";
import { z } from "zod";
import { serverEnv } from "@/lib/env";
import { reportServerError } from "@/lib/telemetry/server";

/** What we sell. One product for now (docs/PLAN-v2.md: annual stats, one-time). */
export const PRODUCT = "annual_stats";
type PurchaseStatus = "pending" | "paid" | "refunded";

export interface Verdict {
  userId: string;
  ref: string;
  status: PurchaseStatus;
  amount: number | null;
  currency: string | null;
  raw: unknown;
}

const externalRef = (userId: string) => `${userId}|${PRODUCT}`;
const userFromRef = (ref: unknown) => {
  if (typeof ref !== "string") return null;
  const [userId, product] = ref.split("|");
  return product === PRODUCT && userId && z.uuid().safeParse(userId).success ? userId : null;
};

/** A checkout the provider refuses: nobody can pay, and the buyer only sees "try again". */
function checkoutRefused(provider: string, status: number): null {
  reportServerError(new Error(`Checkout answered ${String(status)}`), { place: provider, kind: "payments" });
  return null;
}

// ------------------------------------------------------------ Mercado Pago
export async function mercadoPagoCheckout(userId: string, priceArs: number, origin: string): Promise<string | null> {
  const mp = serverEnv.mercadopago;
  if (!mp?.accessToken) return null;
  const res = await fetch(`${mp.apiUrl}/checkout/preferences`, {
    method: "POST",
    headers: { Authorization: `Bearer ${mp.accessToken}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      items: [{ id: PRODUCT, title: "Goal Planner: estadísticas anuales", quantity: 1, unit_price: priceArs, currency_id: "ARS" }],
      external_reference: externalRef(userId),
      back_urls: { success: `${origin}/stats?checkout=done`, pending: `${origin}/stats?checkout=done`, failure: `${origin}/stats?checkout=failed` },
      auto_return: "approved",
      notification_url: `${origin}/api/webhooks/mercadopago`,
    }),
  });
  if (!res.ok) return checkoutRefused("mercadopago", res.status);
  const body = z.object({ init_point: z.url() }).safeParse(await res.json());
  return body.success ? body.data.init_point : null;
}

const mpPayment = z.object({
  id: z.union([z.number(), z.string()]),
  status: z.string(),
  external_reference: z.string().nullable().optional(),
  transaction_amount: z.number().nullable().optional(),
  currency_id: z.string().nullable().optional(),
});

/** The webhook only says "payment X changed": its state comes from MP's API, never from the body. */
export async function mercadoPagoVerdict(paymentId: string): Promise<Verdict | null> {
  const mp = serverEnv.mercadopago;
  if (!mp?.accessToken || !/^\d{1,20}$/.test(paymentId)) return null;
  const res = await fetch(`${mp.apiUrl}/v1/payments/${paymentId}`, { headers: { Authorization: `Bearer ${mp.accessToken}` } });
  if (res.status === 404) return null;
  // Their API is down or refuses our token: failing here makes them notify again, a "fine, ignored" would lose the payment.
  if (!res.ok) throw new Error(`Mercado Pago answered ${String(res.status)}`);
  const parsed = mpPayment.safeParse(await res.json());
  if (!parsed.success) return null;
  const p = parsed.data;
  const userId = userFromRef(p.external_reference);
  const status: PurchaseStatus | null =
    p.status === "approved"
      ? "paid"
      : p.status === "refunded" || p.status === "charged_back"
        ? "refunded"
        : p.status === "pending" || p.status === "in_process" || p.status === "authorized"
          ? "pending"
          : null;
  if (!userId || !status) return null;
  return { userId, ref: String(p.id), status, amount: p.transaction_amount ?? null, currency: p.currency_id ?? null, raw: p };
}

// ------------------------------------------------------------------- Polar
export async function polarCheckout(userId: string, email: string | null, origin: string): Promise<string | null> {
  const polar = serverEnv.polar;
  if (!polar?.accessToken || !polar.productId) return null;
  const res = await fetch(`${polar.apiUrl}/v1/checkouts/`, {
    method: "POST",
    headers: { Authorization: `Bearer ${polar.accessToken}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      products: [polar.productId],
      external_customer_id: userId,
      ...(email ? { customer_email: email } : {}),
      metadata: { user_id: userId, product: PRODUCT },
      success_url: `${origin}/stats?checkout=done`,
    }),
  });
  if (!res.ok) return checkoutRefused("polar", res.status);
  const body = z.object({ url: z.url() }).safeParse(await res.json());
  return body.success ? body.data.url : null;
}

const polarEvent = z.object({
  type: z.string(),
  data: z
    .object({
      id: z.string(),
      product_id: z.string().nullable().optional(),
      total_amount: z.number().nullable().optional(),
      currency: z.string().nullable().optional(),
      metadata: z.record(z.string(), z.unknown()).nullable().optional(),
      customer: z.object({ external_id: z.string().nullable().optional() }).loose().nullable().optional(),
    })
    .loose(),
});

/** Polar's webhook body is signed, so it is the verdict itself. */
export function polarVerdict(body: unknown): Verdict | null {
  const parsed = polarEvent.safeParse(body);
  if (!parsed.success) return null;
  const { type, data } = parsed.data;
  const status: PurchaseStatus | null = type === "order.paid" ? "paid" : type === "order.refunded" ? "refunded" : null;
  if (!status) return null;
  const fromMeta = data.metadata?.user_id;
  const userId = [fromMeta, data.customer?.external_id].find((v): v is string => typeof v === "string" && z.uuid().safeParse(v).success);
  // Polar notifies every order of the account, whatever was bought: ours carries the checkout's mark, or at least our product.
  const ours = data.metadata?.product === PRODUCT || (!!data.product_id && data.product_id === serverEnv.polar?.productId);
  if (!userId || !ours) return null;
  return {
    userId,
    ref: data.id,
    status,
    amount: typeof data.total_amount === "number" ? data.total_amount / 100 : null,
    currency: data.currency ?? null,
    raw: { type, id: data.id },
  };
}
