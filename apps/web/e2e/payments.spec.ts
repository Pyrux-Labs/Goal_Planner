import { createHmac } from "node:crypto";
import { createServer, type Server } from "node:http";
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { E2E_MP_PORT, E2E_MP_SECRET, E2E_POLAR_SECRET } from "../playwright.config";
import { onboardedUser } from "./support";

test.skip(({ isMobile }) => isMobile, "webhook flows run once, on desktop");
test.describe.configure({ mode: "serial" });

// A stand-in for Mercado Pago's payments API: the webhook only carries an id.
const payments = new Map<string, Record<string, unknown>>();
let apiDown = false;
let mock: Server;
test.beforeAll(async () => {
  mock = createServer((req, res) => {
    const id = /^\/v1\/payments\/(\d+)$/.exec(req.url ?? "")?.[1];
    const payment = id ? payments.get(id) : undefined;
    res.writeHead(apiDown ? 503 : payment ? 200 : 404, { "content-type": "application/json" });
    res.end(JSON.stringify((!apiDown && payment) || { message: "error" }));
  });
  await new Promise<void>((resolve) => mock.listen(E2E_MP_PORT, "127.0.0.1", resolve));
});
test.afterAll(async () => {
  await new Promise((resolve) => mock.close(resolve));
});

function polarHeaders(body: string, id = `msg_${String(Math.random()).slice(2)}`) {
  const ts = String(Math.floor(Date.now() / 1000));
  const sig = createHmac("sha256", Buffer.from(E2E_POLAR_SECRET)).update(`${id}.${ts}.${body}`).digest("base64");
  return { "webhook-id": id, "webhook-timestamp": ts, "webhook-signature": `v1,${sig}`, "content-type": "application/json" };
}

async function sendPolar(request: APIRequestContext, type: string, orderId: string, userId: string) {
  const body = JSON.stringify({
    type,
    data: { id: orderId, total_amount: 200, currency: "usd", metadata: { user_id: userId, product: "annual_stats" }, customer: { external_id: userId } },
  });
  return request.post("/api/webhooks/polar", { headers: polarHeaders(body), data: body });
}

function mpHeaders(paymentId: string) {
  const ts = String(Date.now());
  const requestId = `req-${paymentId}`;
  const v1 = createHmac("sha256", E2E_MP_SECRET).update(`id:${paymentId};request-id:${requestId};ts:${ts};`).digest("hex");
  return { "x-signature": `ts=${ts},v1=${v1}`, "x-request-id": requestId };
}

const purchases = (page: Page) => page.getByRole("region", { name: /^(compras|purchases)$/i }).getByRole("listitem");

test("a forged webhook unlocks nothing", async ({ request }) => {
  const body = JSON.stringify({ type: "order.paid", data: { id: "forged", metadata: { user_id: "00000000-0000-0000-0000-000000000000" } } });
  expect((await request.post("/api/webhooks/polar", { data: body, headers: { "content-type": "application/json" } })).status()).toBe(401);
  const wrong = { ...polarHeaders(body), "webhook-signature": "v1,AAAA" };
  expect((await request.post("/api/webhooks/polar", { data: body, headers: wrong })).status()).toBe(401);
  expect((await request.post("/api/webhooks/mercadopago?data.id=1&type=payment", { data: { type: "payment", data: { id: "1" } } })).status()).toBe(401);
});

test("Polar: a signed order.paid credits once, a replay is a no-op, a refund revokes", async ({ page, request }) => {
  const { id } = await onboardedUser(page, "polar");
  const order = `ord_${String(Date.now())}`;
  expect(await (await sendPolar(request, "order.paid", order, id)).json()).toEqual({ status: "paid" });
  expect((await sendPolar(request, "order.paid", order, id)).ok()).toBe(true);
  expect(await (await sendPolar(request, "checkout.updated", order, id)).json()).toEqual({ ignored: true });

  await page.goto("/settings");
  await expect(purchases(page)).toHaveCount(1);
  await expect(purchases(page)).toContainText(/pagado|paid/i);

  await sendPolar(request, "order.refunded", order, id);
  await sendPolar(request, "order.paid", order, id);
  await page.reload();
  await expect(purchases(page)).toContainText(/reintegrado|refunded/i);
});

test("Mercado Pago: the state comes from MP's API, not from the notification", async ({ page, request }) => {
  const { id } = await onboardedUser(page, "mpago");
  const approved = String(Date.now());
  const rejected = String(Date.now() + 1);
  payments.set(approved, { id: Number(approved), status: "approved", external_reference: `${id}|annual_stats`, transaction_amount: 2500, currency_id: "ARS" });
  payments.set(rejected, { id: Number(rejected), status: "rejected", external_reference: `${id}|annual_stats`, transaction_amount: 2500, currency_id: "ARS" });

  const notify = (paymentId: string) =>
    request.post(`/api/webhooks/mercadopago?data.id=${paymentId}&type=payment`, {
      headers: mpHeaders(paymentId),
      data: { action: "payment.updated", type: "payment", data: { id: paymentId } },
    });
  expect(await (await notify(rejected)).json()).toEqual({ ignored: true });
  // While their API is down the webhook must fail, so that they notify again.
  apiDown = true;
  expect((await notify(approved)).status()).toBe(500);
  apiDown = false;
  expect(await (await notify(approved)).json()).toEqual({ status: "paid" });

  await page.goto("/settings");
  await expect(purchases(page)).toHaveCount(1);
  await expect(purchases(page)).toContainText(/pagado|paid/i);
  await expect(purchases(page)).toContainText(/2\.?500/);
});
