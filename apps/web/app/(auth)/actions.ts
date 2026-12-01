"use server";

import { isValidTimeZone } from "@gp/core";
import type { Route } from "next";
import { redirect } from "next/navigation";
import { z } from "zod";
import { authErrorKey, type FormState } from "@/lib/auth-errors";
import { serverEnv } from "@/lib/env";
import { requestOrigin } from "@/lib/request-origin";
import { safeNext } from "@/lib/routes";
import { createClient } from "@/lib/supabase/server";

const email = z.string().trim().toLowerCase().pipe(z.email());
const password = z.string().min(8).max(72).regex(/[A-Za-z]/).regex(/\d/);
const code = z.string().trim().regex(/^\d{6}$/);

const str = (fd: FormData, key: string) => {
  const v = fd.get(key);
  return typeof v === "string" ? v : "";
};

function verifyUrl(address: string, next?: string): Route {
  const params = new URLSearchParams({ email: address });
  if (next && next !== "/") params.set("next", next);
  return `/verify?${params.toString()}` as Route;
}

export async function signIn(_prev: FormState, fd: FormData): Promise<FormState> {
  const parsed = z.object({ email, password: z.string().min(1) }).safeParse({
    email: str(fd, "email"),
    password: str(fd, "password"),
  });
  if (!parsed.success) return { error: "invalid_credentials", email: str(fd, "email") };

  const next = safeNext(str(fd, "next"));
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) {
    if (error.code === "email_not_confirmed") {
      await supabase.auth.resend({ type: "signup", email: parsed.data.email });
      redirect(verifyUrl(parsed.data.email, next));
    }
    return { error: authErrorKey(error.code), email: parsed.data.email };
  }
  redirect(next as Route);
}

export async function signUp(_prev: FormState, fd: FormData): Promise<FormState> {
  const parsed = z
    .object({ email, password, name: z.string().trim().max(80), timezone: z.string(), locale: z.enum(["es", "en"]).catch("es") })
    .safeParse({
      email: str(fd, "email"),
      password: str(fd, "password"),
      name: str(fd, "name"),
      timezone: str(fd, "timezone"),
      locale: str(fd, "locale"),
    });
  if (!parsed.success) {
    const fields: FormState["fields"] = {};
    for (const issue of parsed.error.issues) {
      if (issue.path[0] === "email") fields.email = "invalid_email";
      if (issue.path[0] === "password") fields.password = "weak_password";
    }
    return { fields, email: str(fd, "email") };
  }

  const { email: address, password: pass, name, timezone, locale } = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.auth.signUp({
    email: address,
    password: pass,
    options: {
      data: {
        ...(name ? { full_name: name } : {}),
        ...(isValidTimeZone(timezone) ? { timezone } : {}),
        locale,
      },
    },
  });
  // An existing email gets the same answer (no account enumeration).
  if (error && error.code !== "user_already_exists") {
    return { error: authErrorKey(error.code), email: address };
  }
  redirect(verifyUrl(address));
}

export async function verifyCode(_prev: FormState, fd: FormData): Promise<FormState> {
  const parsed = z.object({ email, token: code }).safeParse({ email: str(fd, "email"), token: str(fd, "token") });
  if (!parsed.success) return { error: "otp_invalid" };
  const supabase = await createClient();
  const { error } = await supabase.auth.verifyOtp({ ...parsed.data, type: "email" });
  if (error) return { error: error.code === "over_request_rate_limit" ? "rate_limited" : "otp_invalid" };
  redirect(safeNext(str(fd, "next")) as Route);
}

export async function resendCode(_prev: FormState, fd: FormData): Promise<FormState> {
  const parsed = email.safeParse(str(fd, "email"));
  if (!parsed.success) return { error: "invalid_email" };
  const supabase = await createClient();
  const { error } = await supabase.auth.resend({ type: "signup", email: parsed.data });
  if (error) return { error: authErrorKey(error.code) };
  return { ok: true };
}

export async function requestReset(_prev: FormState, fd: FormData): Promise<FormState> {
  const parsed = email.safeParse(str(fd, "email"));
  if (!parsed.success) return { fields: { email: "invalid_email" } };
  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(parsed.data);
  if (error && error.code !== "user_not_found") return { error: authErrorKey(error.code) };
  redirect(`/reset?${new URLSearchParams({ email: parsed.data }).toString()}`);
}

export async function resetPassword(_prev: FormState, fd: FormData): Promise<FormState> {
  const parsed = z
    .object({ email, token: code, password })
    .safeParse({ email: str(fd, "email"), token: str(fd, "token"), password: str(fd, "password") });
  if (!parsed.success) {
    const bad = parsed.error.issues[0]?.path[0];
    return bad === "password" ? { fields: { password: "weak_password" } } : { error: "otp_invalid" };
  }
  const supabase = await createClient();
  const verified = await supabase.auth.verifyOtp({ email: parsed.data.email, token: parsed.data.token, type: "recovery" });
  if (verified.error) return { error: "otp_invalid" };
  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) return { fields: { password: authErrorKey(error.code) } };
  redirect("/");
}

export async function signInWithProvider(fd: FormData): Promise<void> {
  const provider = str(fd, "provider");
  const enabled = (provider === "google" && serverEnv.authGoogle) || (provider === "apple" && serverEnv.authApple);
  if (!enabled || (provider !== "google" && provider !== "apple")) redirect("/login?error=provider_disabled");

  const next = safeNext(str(fd, "next"));
  const callback = new URL("/auth/callback", await requestOrigin());
  if (next !== "/") callback.searchParams.set("next", next);

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithOAuth({ provider, options: { redirectTo: callback.toString() } });
  if (error) redirect("/login?error=oauth");
  redirect(data.url as Route);
}

export async function signOut(): Promise<void> {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}
