"use client";

import { useTranslations } from "next-intl";
import { useActionState } from "react";
import { requestReset } from "@/app/(auth)/actions";
import { Field } from "@/components/ui/field";
import { FormAlert } from "@/components/ui/form-alert";
import { SubmitButton } from "@/components/ui/submit-button";
import type { FormState } from "@/lib/auth-errors";

export function ForgotForm() {
  const t = useTranslations("auth");
  const te = useTranslations("errors");
  const [state, action] = useActionState(requestReset, {} satisfies FormState);

  return (
    <form action={action} className="flex flex-col gap-4" noValidate>
      <FormAlert>{state.error ? te(state.error) : null}</FormAlert>
      <Field
        name="email"
        type="email"
        label={t("email")}
        autoComplete="email"
        required
        error={state.fields?.email ? te(state.fields.email) : undefined}
      />
      <SubmitButton>{t("forgotSubmit")}</SubmitButton>
    </form>
  );
}
