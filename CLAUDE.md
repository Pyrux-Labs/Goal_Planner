# CLAUDE.md

Goal Planner — personal planner (goals, tasks, measurable habits, events) with a calendar, stats, social circles and an MCP/REST API so personal AIs can manage it. Production: https://www.goalplanner.com.ar

## Status: v2.0 rewrite in progress

- **v1.0 is frozen**: tag `v1.0` + branch `v1` (Next 16.2, client-side Supabase, no tests). Do not commit to `v1`. Old `Alpha_1.0` tag and `goal_planner_alpha` branch are untouched history.
- **v2 plan and phase status:** `docs/PLAN-v2.md` (source of truth; update its "Estado" table at the end of every phase).
- **Performance baseline:** `docs/perf/v1-baseline.md`. Every phase PR adds before/after numbers.
- While v2 is built, `main` serves only a static "coming soon" page in production. Phases deploy to `staging.goalplanner.com.ar`.

## Working rules (Pyrux conventions)

- pnpm only (no npm/yarn). Node ≥ 22 (Vercel runs Node 26).
- TypeScript strict + `noUncheckedIndexedAccess`. Never `any`, `as any`, `@ts-ignore`.
- Tailwind for everything; tokens live in `app/globals.css` `@theme` (Tailwind 4, no `tailwind.config`).
- Animations with `motion` (Framer Motion); never `useEffect` for animation or data fetching.
- `"use client"` only with real interactivity. Mobile first.
- Every phase ends green: `pnpm typecheck && pnpm lint && pnpm test && pnpm build`, then deploy. Never break production.
- Dependencies pinned to exact latest stable versions; if two are incompatible, pin the newest compatible one and document it in `docs/PLAN-v2.md` (e.g. `typescript` 6.0.3 because typescript-eslint requires <6.1).
- Database changes only via `supabase/migrations` (never the dashboard). Regenerate types with `supabase gen types`.

## Current layout (F0)

```
app/            coming-soon page only (layout, page, globals.css, icon)
docs/           PLAN-v2.md, perf/
next.config.ts  security headers + redirect of every path to /
```

The target monorepo layout (apps/web, apps/mobile, packages/core, packages/db, supabase/) is described in `docs/PLAN-v2.md` and arrives in F1–F2.

## Commands

```bash
pnpm dev        # http://localhost:3000
pnpm typecheck
pnpm lint
pnpm build
```
