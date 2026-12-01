# Handoff — Goal Planner v2

_Last updated: 2026-12-01 (F3 merged, F4 in progress on `v2/f4-core`)._

## Done
- **F0**:
  - v1 frozen.
  - v1 Supabase project deleted.
  - Staging Supabase (`fzyswfbbdblgkktugpea`) created.
  - Prod shows the coming-soon page.
  - Mockups approved.
- **F1** merged to `main` (PR #33, squash 4090eb2) and pushed to `staging`:
  - pnpm + turbo monorepo.
  - CI jobs: quality, database (pgTAP), e2e (Chromium + WebKit), gitleaks.
  - Dependabot and knip.
  - CSP with nonce.
  - Sentry (no DSN yet).
  - next-intl and themes.
- Vercel config:
  - root dir `apps/web`.
  - `LAUNCH_MODE` is `soon` in prod and `live` in preview/dev.
- Branch protection on `main`: 4 required checks, linear history.
- **F2** merged (PR #34, d6c7f3a), pushed to `staging`, staging DB migrated: schema + RLS + domain functions + audit/undo, `packages/db`, `packages/core` recurrence/streaks/schemas, 39 Vitest + 63 pgTAP, EXPLAIN in `docs/perf/f2-range-query.md`. See PLAN "Estado".

## Half-done
- **F3** merged to `main` (PR #35, 992ba68); prod verified still on "coming soon". **Not pushed to `staging` yet**: staging would run `LAUNCH_MODE=live` against the stale v1 Supabase keys and the login would be broken.
- Staging needs, before it can run the app (`LAUNCH_MODE=live` there):
  1. Vercel env (Preview) `NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` → staging project `fzyswfbbdblgkktugpea` (current values point to the deleted v1 project). Needs `supabase login` or Gino pasting the keys.
  2. Staging Auth: email templates from `supabase/templates`, site URL `https://staging.goalplanner.com.ar`, redirect `…/auth/callback`, min password 8 + letters_digits, confirmations on. With `supabase login`: `supabase config push --project-ref fzyswfbbdblgkktugpea`.
  3. ~~Migration `20261201150000_account_storage.sql`~~ already pushed to the staging DB.

## Next step: F4 (goals, tasks, habits, events), see docs/PLAN-v2.md
1. Server Actions calling the domain functions (`create_item`, `update_item` with scope, `delete_item`, `set_entry`) with the Zod schemas in `@gp/core`.
2. Recurrence presets UI + quick-add parser `packages/core/quick-add` (chrono-node, es/en, 100+ phrase table).
3. Today view fed by `items_in_range` + `expandSeries`; empty/error/loading states.

## Resume
```bash
cd ~/Proyectos/Goal_Planner && git checkout main && git pull && git checkout v2/f4-core
pnpm install
pnpm db:start && pnpm db:reset   # local Supabase + seed on ports 546xx (tanda uses 543xx/544xx)
pnpm check && pnpm db:test
# WebKit e2e only runs in CI; locally:
cd apps/web && pnpm e2e --project desktop-ar --project pixel-auckland
```

## Waiting on Gino
- Supabase staging keys (or `supabase login`) for the F3 staging deploy.
- Credentials:
  - Google OAuth client.
  - Resend.
  - Sentry DSN and auth token.
  - Mercado Pago / Polar sandbox.
- Before the F11 cutover: pause `tanda` (or go Pro) to create the prod Supabase project.
