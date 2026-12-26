import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/env", () => ({ serverEnv: { polar: { productId: "prod_stats" } } }));
vi.mock("@/lib/telemetry/server", () => ({ reportServerError: vi.fn() }));

const { polarVerdict } = await import("./providers");

const USER = "0f0f0f0f-1111-4222-8333-000000000000";
const order = (data: Record<string, unknown>, type = "order.paid") => ({ type, data: { id: "ord_1", total_amount: 200, currency: "usd", ...data } });

describe("polarVerdict", () => {
  it("credits the order that our checkout marked, even if the product was replaced since", () => {
    const data = { product_id: "prod_before", metadata: { user_id: USER, product: "annual_stats" } };
    expect(polarVerdict(order(data))).toMatchObject({ userId: USER, ref: "ord_1", status: "paid", amount: 2, currency: "usd" });
    expect(polarVerdict(order(data, "order.refunded"))).toMatchObject({ userId: USER, status: "refunded" });
  });

  it("credits our product bought through a link without the mark", () => {
    expect(polarVerdict(order({ product_id: "prod_stats", customer: { external_id: USER } }))).toMatchObject({ userId: USER, status: "paid" });
  });

  it("ignores anything else the same person buys in the account", () => {
    const customer = { external_id: USER };
    expect(polarVerdict(order({ product_id: "prod_other", customer }))).toBeNull();
    expect(polarVerdict(order({ product_id: "prod_other", customer, metadata: {} }))).toBeNull();
    expect(polarVerdict(order({ product_id: null, customer }))).toBeNull();
    expect(polarVerdict(order({ product_id: "prod_other", metadata: { user_id: USER, product: "something_else" } }))).toBeNull();
  });

  it("ignores other events and orders of nobody we know", () => {
    expect(polarVerdict(order({ metadata: { user_id: USER, product: "annual_stats" } }, "order.created"))).toBeNull();
    expect(polarVerdict(order({ metadata: { product: "annual_stats" }, customer: { external_id: "not-an-id" } }))).toBeNull();
    expect(polarVerdict({ hello: "world" })).toBeNull();
  });
});
