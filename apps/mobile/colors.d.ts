type Token =
  | "bg" | "surface" | "raised" | "overlay" | "text" | "muted" | "faint" | "line" | "ghost"
  | "accent" | "accent-strong" | "accent-text" | "on-accent" | "gold" | "sage" | "sky" | "rose" | "violet";
declare const colors: Record<"dark" | "light", Record<Token, string>>;
export = colors;
