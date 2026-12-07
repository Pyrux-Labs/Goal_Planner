# Handoff — Goal Planner v2

## ⏸ F13 redesign in progress (branch `v2/redesign`, stopped at 90% usage, 2026-12-07)
Plan: `~/.claude/plans/que-onda-aca-van-drifting-hoare-of-6e234b3a-8472-45b0-87a7-5d62bd701eba.md` (steps 0–12). Android paused until the web is right.

**Done (compiles; typecheck + lint + tests green, not yet built/e2e'd):**
- Migration `20261208120000_redesign.sql`: measurable habits gone (columns, `log_value`, metric goals), `goals.icon` (45 curated, CHECK), `profiles.onboarded_at`; seed rewritten (gino/ana/demo, all onboarded). Local DB reset + types regenerated.
- `@gp/core`: `goal-icons.ts` (+ `suggestIcon`), completion-only goal progress. Mobile only patched to compile.
- Design system: tokens in `globals.css` (Unbounded + Manrope, ember), `components/ui/{button,panel,page,dialog,tooltip,logo,goal-icon,star-field}`.
- Shell: expandable sidebar with tooltips (cookie `gp_sidebar`), phone top bar + tab bar + FAB, ES/EN switcher (`lib/locale-actions.ts`), global quick-add with a single title input + chips (`components/today/quick-add.tsx`).
- Screens: Today (3 zones), goals (cards, icon picker, form), items (2 columns, goal picker), calendar, stats (year galaxy `components/stats/year-galaxy.tsx`), friends/settings/connections/profile/people moved to PageShell + PanelSection.
- Onboarding: `app/onboarding/[step]` (welcome → profile → goal → habits → done, `lib/onboarding*.ts`). **Untested in a browser.**
- `app/not-found.tsx` (useful links), `app/global-error.tsx`.

**Next, in order:**
1. `pnpm build` + `LAUNCH_MODE=live pnpm dev` and go through it in the browser (1440 and 390 px, dark/light, es/en): onboarding, quick-add, sidebar, goals, stats.
2. Step 7, auth: Google Identity Services button + `signInWithIdToken` (new env `NEXT_PUBLIC_GOOGLE_CLIENT_ID`; CSP `frame-src`/`connect-src`/`style-src` for accounts.google.com in `proxy.ts`), Apple disabled with "Próximamente", two-column auth pages (`app/(auth)/layout.tsx`, `components/auth/*` still have old classes). Reproduce the first-login 404 (new e2e `first-run.spec.ts`).
3. Step 9: landing (`app/welcome/page.tsx`) + shared `components/site-footer.tsx` ("Hecho por Pyrux", Pyrux in text-accent, no underline) also in `coming-soon.tsx` and legal.
4. Step 0 leftovers: `docs/DESIGN.md`, ESLint bans (`rounded-[…]`, `max-w-xl` in app pages, hex in className), `impeccable detect` in CI; restyle `components/auth/*`, `coming-soon`, `docs/connect`, `oauth/consent`, toast, profile-form selects; `pnpm knip` (`goalIconComponent`, `components/nav-links.tsx` are probably dead); es/en message parity test.
5. Steps 10–12: screenshots es/en, e2e (items.spec measurable test must go; layout + first-run), pgTAP (`pnpm db:test`, 030/070 may reference value/log_value), PR → main → prod, `supabase db push`, wipe the DBs (local + prod, prod writes may need Gino), PLAN-v2 Estado.
- Prod bug found: `/api/jobs/reminders` fails with `Invalid API key` (wrong `SUPABASE_SECRET_KEY` in Vercel prod).

Resume: `git checkout v2/redesign && pnpm install && pnpm db:start && pnpm db:reset && LAUNCH_MODE=live pnpm dev`.

**When Gino says "seguí":** no questions, no review pause (he doesn't need to see it before it's finished). Checkout `v2/redesign`, read the plan file above and this section, and continue from "Next" item 1 through step 12 (PR → merge → prod → DB wipe). Autonomous rules: memories `autonomo-bloqueos-gino`, `feedback-no-parar-por-elegir`, `limpiar-db-tras-plan-grande`. Self-review in Chrome with screenshots replaces Gino's review. Final reply ends with the Impeccable lines (doctor sentence) only if doctor still reports issues.

**Impeccable doctor (2026-12-07):**
- `product-schema-legacy`: `apps/web/PRODUCT.md` lacks Positioning / Operating Context / Evidence on Hand / Product Principles. Fill them from Gino's confirmed answers (plan file "Decisiones de Gino"), run `impeccable init` only for what is still unknown.
- `hook-not-installed`: installing it was blocked for the agent (it edits `.claude/settings.local.json`). Gino: `! cd /mnt/hera/Proyectos/Goal_Planner && .claude/skills/impeccable/scripts/impeccable hooks on`.

_Last updated: 2026-12-07. The 2026-12-05 plan is done except what needs Gino (list below). The autonomous HANDOFF was removed: nothing left to do without these credentials._

## Done 2026-12-07 (autonomous session)
- PRs #51, #52, #53 (docs/config), F11 cutover: www.goalplanner.com.ar live, tag `v2.0`, signed-out smoke green.
- #54 mobile Calendar / Goals / Stats, light theme (CSS variables from `colors.js`), Manrope + JetBrains Mono; goal/stat logic shared in `@gp/core`.
- #55 Expo push: server sends to `kind=expo` subscriptions, app turns reminders on in Settings, a tapped reminder opens its day; `eas.json` (preview APK, production AAB).
- Native Google sign-in on Android, Play listing (`docs/play/listing.md`, screenshots, icon, feature graphic), app icon/splash, privacy policy mentions push.

## ❓ Gino
Order matters: 1–3 unblock the APK; after them, relaunch a session to run the EAS builds (or run the commands yourself).
1. **Expo access for EAS** (the agent was not allowed to create the token): expo.dev → org `pyrux-ar` → Access tokens → Add robot "goal-planner-eas", role Developer → create token → `~/Proyectos/gino-os/bin/bw-login grab expo.dev expo-goalplanner-token '<regex of the token>'` (or simply `cd apps/mobile && pnpm dlx eas-cli login`).
2. **EAS env** (publishable key is public but kept out of git): `cd apps/mobile && pnpm exec supabase projects api-keys --remote=igdditezfbqijdrvktpp` → `pnpm dlx eas-cli env:create --name EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY --value <sb_publishable_…> --environment preview --environment production --visibility plaintext`.
3. **FCM for Android push**: Firebase project on GCP `glass-chemist-516823-h7` → Android app `ar.com.goalplanner.app` → download `google-services.json` to `apps/mobile/` (+ `"googleServicesFile": "./google-services.json"` under `android` in app.json) → Firebase service account key (FCM v1) uploaded with `pnpm dlx eas-cli credentials` (Android → Push Notifications). Without it the APK works but reminders don't reach the phone.
4. **APK**: `cd apps/mobile && pnpm dlx eas-cli build --platform android --profile preview` (first run generates the keystore; say yes). The agent tried a local Gradle build instead but was not allowed to download a JDK/Android SDK.
5. **Google sign-in on Android**: `pnpm dlx eas-cli credentials` → Android → copy the SHA-1 → GCP `glass-chemist-516823-h7` → Credentials → OAuth client "Android", package `ar.com.goalplanner.app`, that SHA-1 (and later the Play App Signing SHA-1). Until then the Google button in the app returns an error; email login works.
6. Play Console account (US$25 one-time): Gino creates and pays it, then follows `docs/play/listing.md`.
- **Reminders cron in prod** (the agent was not allowed to write to the prod DB): run, from the repo root,
  `~/Proyectos/gino-os/bin/bw-login run supabase-goal-planner-db bash -c 'SUPABASE_DB_PASSWORD="$PW" pnpm exec supabase db query --remote --yes -f supabase/prod-cron.local.sql'` and then delete `supabase/prod-cron.local.sql` (gitignored; it holds the CRON_SECRET that is already in Vercel). Until then reminders and "X is done" pushes don't fire.
- First real sign-up in prod by hand (email code and Google).
- Vercel: `NEXT_PUBLIC_SUPABASE_URL` still targets Preview/Development too (harmless: Preview has no key). Unused legacy vars `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `NEXT_PUBLIC_GA_ID`, `NEXT_PUBLIC_APP_URL` can be deleted from the dashboard.

## Decisions 2026-12-05 (Gino, via gino-os bot)
1. **DB:** fresh DB. **Done by the bot on 2026-12-05 (Gino confirmed):**
   - Deleted `goal-planner-staging` (`fzyswfbbdblgkktugpea`). v1 was already gone.
   - Created the new prod project `goal-planner` (ref `igdditezfbqijdrvktpp`, sa-east-1, org `uukekzaibymygcttivfk`, free tier, 2/2 active with tanda).
   - The DB password is in Gino's Bitwarden, item `supabase-goal-planner-db`. Use it without seeing it: `~/Proyectos/gino-os/bin/bw-login run supabase-goal-planner-db bash -c 'SUPABASE_DB_PASSWORD="$PW" pnpm exec supabase <cmd> --remote'`.
   - Repo is linked (`supabase link`). All 11 migrations are applied (`db push --remote`, up to 20261205120000_payments).
   - **Config pushed 2026-12-05 (Gino-OS, from outside)** via the `remotes.production` override in config.jsonc: site URL www.goalplanner.com.ar + /auth/callback redirects, OTP 6, min password 8 + letters_digits, OAuth server on, MFA off, email frequency 60s (pooler and vector storage left at hosted values). **Custom SMTP done 2026-12-05:** Resend (team "pyrux", Google Pyrux login), domain goalplanner.com.ar verified (DNS records in Cloudflare via Domain Connect; Cloudflare = Gino's personal Gmail account), sender no-reply@goalplanner.com.ar, email_sent 30/h, templates pushed. SMTP tested (250).
   - **Google provider done 2026-12-05:** web client "Goal Planner web" (renamed from staging) in GCP `glass-chemist-516823-h7` (Pyrux Google account, `authuser=1`); redirect URI now `https://igdditezfbqijdrvktpp.supabase.co/auth/v1/callback`; new client secret; enabled in prod (authorize → Google account chooser OK, no real login tested). App side (Vercel `AUTH_GOOGLE` flag/env) still to do in the dev session.
   - **Supabase prod push** (both secrets are in Bitwarden, never in git; run from gino-os so bw-login unlocks): `G=~/Proyectos/gino-os/bin/bw-login; $G run resend-goalplanner-smtp bash -c 'export RESEND_SMTP_PASS="$PW"; '"$G"' run goalplanner-google-oauth-secret bash -c "cd ~/Proyectos/Goal_Planner && SUPABASE_AUTH_EXTERNAL_GOOGLE_SECRET=\"\$PW\" pnpm exec supabase config push --remote=igdditezfbqijdrvktpp --yes"'`
   - **There is no staging DB anymore**, and the free tier is full. All `staging` / Preview items below (F3/F7/F8 on staging) are obsolete. Previews and e2e run against local supabase. Never point Preview at prod with real data. Decide and note it.
   - Still to do for the cutover:
     - Vercel Production env with the new keys (pipe `supabase projects api-keys` into `vercel env add`, never print). Fix Preview too: it still has the deleted v1 keys.
     - CRON_SECRET in Vercel, plus `app_config.reminders_job_url` and `vault.create_secret(CRON_SECRET,'reminders_job_secret')` in prod.
     - LAUNCH_MODE=live only after the smoke test passes, then tag v2.0.
2. **Stores:** Google Play only. No Apple Developer for now, so no iOS builds, no TestFlight and no Apple sign-in. Keep the code iOS-ready.
3. **Payments off:** no RevenueCat; paywall disabled/hidden (`paywall_enabled` stays false). Keep the hooks clean for later.
4. **Build the rest:**
   - Native Google sign-in on Android (Google Cloud project `glass-chemist-516823-h7`, Expo org `pyrux-ar`, EAS project `884aac38-d1a9-4993-927a-3148e45c28d0`).
   - Expo push for reminders.
   - Calendar/goals/stats mobile screens.
   - Light theme and fonts.
   - EAS Android builds: preview APK and production AAB.
   Publish only after it all works on the PC (web, plus the Android emulator or an APK). Prepare the Play listing so Gino only pays and uploads: Spanish texts, screenshots, privacy policy URL and data safety answers.
5. **PR #51 docs:** the Apple ID now exists (Gino's personal Gmail), and there is no Apple Developer membership, by decision. Merge it when green.
- Deploy each green phase and never break prod. Never print or commit secrets.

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
- **F12 (Expo)**: everything that needs no accounts is done (PR #50, branch `v2/f12-app`; #46 was superseded because the rebased branch couldn't be force-pushed). See PLAN "Estado" F12 for the detail.
  - `apps/mobile`: Expo 58.1.1 + expo-router + NativeWind 4.2.7 (Tailwind 3.4.19; NativeWind 5 with Tailwind 4 is still RC). Auth (login, signup, 6-digit verify + resend, forgot/reset), onboarding, Today (day nav, checks, values, quick-add), Settings, offline queue + day cache. Texts from `apps/web/messages`.
  - Verified: typecheck, strict lint, Vitest (9), knip, Android Hermes bundle, and a Playwright smoke of the web export against local Supabase (login → today → check → quick-add → offline check queued and synced).
  - **Not tried on a real phone / Expo Go yet.** To try: create `apps/mobile/.env.local` with `EXPO_PUBLIC_SUPABASE_URL=http://<LAN IP>:54621` and `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<pnpm exec supabase status>`, then `pnpm --filter @gp/mobile start` and scan the QR. Seed user gino@dev.local / password123.
  - Web smoke locally: build with `pnpm --filter @gp/mobile export:web` (same env vars), serve `apps/mobile/.expo-export/web` with an SPA fallback and drive it with Playwright (script not committed; it is a few lines, see PR #50).
  - Next without accounts (not in the F12 plan, nice to have): light theme, Manrope/JetBrains fonts, calendar/goals/stats screens, item edit sheet, undo toasts.
  - **Waiting on Gino:** native Google/Apple sign-in (OAuth clients), Expo push (needs an Expo account/EAS project id), RevenueCat, EAS Build → TestFlight / Play internal testing, store listings, "today" widget (needs a dev build, not Expo Go).

## Resume
```bash
cd ~/Proyectos/Goal_Planner && git checkout main && git pull && git checkout v2/f12-app   # F12 (PR #50, if not merged yet)
pnpm install
pnpm db:start && pnpm db:reset   # local Supabase + seed on ports 546xx (tanda uses 543xx/544xx)
pnpm check && pnpm db:test
# WebKit e2e only runs in CI; locally:
cd apps/web && pnpm e2e --project desktop-ar --project pixel-auckland
```

## Waiting on Gino
- Supabase staging keys (or `supabase login`) for the F3 staging deploy.
- Accounts (bot, 2026-12-04): Expo org `pyrux-ar` (user `pyrux`, Google Pyrux login), project "Goal Planner" slug `goal-planner`, EAS project id `884aac38-d1a9-4993-927a-3148e45c28d0` → wire with `cd apps/mobile && npx eas-cli@latest init --id 884aac38-d1a9-4993-927a-3148e45c28d0` (sets `owner` + `extra.eas.projectId` in app.json). Google Cloud project "Goal Planner" id `glass-chemist-516823-h7` (org pyrux.com.ar), Auth Platform external, support/contact pyrux@pyrux.com.ar; OAuth Web client "Goal Planner web (staging)" id `642738555590-sj63qgit8gnf63csrg9u3qeafdagmqsk.apps.googleusercontent.com` (origins staging + www.goalplanner.com.ar, redirect https://fzyswfbbdblgkktugpea.supabase.co/auth/v1/callback); Supabase staging Auth → Providers → Google enabled with this client id + secret (saved 2026-12-04; site URL/redirects still come from the `config push` in Half-done 2). Pending: prod redirect when prod Supabase exists; iOS client (bundle ar.com.goalplanner.app) + Android client (needs EAS SHA-1). Apple: the Apple ID now exists (Gino's personal Gmail); no Apple Developer membership by decision (2026-12-05), so no iOS client for now. Play Console: Gino creates and pays it.
- Credentials:
  - ~~Google OAuth client.~~ done 2026-12-05
  - ~~Resend.~~ done 2026-12-05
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
