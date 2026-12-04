# Handoff — Goal Planner v2

_Last updated: 2026-12-04 (landing perf merged; F12 started in a draft PR; cutover waits for Gino)._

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

## Next step: F11 cutover (needs Gino), then F12
- F10 merged (PR #42). F11 pre-cutover (landing, README, audit) on branch `v2/f11-polish` (PR).
- **Cutover checklist** (in order, once the prod Supabase project exists):
  1. Create the prod project (pause `tanda` or go Pro). `supabase link --project-ref <prod>` and `pnpm exec supabase db push` (confirm by hand).
  2. `supabase config push --project-ref <prod>`: auth settings, email templates, OAuth server. Set the site URL to `https://www.goalplanner.com.ar`.
  3. Vercel Production env: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`, VAPID keys, `CRON_SECRET`, `SENTRY_DSN`; then `LAUNCH_MODE=live`.
  4. In the prod DB: `reminders_job_url` in `app_config` (`https://www.goalplanner.com.ar/api/jobs/reminders`) and `vault.create_secret('<CRON_SECRET>', 'reminders_job_secret')`.
  5. Redeploy `main`. Smoke test against prod: `E2E_BASE_URL=https://www.goalplanner.com.ar pnpm e2e smoke.spec.ts --project desktop-ar` (only the signed-out tests; don't create users in prod), then sign up with a real account by hand.
  6. `git tag v2.0 && git push origin v2.0`.
- ~~Perf follow-up for the landing~~ done 2026-12-04 (PR #45): lazy Sentry client + per-group next-intl messages, Lighthouse mobile 93 → 95–96 (`docs/perf/f11-audit.md`). Prod verified still on "coming soon".
- Automated a11y: axe already runs on every key screen in both themes (`e2e/a11y.spec.ts`); green on 2026-12-04, nothing to fix.
- Manual a11y pass with VoiceOver (iOS) and TalkBack (Android) on a real phone.
- **F12 (Expo)**, started 2026-12-04 on branch `v2/f12-mobile` (draft PR #46, not merged because F12 is incomplete):
  - Done: `apps/mobile` (Expo 58.1.1 + expo-router), email/password login, Today screen using `@gp/core` `expandSeries` + `@gp/db` types. Typecheck in turbo, knip clean, Android Hermes bundle builds (`pnpm --filter @gp/mobile export:check`).
  - Not tried in Expo Go on a phone yet. To try: copy `apps/mobile/.env.example` to `apps/mobile/.env.local`, set the local publishable key (`pnpm exec supabase status`) and the LAN IP instead of 127.0.0.1, then `pnpm --filter @gp/mobile start` and scan the QR. Seed user gino@dev.local / password123.
  - Next step: move `buildAgenda` (`apps/web/lib/agenda-build.ts`) into `@gp/core` and reuse it in mobile (entries, goal colors, check/uncheck via `set_entry`); then signup + 6-digit verify; decide StyleSheet vs NativeWind (Gino).
  - Still blocked on accounts: native Google/Apple auth, Expo push, RevenueCat, EAS Build → TestFlight / Play internal testing.

## Resume
```bash
cd ~/Proyectos/Goal_Planner && git checkout main && git pull && git checkout v2/f12-mobile   # F12 (draft PR #46)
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
  - Mercado Pago / Polar sandbox (Preview env: `MP_ACCESS_TOKEN`, `MP_WEBHOOK_SECRET`, `POLAR_ACCESS_TOKEN`, `POLAR_WEBHOOK_SECRET`, `POLAR_PRODUCT_ID`; webhooks → `https://staging.goalplanner.com.ar/api/webhooks/mercadopago` and `/polar`).
- Apply pending migrations to the staging DB (the CLI asks a human to confirm hosted changes): `20261202120000_reminders_feeds.sql`, `20261203120000_api.sql`, `20261204120000_social.sql`, `20261205120000_payments.sql`. Run `pnpm exec supabase db push --db-url "postgresql://postgres.fzyswfbbdblgkktugpea:<password>@aws-0-sa-east-1.pooler.supabase.com:5432/postgres"` and confirm.
- F7 on staging (Vercel Preview env + staging DB):
  - `SUPABASE_SECRET_KEY` (staging secret key);
  - `NEXT_PUBLIC_VAPID_PUBLIC_KEY` + `VAPID_PRIVATE_KEY` (generate with `node -e 'console.log(require("web-push").generateVAPIDKeys())'` from `apps/web`);
  - `CRON_SECRET` (`openssl rand -hex 32`).
  - Then in the staging DB:
    - `insert into app_config (key, value) values ('reminders_job_url', '"https://staging.goalplanner.com.ar/api/jobs/reminders"')`
    - `select vault.create_secret('<CRON_SECRET>', 'reminders_job_secret')`
  - Then test real push: Android Chrome and iOS (installed PWA) → Settings → Reminders → "Send a test".
- F8 on staging:
  - Auth → OAuth Server: enable it, authorization path `/oauth/consent`, dynamic client registration on (or `supabase config push --project-ref fzyswfbbdblgkktugpea`, which also brings the F3 auth settings).
  - Then connect Claude (custom connector) to `https://staging.goalplanner.com.ar/mcp` and check the consent screen and tools. If a client fails with the beta OAuth server, the fallback is a personal token.
- Before the F11 cutover: pause `tanda` (or go Pro) to create the prod Supabase project.
