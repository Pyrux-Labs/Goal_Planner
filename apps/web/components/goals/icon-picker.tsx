"use client";

import { GOAL_ICON_GROUPS, type GoalIcon as GoalIconName } from "@gp/core";
import { Sparkles } from "lucide-react";
import { useTranslations } from "next-intl";
import { GOAL_ICON_COMPONENTS } from "@/components/ui/goal-icon";
import { goalSoftBg, goalText } from "@/lib/goal-colors";

interface IconPickerProps {
  value: GoalIconName;
  suggested: GoalIconName;
  color: string;
  onChange: (icon: GoalIconName) => void;
}

/** Every curated icon, grouped; the one the title suggests is marked. Submits as `icon`. */
export function IconPicker({ value, suggested, color, onChange }: IconPickerProps) {
  const t = useTranslations("goals");
  const Suggested = GOAL_ICON_COMPONENTS[suggested];
  return (
    <fieldset className="flex flex-col gap-3">
      <legend className="mb-2 text-sm font-semibold">{t("icon")}</legend>
      {suggested !== value ? (
        <button
          type="button"
          onClick={() => {
            onChange(suggested);
          }}
          className="flex w-fit items-center gap-2 rounded-full border border-line bg-raised py-1.5 pr-3.5 pl-2 text-sm font-semibold transition-colors hover:border-accent"
        >
          <Sparkles className="size-4 text-accent-text" strokeWidth={1.75} />
          {t("useSuggested")}
          <Suggested className={`size-4.5 ${goalText(color)}`} strokeWidth={1.9} />
        </button>
      ) : null}
      <div className="flex max-h-72 flex-col gap-4 overflow-y-auto rounded-control border border-line bg-bg/50 p-3">
        {Object.entries(GOAL_ICON_GROUPS).map(([group, icons]) => (
          <div key={group} role="radiogroup" aria-label={t(`iconGroup_${group}`)} className="flex flex-col gap-2">
            <span className="text-xs font-semibold text-faint">{t(`iconGroup_${group}`)}</span>
            <div className="grid grid-cols-6 gap-1.5 sm:grid-cols-8">
              {icons.map((name) => {
                const Icon = GOAL_ICON_COMPONENTS[name];
                const checked = value === name;
                return (
                  <label
                    key={name}
                    className={`relative grid aspect-square cursor-pointer place-items-center rounded-control transition-colors has-focus-visible:outline-2 has-focus-visible:outline-accent ${
                      checked ? `${goalSoftBg(color)} ${goalText(color)} ring-2 ring-current` : "text-muted hover:bg-raised hover:text-text"
                    }`}
                  >
                    <input
                      type="radio"
                      name="icon"
                      value={name}
                      checked={checked}
                      onChange={() => {
                        onChange(name);
                      }}
                      aria-label={name.replace(/-/g, " ")}
                      className="sr-only"
                    />
                    <Icon className="size-5" strokeWidth={1.9} />
                    {name === suggested && !checked ? (
                      <span aria-hidden="true" className="absolute top-1 right-1 size-1.5 rounded-full bg-accent" />
                    ) : null}
                  </label>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </fieldset>
  );
}
