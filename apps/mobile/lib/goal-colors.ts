/** Goal colors are palette names (stored in goals.color), never raw hex: same list as the web. */
const BG = {
  accent: "bg-accent",
  gold: "bg-gold",
  sage: "bg-sage",
  sky: "bg-sky",
  rose: "bg-rose",
  violet: "bg-violet",
} as const;

export const goalBg = (value: string | null | undefined): string =>
  value !== null && value !== undefined && value in BG ? BG[value as keyof typeof BG] : BG.accent;
