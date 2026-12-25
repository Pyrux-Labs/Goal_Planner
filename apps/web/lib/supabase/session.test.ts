import { AuthApiError, AuthInvalidJwtError, AuthRetryableFetchError, AuthSessionMissingError } from "@supabase/supabase-js";
import { describe, expect, it, vi } from "vitest";
import { isSessionOver, sessionUserId } from "./session";

vi.mock("@/lib/telemetry/server", () => ({ reportServerError: vi.fn() }));

describe("isSessionOver", () => {
  it.each([
    ["no session", new AuthSessionMissingError()],
    ["the account was deleted", new AuthApiError("User from sub claim in JWT does not exist", 403, "user_not_found")],
    ["signed out elsewhere", new AuthApiError("Session from session_id claim in JWT does not exist", 403, "session_not_found")],
    ["the server refuses the token", new AuthApiError("invalid JWT", 403, "bad_jwt")],
    ["the token expired or was altered", new AuthInvalidJwtError("Invalid JWT signature")],
    ["an unknown refresh token", new AuthApiError("Invalid Refresh Token: Refresh Token Not Found", 400, "refresh_token_not_found")],
    ["a malformed refresh token", new AuthApiError("Refresh token is not valid", 400, "validation_failed")],
  ])("is true: %s", (_, error) => {
    expect(isSessionOver(error)).toBe(true);
  });

  // Nobody gets signed out by an outage.
  it.each([
    ["unreachable", new AuthRetryableFetchError("fetch failed", 0)],
    ["the gateway is down", new AuthRetryableFetchError("Bad gateway", 502)],
    ["its database is down", new AuthApiError("Database error", 500, "unexpected_failure")],
    ["too many requests", new AuthApiError("Request rate limit reached", 429, "over_request_rate_limit")],
    ["two refreshes at once", new AuthApiError("Too many concurrent token refresh requests", 409, "conflict")],
    ["it took too long", new AuthApiError("Processing this request timed out", 408, "request_timeout")],
    ["our key is refused", new AuthApiError("Invalid API key", 401, undefined)],
  ])("is false: %s", (_, error) => {
    expect(isSessionOver(error)).toBe(false);
  });
});

describe("sessionUserId", () => {
  it("is the person of an app session", () => {
    expect(sessionUserId({ sub: "u1" })).toBe("u1");
  });
  it("is nobody without a session or with a connected AI's token", () => {
    expect(sessionUserId(null)).toBeNull();
    expect(sessionUserId({ sub: "u1", client_id: "c1" })).toBeNull();
  });
});
