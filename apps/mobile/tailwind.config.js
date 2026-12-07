// Same semantic tokens as apps/web/app/globals.css. NativeWind 4 (latest stable) needs
// Tailwind 3, so each color is a CSS variable generated here from colors.js: light by
// default, dark through prefers-color-scheme.
const plugin = require("tailwindcss/plugin");
const palette = require("./colors");

const vars = (scheme) => Object.fromEntries(Object.entries(palette[scheme]).map(([name, value]) => [`--gp-${name}`, value]));

/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  presets: [require("nativewind/preset")],
  theme: {
    extend: {
      colors: Object.fromEntries(Object.keys(palette.dark).map((name) => [name, `var(--gp-${name})`])),
      // Linked into the build by the expo-font plugin (app.json); Android maps weights inside each family.
      fontFamily: { sans: ["Manrope"], mono: ["JetBrainsMono"] },
    },
  },
  plugins: [
    plugin(({ addBase }) => {
      addBase({ ":root": vars("light"), "@media (prefers-color-scheme: dark)": { ":root": vars("dark") } });
    }),
  ],
};
