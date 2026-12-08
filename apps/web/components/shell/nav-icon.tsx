import { CalendarDays, ChartColumn, ListChecks, Settings, Target, Users, type LucideIcon } from "lucide-react";

export const NAV_ICONS = {
  today: ListChecks,
  calendar: CalendarDays,
  goals: Target,
  stats: ChartColumn,
  friends: Users,
  settings: Settings,
} as const satisfies Record<string, LucideIcon>;

export type NavIconName = keyof typeof NAV_ICONS;
