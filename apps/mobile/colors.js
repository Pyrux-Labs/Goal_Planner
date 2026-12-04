// Single source of the native palette (dark), mirrored from apps/web/app/globals.css.
// tailwind.config.js builds the classes from it; navigation options that can't take
// classes (tab bar) read it through colors.d.ts.
module.exports = {
  bg: "#0a0604",
  surface: "#120d0a",
  raised: "#1a130f",
  overlay: "#2a1f18",
  text: "#fef7f0",
  muted: "#c9b5a0",
  faint: "#a8927e",
  line: "rgb(254 247 240 / 0.07)",
  ghost: "rgb(254 247 240 / 0.22)",
  accent: "#ff7b3d",
  "accent-strong": "#e8641f",
  "accent-text": "#ff7b3d",
  "on-accent": "#0a0604",
  gold: "#d4a574",
  sage: "#9db49a",
  sky: "#8fb7d0",
  rose: "#e3a0a8",
  violet: "#b5a3d9",
};
