"use client";

import { useTranslations } from "next-intl";
import { useActionState } from "react";
import { Field } from "@/components/ui/field";
import { FormAlert } from "@/components/ui/form-alert";
import { SubmitButton } from "@/components/ui/submit-button";
import { deleteAccount } from "@/lib/account-actions";
import type { FormState } from "@/lib/auth-errors";

export function DeleteAccountForm() {
  const t = useTranslations("settings");
  const te = useTranslations("errors");
  const [state, action] = useActionState(deleteAccount, {} satisfies FormState);

  return (
    <form action={action} className="flex flex-col gap-4" noValidate>
      {state.error ? <FormAlert>{te(state.error)}</FormAlert> : null}
      <Field
        name="confirm"
        type="email"
        label={t("deleteConfirm")}
        autoComplete="off"
        required
        error={state.fields?.confirm ? te(state.fields.confirm) : undefined}
      />
      <SubmitButton variant="danger">{t("deleteSubmit")}</SubmitButton>
    </form>
  );
}
