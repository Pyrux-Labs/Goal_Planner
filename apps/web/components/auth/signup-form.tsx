"use client";

import { useLocale, useTranslations } from "next-intl";
import { useActionState } from "react";
import { signUp } from "@/app/(auth)/actions";
import { Field } from "@/components/ui/field";
import { FormAlert } from "@/components/ui/form-alert";
import { SubmitButton } from "@/components/ui/submit-button";
import type { FormState } from "@/lib/auth-errors";

export function SignupForm() {
  const t = useTranslations("auth");
  const te = useTranslations("errors");
  const locale = useLocale();
  const [state, formAction] = useActionState(signUp, {} satisfies FormState);

  // The browser knows the user's zone; send it with the form (no effect needed).
  const action = (fd: FormData) => {
    fd.set("timezone", Intl.DateTimeFormat().resolvedOptions().timeZone);
    fd.set("locale", locale);
    formAction(fd);
  };

  return (
    <form action={action} className="flex flex-col gap-4" noValidate>
      <FormAlert>{state.error ? te(state.error) : null}</FormAlert>
      <Field name="name" label={t("name")} autoComplete="name" maxLength={80} />
      <Field
        name="email"
        type="email"
        label={t("email")}
        autoComplete="email"
        required
        defaultValue={state.email}
        error={state.fields?.email ? te(state.fields.email) : undefined}
      />
      <Field
        name="password"
        type="password"
        label={t("password")}
        autoComplete="new-password"
        required
        minLength={8}
        hint={t("passwordHint")}
        error={state.fields?.password ? te(state.fields.password) : undefined}
      />
      <SubmitButton>{t("signupSubmit")}</SubmitButton>
    </form>
  );
}
