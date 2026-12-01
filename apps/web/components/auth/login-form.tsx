"use client";

import { useTranslations } from "next-intl";
import { useActionState } from "react";
import { signIn } from "@/app/(auth)/actions";
import { Field } from "@/components/ui/field";
import { FormAlert } from "@/components/ui/form-alert";
import { SubmitButton } from "@/components/ui/submit-button";
import type { ErrorKey, FormState } from "@/lib/auth-errors";

export function LoginForm({ next, initialError }: { next: string; initialError: ErrorKey | undefined }) {
  const t = useTranslations("auth");
  const te = useTranslations("errors");
  const [state, action] = useActionState(signIn, initialError ? { error: initialError } : ({} satisfies FormState));

  return (
    <form action={action} className="flex flex-col gap-4" noValidate>
      <input type="hidden" name="next" value={next} />
      <FormAlert>{state.error ? te(state.error) : null}</FormAlert>
      <Field name="email" type="email" label={t("email")} autoComplete="email" required defaultValue={state.email} />
      <Field name="password" type="password" label={t("password")} autoComplete="current-password" required />
      <SubmitButton>{t("loginSubmit")}</SubmitButton>
    </form>
  );
}
