import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

// Design-system guards (apps/web/DESIGN.md): radii, colors and layout come from tokens.
const inClassName = (pattern) => [
  `JSXAttribute[name.name='className'] Literal[value=${pattern}]`,
  `JSXAttribute[name.name='className'] TemplateElement[value.raw=${pattern}]`,
];
const designRules = [
  ...inClassName("/rounded-\\[/").map((selector) => ({ selector, message: "Use the radius tokens (rounded-control, rounded-panel, rounded-sheet), not arbitrary radii." })),
  ...inClassName("/#[0-9a-fA-F]{3,8}\\b/").map((selector) => ({ selector, message: "No hex colors in className: use the semantic tokens from globals.css." })),
];
const phoneColumn = inClassName("/\\bmax-w-xl\\b/").map((selector) => ({
  selector,
  message: "App pages are not a phone column: compose with PageShell and grids (apps/web/DESIGN.md).",
}));

const config = [
  ...nextVitals,
  ...nextTs,
  {
    rules: {
      "@typescript-eslint/no-explicit-any": "error",
      "@typescript-eslint/ban-ts-comment": "error",
      "@typescript-eslint/consistent-type-imports": "error",
      "react-hooks/exhaustive-deps": "error",
      "no-restricted-syntax": ["error", ...designRules],
    },
  },
  {
    files: ["app/(app)/**/*.tsx"],
    rules: { "no-restricted-syntax": ["error", ...designRules, ...phoneColumn] },
  },
  { ignores: [".next/**", "node_modules/**", "playwright-report/**", "test-results/**", "next-env.d.ts"] },
];

export default config;
