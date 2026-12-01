/** Message keys under "errors" in messages/*.json. */
export type ErrorKey =
  | "invalid_credentials"
  | "weak_password"
  | "invalid_email"
  | "otp_invalid"
  | "rate_limited"
  | "username_taken"
  | "username_invalid"
  | "required"
  | "provider_disabled"
  | "oauth"
  | "confirm_mismatch"
  | "upload"
  | "invalid"
  | "not_found"
  | "superseded"
  | "nothing_left"
  | "unknown";

/** Maps Supabase Auth error codes to user-facing message keys. */
export function authErrorKey(code: string | undefined): ErrorKey {
  switch (code) {
    case "invalid_credentials":
    case "user_not_found":
      return "invalid_credentials";
    case "weak_password":
      return "weak_password";
    case "email_address_invalid":
    case "validation_failed":
      return "invalid_email";
    case "otp_expired":
    case "otp_disabled":
      return "otp_invalid";
    case "over_request_rate_limit":
    case "over_email_send_rate_limit":
      return "rate_limited";
    case "provider_disabled":
      return "provider_disabled";
    default:
      return "unknown";
  }
}

export interface FormState {
  error?: ErrorKey;
  fields?: Partial<Record<string, ErrorKey>>;
  ok?: boolean;
  email?: string;
}

const KEYS: readonly ErrorKey[] = [
  "invalid_credentials",
  "weak_password",
  "invalid_email",
  "otp_invalid",
  "rate_limited",
  "username_taken",
  "username_invalid",
  "required",
  "provider_disabled",
  "oauth",
  "confirm_mismatch",
  "upload",
  "invalid",
  "not_found",
  "superseded",
  "nothing_left",
  "unknown",
];

/** Narrows an untrusted ?error= value to a known message key. */
export function asErrorKey(value: string | string[] | undefined): ErrorKey | undefined {
  return typeof value === "string" && (KEYS as readonly string[]).includes(value) ? (value as ErrorKey) : undefined;
}
