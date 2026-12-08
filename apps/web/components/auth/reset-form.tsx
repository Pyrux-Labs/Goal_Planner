"use client";

import { useTranslations } from "next-intl";
import { useActionState } from "react";
import { resetPassword } from "@/app/(auth)/actions";
import { Field } from "@/components/ui/field";
import { FormAlert } from "@/components/ui/form-alert";
import { SubmitButton } from "@/components/ui/submit-button";
import type { FormState } from "@/lib/auth-errors";

export function ResetForm({ email }: { email: string }) {
  const t = useTranslations("auth");
  const te = useTranslations("errors");
  const [state, action] = useActionState(resetPassword, {} satisfies FormState);

  return (
    <form action={action} className="flex flex-col gap-4" noValidate>
      <input type="hidden" name="email" value={email} />
      <FormAlert>{state.error ? te(state.error) : null}</FormAlert>
      <Field
        name="token"
        label={t("code")}
        inputMode="numeric"
        autoComplete="one-time-code"
        maxLength={6}
        required
        className="tabular text-center text-xl font-bold tracking-widest"
      />
      <Field
        name="password"
        type="password"
        label={t("newPassword")}
        autoComplete="new-password"
        required
        hint={t("passwordHint")}
        error={state.fields?.password ? te(state.fields.password) : undefined}
      />
      <SubmitButton>{t("resetSubmit")}</SubmitButton>
    </form>
  );
}
