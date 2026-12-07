"use client";

import { useTranslations } from "next-intl";
import { useActionState } from "react";
import { FormAlert } from "@/components/ui/form-alert";
import { SubmitButton } from "@/components/ui/submit-button";
import { updateProfile } from "@/lib/account-actions";
import type { FormState } from "@/lib/auth-errors";

interface PreferencesFormProps {
  locale: string;
  quietStart: string;
  quietEnd: string;
  defaultVisibility: string;
}

const control = "h-11 rounded-control border border-line bg-raised px-3 text-base text-text";

export function PreferencesForm({ locale, quietStart, quietEnd, defaultVisibility }: PreferencesFormProps) {
  const t = useTranslations("settings");
  const te = useTranslations("errors");
  const [state, action] = useActionState(updateProfile, {} satisfies FormState);

  return (
    <form action={action} className="flex flex-col gap-4" noValidate>
      {state.error ? <FormAlert>{te(state.error)}</FormAlert> : null}
      {state.ok ? <FormAlert tone="ok">{t("saved")}</FormAlert> : null}
      <div className="flex flex-col gap-1.5">
        <label htmlFor="pref-locale" className="text-sm font-medium">
          {t("language")}
        </label>
        <select id="pref-locale" name="locale" defaultValue={locale} className={control}>
          <option value="es">Español</option>
          <option value="en">English</option>
        </select>
      </div>
      <fieldset className="flex flex-col gap-1.5">
        <legend className="text-sm font-medium">{t("quietHours")}</legend>
        <p className="mb-1 text-xs text-faint">{t("quietHint")}</p>
        <div className="flex gap-3">
          <label className="flex flex-1 flex-col gap-1 text-xs text-muted">
            {t("from")}
            <input type="time" name="quiet_start" defaultValue={quietStart.slice(0, 5)} className={control} />
          </label>
          <label className="flex flex-1 flex-col gap-1 text-xs text-muted">
            {t("to")}
            <input type="time" name="quiet_end" defaultValue={quietEnd.slice(0, 5)} className={control} />
          </label>
        </div>
      </fieldset>
      <div className="flex flex-col gap-1.5">
        <label htmlFor="pref-visibility" className="text-sm font-medium">
          {t("privacy")}
        </label>
        <select id="pref-visibility" name="default_visibility" defaultValue={defaultVisibility} className={control}>
          <option value="private">{t("private")}</option>
          <option value="friends">{t("friends")}</option>
          <option value="members">{t("members")}</option>
        </select>
      </div>
      <SubmitButton>{t("save")}</SubmitButton>
    </form>
  );
}
