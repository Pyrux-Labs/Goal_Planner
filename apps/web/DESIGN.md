# Goal Planner — design system

The rules every screen follows. Tokens live once in `app/globals.css`; components use the semantic utilities. Product context: `PRODUCT.md`.

## Concept: the year sky
Each completed day is a dot that lights up, and the year becomes a sky that fills up. The boldness goes into **one place**: the year sky (`components/stats/year-galaxy.tsx`). It appears in the landing hero, the auth aside, the end of onboarding and Stats. Everything else stays quiet.

## Color
| Token | Dark | Light | Use |
|---|---|---|---|
| `bg` | `#0a0604` | `#fffbf7` | page ground (Pyrux) |
| `surface` / `raised` / `overlay` | `#120d0a` / `#1c140f` / `#2a1f18` | white / `#fdf1e6` / `#f4e2d1` | panels, controls, tracks |
| `panel` | surface at 78 % | white at 84 % | translucent panels over the sky |
| `text` / `muted` / `faint` | `#fef7f0` / `#c9b5a0` / `#a8927e` | `#1f140d` / `#6b5646` / `#7a6453` | text levels (faint still passes AA) |
| `line` / `ghost` | text at 8 % / 22 % | idem | borders, empty marks |
| `accent` | `#ff7b3d` | `#ff7b3d` | Pyrux coral: active state, links, "Pyrux" in the footer |
| `accent-text` | `#ff8f5c` | `#a84510` | accent used as text (AA on both grounds) |
| `ember` | gradient `#d94e06 → #ff5500 → #ff8548` | same | v1 signature |
| `gold` | `#d4a574` | `#8a5a24` | secondary: streaks, events |
| goal palette | `accent gold sage sky rose violet` | | goals store a palette **name** (`lib/goal-colors.ts`), never hex |

**Ember is scarce:** the logo, the one primary action of a screen (`Button variant="primary"`), progress fills and lit days. Never on decorative surfaces.

No hex outside `globals.css` (ESLint blocks hex in `className`).

## Type
- Display: **Unbounded** (`font-display`): wordmark, page titles, big numbers, section headings.
- Body: **Manrope** (`font-sans`), with `ss01`.
- Numbers: Manrope `tabular-nums` (`.tabular` or `<time>`). No monospace anywhere: mono labels read as a generated UI.
- Scale: 12 · 14 · 16 · 20 · 28 (`text-title`) · 40 (`text-hero`) · 64 (`text-mega`).
- Body copy wraps with `text-wrap: pretty` (no one-word last lines).

## Shape and depth
- Radii by hierarchy: control 10 (`rounded-control`), panel 18 (`rounded-panel`), sheet 28 (`rounded-sheet`). Pills use `rounded-full`. Arbitrary radii (`rounded-[…]`) are blocked by ESLint.
- Shadows: `shadow-panel` for panels, `shadow-pop` for dialogs and popovers. No colored glows.

## Icons
`lucide-react`, stroke 1.75 (2–2.25 on small action glyphs). Goals pick one of 45 curated icons (`@gp/core/goal-icons`, `suggestIcon` from the title) shown on a tile tinted with the goal color (`components/ui/goal-icon.tsx`).

## Background
`<StarField intensity="full|soft">`: CSS-only stars plus an orange nebula. **Full** on landing, auth and onboarding, **soft** inside the app. The nebula is a radial gradient by brand decision, so the detector rule `radial-halo` is ignored project-wide (`.impeccable/config.json`); it is the only radial gradient allowed.

## Layout
- **Desktop ≥ 1024 (md+ for the rail):** expandable sidebar (icons ⇄ icons + text, cookie `gp_sidebar`, tooltips when collapsed, ember bar on the active item). Pages compose with `PageShell` and grids. Today has 3 zones: week + agenda timeline, habits panel, goals panel.
- **Phone:** top bar (logo, settings, avatar), bottom tab bar with 5 icons, quick-add FAB. One column.
- App pages are **not** a phone column: `max-w-xl` is blocked in `app/(app)`.
- Public pages (landing, auth, legal, coming soon) share `components/site-footer.tsx`: "Hecho por **Pyrux**" (accent, no underline) · Privacy · Terms · API · language · ©.

## Language and theme
- ES/EN switcher (`components/shell/language-switcher.tsx`) in the landing nav, auth, onboarding, sidebar and footer. Message keys stay in parity (`lib/messages.test.ts`).
- Dark by default, light via `data-theme="light"`. Theme-dependent UI is chosen in CSS (`light:` variant), never by reading the theme during render (hydration).

## Motion
`motion` (Framer Motion) only, ease `ease-out-expo`, 150–300 ms. Respect `prefers-reduced-motion`. No `useEffect` for animation.

## Anti-generic rules
- One display face, one body face; no mono.
- No gradient text except the logo; no glassmorphism stacks; no emoji as icons.
- No centered hero-with-three-cards template: the landing tells a sequence (goal → habits → day) and shows real screenshots per locale (`scripts/screenshots.mjs`).
- Copy names the action ("Crear objetivo", "Marcar hecho"), never "Submit".
