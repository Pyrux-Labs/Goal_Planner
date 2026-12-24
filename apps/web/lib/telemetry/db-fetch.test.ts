import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { dbFetch } from "./db-fetch";
import { reportServerError } from "./server";

vi.mock("./server", () => ({ reportServerError: vi.fn() }));
const report = vi.mocked(reportServerError);

const DB = "https://x.supabase.co";
const answer = (status: number, body?: unknown) => {
  vi.stubGlobal("fetch", () => Promise.resolve(new Response(body === undefined ? null : JSON.stringify(body), { status })));
};
/** What was reported, as "place: message". */
const reported = () => report.mock.calls.map(([error, { place }]) => `${place}: ${(error as Error).message}`);

beforeEach(() => report.mockClear());
afterEach(() => {
  vi.unstubAllGlobals();
});

describe("reports", () => {
  it.each([
    ["the database is down", "/rest/v1/items?select=*&user_id=eq.7", 503, undefined, "items: 503"],
    ["a function is broken", "/rest/v1/rpc/set_entry", 404, { code: "PGRST202", message: "Could not find the function" }, "rpc/set_entry: PGRST202 Could not find the function"],
    ["a policy is missing", "/rest/v1/entries", 403, { code: "42501", message: "permission denied for table entries" }, "entries: 42501 permission denied for table entries"],
    ["our key is refused", "/rest/v1/items", 401, { message: "Invalid API key" }, "items: 401 Invalid API key"],
    ["our key is refused at sign-in", "/auth/v1/token?grant_type=password", 401, { message: "Invalid API key" }, "auth/token: 401 Invalid API key"],
    ["no more e-mails today", "/auth/v1/otp", 429, { code: "over_email_send_rate_limit", message: "email rate limit exceeded" }, "auth/otp: over_email_send_rate_limit email rate limit exceeded"],
    ["nobody can sign in for a while", "/auth/v1/token?grant_type=password", 429, { code: "over_request_rate_limit", message: "Request rate limit reached" }, "auth/token: over_request_rate_limit Request rate limit reached"],
  ])("%s", async (_, path, status, body, expected) => {
    answer(status, body);
    await dbFetch(DB + path);
    await vi.waitFor(() => expect(reported()).toEqual([expected]));
  });

  it("the database can't be reached, and still throws", async () => {
    vi.stubGlobal("fetch", () => Promise.reject(new TypeError("fetch failed")));
    await expect(dbFetch(`${DB}/rest/v1/items`)).rejects.toThrow("fetch failed");
    expect(reported()).toEqual(["items: unreachable"]);
  });
});

describe("stays quiet", () => {
  it.each([
    ["everything is fine", "/rest/v1/items", 200, []],
    ["a rule of ours", "/rest/v1/rpc/add_friend", 400, { code: "P0001", message: "too_many" }],
    ["someone who doesn't exist", "/rest/v1/rpc/profile_card", 500, { code: "P0002", message: "user_not_found" }],
    ["not allowed, on purpose", "/rest/v1/rpc/update_item", 403, { code: "42501", message: "not_owner" }],
    ["signed out", "/rest/v1/items", 401, { code: "42501", message: "permission denied for table items" }],
    ["a count without a body", "/rest/v1/items", 400, undefined],
    ["a wrong password", "/auth/v1/token?grant_type=password", 400, { code: "invalid_credentials", message: "Invalid login credentials" }],
    ["someone asking for a second e-mail too soon", "/auth/v1/otp", 429, { code: "over_email_send_rate_limit", message: "For security purposes, you can only request this after 41 seconds." }],
  ])("%s", async (_, path, status, body) => {
    answer(status, body);
    await dbFetch(DB + path);
    await new Promise((resolve) => setTimeout(resolve, 5));
    expect(reported()).toEqual([]);
  });

  it("a cancelled request", async () => {
    vi.stubGlobal("fetch", () => Promise.reject(new DOMException("aborted", "AbortError")));
    await expect(dbFetch(`${DB}/rest/v1/items`)).rejects.toThrow("aborted");
    expect(reported()).toEqual([]);
  });
});

it("leaves the answer readable for the caller", async () => {
  answer(500, { code: "XX000", message: "boom" });
  const response = await dbFetch(`${DB}/rest/v1/items`);
  expect(await response.json()).toEqual({ code: "XX000", message: "boom" });
});
