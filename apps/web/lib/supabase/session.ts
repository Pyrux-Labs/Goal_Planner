import { isAuthSessionMissingError, type AuthError } from "@supabase/supabase-js";

/**
 * The server says this session is no longer valid: signed out or deleted on
 * another device, or a password change. Its cookie still verifies until it
 * expires, up to an hour. A failure of the login service is not that.
 */
export function isSessionOver(error: AuthError): boolean {
  return isAuthSessionMissingError(error) || error.status === 401 || error.status === 403;
}
