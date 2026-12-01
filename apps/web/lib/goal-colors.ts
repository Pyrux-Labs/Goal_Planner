/** Goal colors are palette names (stored in goals.color), never raw hex. */
export const GOAL_COLORS = ["accent", "gold", "sage", "sky", "rose", "violet"] as const;
export type GoalColor = (typeof GOAL_COLORS)[number];

const BG: Record<GoalColor, string> = {
  accent: "bg-accent",
  gold: "bg-gold",
  sage: "bg-sage",
  sky: "bg-sky",
  rose: "bg-rose",
  violet: "bg-violet",
};

function goalColor(value: string | null | undefined): GoalColor {
  return (GOAL_COLORS as readonly string[]).includes(value ?? "") ? (value as GoalColor) : "accent";
}

export const goalBg = (value: string | null | undefined): string => BG[goalColor(value)];

const BAR: Record<GoalColor, string> = {
  accent: "[&::-webkit-progress-value]:bg-accent [&::-moz-progress-bar]:bg-accent",
  gold: "[&::-webkit-progress-value]:bg-gold [&::-moz-progress-bar]:bg-gold",
  sage: "[&::-webkit-progress-value]:bg-sage [&::-moz-progress-bar]:bg-sage",
  sky: "[&::-webkit-progress-value]:bg-sky [&::-moz-progress-bar]:bg-sky",
  rose: "[&::-webkit-progress-value]:bg-rose [&::-moz-progress-bar]:bg-rose",
  violet: "[&::-webkit-progress-value]:bg-violet [&::-moz-progress-bar]:bg-violet",
};

/** Classes for a native <progress> filled with the goal color. */
export const goalBar = (value: string | null | undefined): string =>
  `h-2 w-full appearance-none overflow-hidden rounded-full bg-raised [&::-webkit-progress-bar]:bg-raised [&::-webkit-progress-value]:rounded-full [&::-moz-progress-bar]:rounded-full ${BAR[goalColor(value)]}`;
