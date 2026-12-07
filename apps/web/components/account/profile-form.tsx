"use client";

import { useTranslations } from "next-intl";
import { useActionState } from "react";
import { Field } from "@/components/ui/field";
import { FormAlert } from "@/components/ui/form-alert";
import { SubmitButton } from "@/components/ui/submit-button";
import { updateProfile } from "@/lib/account-actions";
import type { FormState } from "@/lib/auth-errors";

interface ProfileFormProps {
  mode: "onboarding" | "settings";
  username: string;
  displayName: string;
  timezone: string;
  weekStart: number;
  timeZones: readonly string[];
}

const selectClass = "h-11 rounded-control border border-line bg-raised px-3 text-base text-text";

export function ProfileForm({ mode, username, displayName, timezone, weekStart, timeZones }: ProfileFormProps) {
  const t = useTranslations("onboarding");
  const ts = useTranslations("settings");
  const te = useTranslations("errors");
  const [state, action] = useActionState(updateProfile, {} satisfies FormState);

  return (
    <form action={action} className="flex flex-col gap-4" noValidate>
      <input type="hidden" name="from" value={mode} />
      {state.error ? <FormAlert>{te(state.error)}</FormAlert> : null}
      {state.ok ? <FormAlert tone="ok">{ts("saved")}</FormAlert> : null}
      <Field
        name="username"
        label={t("username")}
        hint={t("usernameHint")}
        autoComplete="username"
        autoCapitalize="none"
        spellCheck={false}
        required
        minLength={3}
        maxLength={30}
        defaultValue={username}
        error={state.fields?.username ? te(state.fields.username) : undefined}
      />
      <Field name="display_name" label={t("displayName")} autoComplete="name" maxLength={80} defaultValue={displayName} />
      <div className="flex flex-col gap-1.5">
        <label htmlFor="field-timezone" className="text-sm font-medium">
          {t("timezone")}
        </label>
        <select id="field-timezone" name="timezone" defaultValue={timezone} className={selectClass}>
          {timeZones.map((tz) => (
            <option key={tz} value={tz}>
              {tz.replaceAll("_", " ")}
            </option>
          ))}
        </select>
      </div>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1.5 text-sm font-medium">{t("weekStart")}</legend>
        <div className="flex gap-2">
          {([1, 7] as const).map((day) => (
            <label key={day} className="flex h-11 flex-1 items-center gap-2 rounded-control border border-line bg-raised px-3 has-checked:border-accent">
              <input type="radio" name="week_start" value={day} defaultChecked={weekStart === day} className="accent-accent" />
              {day === 1 ? t("monday") : t("sunday")}
            </label>
          ))}
        </div>
      </fieldset>
      <SubmitButton>{mode === "onboarding" ? t("submit") : ts("save")}</SubmitButton>
    </form>
  );
}
