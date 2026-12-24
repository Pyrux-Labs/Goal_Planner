import { AuthApiError, AuthRetryableFetchError, AuthSessionMissingError } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";
import { isSessionOver } from "./session";

describe("isSessionOver", () => {
  it("is true when the server no longer knows the session or the account", () => {
    expect(isSessionOver(new AuthSessionMissingError())).toBe(true);
    expect(isSessionOver(new AuthApiError("User from sub claim in JWT does not exist", 403, "user_not_found"))).toBe(true);
    expect(isSessionOver(new AuthApiError("invalid JWT", 401, "bad_jwt"))).toBe(true);
  });

  it("is false when the login service fails: nobody gets signed out by an outage", () => {
    expect(isSessionOver(new AuthRetryableFetchError("fetch failed", 0))).toBe(false);
    expect(isSessionOver(new AuthRetryableFetchError("Bad gateway", 502))).toBe(false);
    expect(isSessionOver(new AuthApiError("Database error", 500, "unexpected_failure"))).toBe(false);
    expect(isSessionOver(new AuthApiError("Too many requests", 429, "over_request_rate_limit"))).toBe(false);
  });
});
