"use client";

import { useTranslations } from "next-intl";
import { useActionState } from "react";
import { resendCode, verifyCode } from "@/app/(auth)/actions";
import { Field } from "@/components/ui/field";
import { FormAlert } from "@/components/ui/form-alert";
import { SubmitButton } from "@/components/ui/submit-button";
import type { FormState } from "@/lib/auth-errors";

export function VerifyForm({ email, next }: { email: string; next: string }) {
  const t = useTranslations("auth");
  const te = useTranslations("errors");
  const [state, action] = useActionState(verifyCode, {} satisfies FormState);
  const [resent, resend] = useActionState(resendCode, {} satisfies FormState);

  return (
    <div className="flex flex-col gap-4">
      <form action={action} className="flex flex-col gap-4" noValidate>
        <input type="hidden" name="email" value={email} />
        <input type="hidden" name="next" value={next} />
        <FormAlert>{state.error ? te(state.error) : null}</FormAlert>
        <Field
          name="token"
          label={t("code")}
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="\d{6}"
          maxLength={6}
          required
          className="tabular text-center text-xl font-bold tracking-widest"
        />
        <SubmitButton>{t("verifySubmit")}</SubmitButton>
      </form>
      <form action={resend} className="flex flex-col gap-2">
        <input type="hidden" name="email" value={email} />
        {resent.ok ? <FormAlert tone="ok">{t("resent")}</FormAlert> : null}
        {resent.error ? <FormAlert>{te(resent.error)}</FormAlert> : null}
        <SubmitButton variant="ghost">{t("resend")}</SubmitButton>
      </form>
    </div>
  );
}
