// Same semantic tokens as apps/web/app/globals.css (dark palette; light comes later).
// NativeWind 4 (latest stable) needs Tailwind 3, so tokens come from colors.js instead of @theme.
/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  presets: [require("nativewind/preset")],
  theme: {
    extend: {
      colors: require("./colors"),
    },
  },
  plugins: [],
};
