import { authErrorKey, type ErrorKey } from "@gp/core";

/** Same policy as Supabase Auth (min 8, letters and digits): checked here to answer before the request. */
export const strongPassword = (password: string) => password.length >= 8 && /[a-z]/i.test(password) && /\d/.test(password);

export const validEmail = (email: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());

export function errorKeyOf(error: { code?: string | undefined } | null): ErrorKey | null {
  return error ? authErrorKey(error.code) : null;
}

export const sixDigits = (code: string) => /^\d{6}$/.test(code.trim());
