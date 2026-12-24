import { describe, expect, it } from "vitest";
import { guardRefresh } from "./refresh-guard";

const REFRESH = "https://x.supabase.co/auth/v1/token?grant_type=refresh_token";
const SIGN_IN = "https://x.supabase.co/auth/v1/token?grant_type=password";

const send = (url: string, status: number, body?: unknown) =>
  guardRefresh(() => Promise.resolve(new Response(body === undefined ? null : JSON.stringify(body), { status })))(url);

describe("guardRefresh", () => {
  // supabase-js keeps the session's cookie after a 503 and deletes it after anything else.
  it.each<[string, number, unknown]>([
    ["too many requests", 429, { code: "over_request_rate_limit", message: "Request rate limit reached" }],
    ["two refreshes at once", 409, { code: "conflict", message: "Too many concurrent token refresh requests" }],
    ["our key is refused", 401, { message: "Invalid API key" }],
    ["a page instead of an answer", 403, undefined],
    ["its database is down", 500, { code: "unexpected_failure", message: "Database error" }],
  ])("turns a refresh that failed for another reason into a 503: %s", async (_, status, body) => {
    expect((await send(REFRESH, status, body)).status).toBe(503);
  });

  it.each<[string, unknown]>([
    ["by its code", { code: "refresh_token_not_found", message: "Invalid Refresh Token" }],
    ["by the code older versions send", { code: 400, error_code: "refresh_token_already_used", msg: "Invalid Refresh Token" }],
  ])("lets the refusal of the token itself through: %s", async (_, body) => {
    const response = await send(REFRESH, 400, body);
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual(body);
  });

  it("leaves every other answer alone", async () => {
    expect((await send(REFRESH, 200, { access_token: "a" })).status).toBe(200);
    expect((await send(SIGN_IN, 429, { code: "over_request_rate_limit" })).status).toBe(429);
  });
});
