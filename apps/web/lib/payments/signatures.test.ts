import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { verifyMercadoPago, verifyStandardWebhook } from "./signatures";

const NOW = 1_800_000_000_000;

describe("verifyMercadoPago", () => {
  const secret = "mp-secret";
  const sign = (manifest: string) => createHmac("sha256", secret).update(manifest).digest("hex");
  const ts = String(NOW);

  it("accepts the documented manifest", () => {
    const v1 = sign(`id:123456;request-id:req-1;ts:${ts};`);
    expect(verifyMercadoPago({ signature: `ts=${ts},v1=${v1}`, requestId: "req-1", dataId: "123456", secret, now: NOW })).toBe(true);
  });

  it("lowercases alphanumeric ids and drops missing parts", () => {
    const v1 = sign(`id:abc123;ts:${ts};`);
    expect(verifyMercadoPago({ signature: `ts=${ts}, v1=${v1}`, requestId: null, dataId: "ABC123", secret, now: NOW })).toBe(true);
  });

  it("rejects a tampered id, a wrong secret, stale timestamps and junk", () => {
    const v1 = sign(`id:123456;request-id:req-1;ts:${ts};`);
    const base = { signature: `ts=${ts},v1=${v1}`, requestId: "req-1", dataId: "123456", secret, now: NOW };
    expect(verifyMercadoPago({ ...base, dataId: "999" })).toBe(false);
    expect(verifyMercadoPago({ ...base, secret: "other" })).toBe(false);
    expect(verifyMercadoPago({ ...base, now: NOW + 3_600_000 })).toBe(false);
    expect(verifyMercadoPago({ ...base, signature: "nope" })).toBe(false);
    expect(verifyMercadoPago({ ...base, signature: null })).toBe(false);
  });
});

describe("verifyStandardWebhook", () => {
  const body = JSON.stringify({ type: "order.paid", data: { id: "ord_1" } });
  const ts = String(NOW / 1000);
  const sig = (key: Buffer) => createHmac("sha256", key).update(`msg_1.${ts}.${body}`).digest("base64");

  it("accepts Polar's raw secret and whsec_ secrets, among several signatures", () => {
    const raw = "polar_whs_secret";
    expect(verifyStandardWebhook({ id: "msg_1", timestamp: ts, signature: `v1,${sig(Buffer.from(raw))}`, body, secret: raw, now: NOW })).toBe(true);
    const bytes = Buffer.from("0123456789abcdef");
    const whsec = `whsec_${bytes.toString("base64")}`;
    expect(
      verifyStandardWebhook({ id: "msg_1", timestamp: ts, signature: `v1,bm9wZQ== v1,${sig(bytes)}`, body, secret: whsec, now: NOW }),
    ).toBe(true);
  });

  it("rejects a changed body, an old timestamp and a missing header", () => {
    const raw = "polar_whs_secret";
    const signature = `v1,${sig(Buffer.from(raw))}`;
    const base = { id: "msg_1", timestamp: ts, signature, body, secret: raw, now: NOW };
    expect(verifyStandardWebhook({ ...base, body: body.replace("ord_1", "ord_2") })).toBe(false);
    expect(verifyStandardWebhook({ ...base, now: NOW + 600_000 })).toBe(false);
    expect(verifyStandardWebhook({ ...base, id: null })).toBe(false);
  });
});
