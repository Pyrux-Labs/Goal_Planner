import { describe, expect, it } from "vitest";
import { authErrorKey } from "./auth-errors";

describe("authErrorKey", () => {
  it("maps Supabase codes to messages without leaking which one failed", () => {
    expect(authErrorKey("invalid_credentials")).toBe("invalid_credentials");
    expect(authErrorKey("user_not_found")).toBe("invalid_credentials");
    expect(authErrorKey("otp_expired")).toBe("otp_invalid");
    expect(authErrorKey("over_email_send_rate_limit")).toBe("rate_limited");
    expect(authErrorKey(undefined)).toBe("unknown");
    expect(authErrorKey("something_new")).toBe("unknown");
  });
});
