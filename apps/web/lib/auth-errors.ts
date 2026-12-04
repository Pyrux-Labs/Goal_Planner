import type { ErrorKey } from "@gp/core";

export { authErrorKey, type ErrorKey } from "@gp/core";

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
