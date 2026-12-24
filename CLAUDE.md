# CLAUDE.md

Goal Planner — personal planner (goals, tasks, measurable habits, events) with a calendar, stats, social circles and an MCP/REST API so personal AIs can manage it. Production: https://www.goalplanner.com.ar

## Status
- **v2.0 is live** at www.goalplanner.com.ar (tag `v2.0`, 2026-12-07; F13 redesign 2026-12-08): `main` = production, never break it. Current state and what waits on Gino: `TODO.md` › `## Now`.
- v1 is frozen (tag `v1.0`, branch `v1`): never commit there. `Alpha_1.0` and `goal_planner_alpha` are untouched history.
- Plan and phase status: `docs/PLAN-v2.md` (update its "Estado" at the end of a phase). Performance: `docs/perf/`; a phase PR adds before/after numbers.

## Working rules (Pyrux conventions)

- pnpm only (no npm/yarn). Node ≥ 22 (Vercel runs Node 26).
- TypeScript strict + `noUncheckedIndexedAccess`. Never `any`, `as any`, `@ts-ignore`.
- Design system: `apps/web/DESIGN.md` (tokens, type, radii, layout, anti-generic rules); product context `apps/web/PRODUCT.md`. ESLint blocks arbitrary radii, hex in `className` and `max-w-xl` in app pages; CI runs `impeccable detect`.
- Tailwind for everything. Semantic tokens (`bg-surface`, `text-muted`, `text-accent-text`…) live in `apps/web/app/globals.css`; raw hex values only there. Dark is default, light via `data-theme="light"` (next-themes).
- Animations with `motion` (Framer Motion); never `useEffect` for animation or data fetching.
- `"use client"` only with real interactivity. Mobile first.
- Every phase ends green: `~/.claude/bin/check typecheck lint test build` (= `pnpm check`, prints only failures), then deploy. Never break production.
- Dependencies pinned to exact latest stable versions; if two are incompatible, pin the newest compatible one and document it in `docs/PLAN-v2.md` (e.g. `typescript` 6.0.3 because typescript-eslint requires <6.1).
- Database changes only via `supabase/migrations` (never the dashboard). Regenerate types with `supabase gen types`.

## Layout

```
apps/web/            Next 16 app (@gp/web)
  app/               routes; / = app shell (signed out: landing at app/welcome via proxy rewrite), /soon = coming-soon page
  components/        UI (server components unless they need interactivity)
  i18n/, messages/   next-intl without URL prefixes: locale from NEXT_LOCALE cookie, else Accept-Language (es default, en)
  lib/env.ts         Zod-validated server env (LAUNCH_MODE, NEXT_PUBLIC_SENTRY_DSN, NEXT_PUBLIC_SUPABASE_*, AUTH_GOOGLE/AUTH_APPLE flags)
  lib/supabase/      server.ts (cookies, getUserId), browser.ts, proxy.ts (session refresh); lib/profile.ts getViewer()
  lib/telemetry/     error reports to Sentry: reportError (browser), reportServerError and dbFetch (server); the SDK loads only when something fails
  proxy.ts           CSP nonce + LAUNCH_MODE gate + session refresh; private routes → /login?next= (public list in lib/routes.ts)
  scripts/           screenshots.mjs (landing/README captures from the seed) and demo-gif.mjs (README GIF)
  e2e/               Playwright (desktop AR, iPhone Madrid, Pixel Auckland) + axe
packages/core/       @gp/core: framework-free domain logic + Vitest (recurrence/expandSeries, buildAgenda, repeat presets, quick-add parser, streaks, Zod schemas, dates)
packages/db/         @gp/db: generated database.types.ts (`pnpm db:types`, CI diffs it) + row/function type helpers
supabase/            config.jsonc (local ports 546xx), migrations/, tests/ (pgTAP), seed.sql (dev users gino@/ana@dev.local, password123)
docs/                PLAN-v2.md (status), perf/, v1/db-snapshot.sql (reference only)
.github/             CI (quality, database, e2e, secrets) + Dependabot
```

## Environments

| Env | Web | Database | LAUNCH_MODE |
|---|---|---|---|
| Local | `pnpm dev` | `pnpm db:start` (Docker, ports 546xx; tanda uses 543xx/544xx) | live (set in shell) |
| Preview | PR previews (no Supabase key: only signed-out pages) | none; test against local Supabase. Never point Preview at prod | live |
| Production | `www.goalplanner.com.ar` (branch `main`) | Supabase `igdditezfbqijdrvktpp` | live |

Vercel project root directory is `apps/web`. Local DB passwords for the cloud projects live in `.env.supabase.local` (gitignored).

## Gotchas: `docs/GOTCHAS.md` (one line each)
Read it before touching: recurrence/items/entries and their Postgres functions, migrations, RLS or pgTAP, auth and emails, API/MCP, payments, reminders/push/service worker, social visibility, e2e, `next.config`/Sentry/pnpm builds. `grep -n <word> docs/GOTCHAS.md` is enough.

## Commands

```bash
pnpm install
pnpm dev                 # http://localhost:3000 (LAUNCH_MODE=live pnpm dev to see the app)
pnpm check               # typecheck + lint + test + build (turbo)
pnpm e2e                 # Playwright against a production build
pnpm db:start && pnpm db:test   # local Supabase + pgTAP
pnpm knip                # dead code / unused deps
```
