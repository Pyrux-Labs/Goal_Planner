# Goal Planner v2.0 — Plan

> **24/12/2026:** ya no existe staging (ni su base ni su dominio de pruebas). Lo que abajo hable de staging es historia: se prueba contra Supabase local y `main` es producción.

> Al aprobarse, este archivo se copia a `docs/PLAN-v2.md` en el repo y se actualiza al cierre de cada fase (estado, números de performance y desvíos).
> Investigado el 2026-12-01. Fuentes al final.

## Estado

| Fase | Estado | Notas |
|---|---|---|
| F0 | Hecha | Tag `v1.0` + rama `v1`. Baseline en `docs/perf/v1-baseline.md`. Snapshot del esquema v1 en `docs/v1/db-snapshot.sql`. Proyecto Supabase v1 (`jbfzvoxddrydtawekviz`) **borrado** el 2026-12-01; no había dumps locales (confirmado por Gino). Staging creado: `fzyswfbbdblgkktugpea` (sa-east-1). Prod **pendiente**: el free permite 2 proyectos activos por cuenta y `tanda` ocupa el otro (ver "Lo que necesito de Gino"). `staging.goalplanner.com.ar` → rama `staging`. Mockups aprobados: https://claude.ai/artifact/KWAxn2fhZiQWWDsuJBbJ9L |
| F1 | Hecha (PR #33) | Monorepo pnpm + Turborepo, CI, Dependabot, gitleaks, knip, Sentry (con DSN desde el 24/12), next-intl, temas, CSP con nonce, `LAUNCH_MODE`. |
| F2 | Hecha (PR #34) | Migraciones (`supabase/migrations`, 6 archivos): 20 tablas con uuid v7, RLS y grants explícitos (anon sin nada), funciones de dominio (`create/update/delete_item` con alcance este/siguientes/todos, `set_entry`/`complete_item`/`log_value` idempotentes, goals con borrado atómico, `undo`), auditoría por `action_id`, seed de dev con los flujos de Gino. `packages/db` con tipos generados (CI los compara). `packages/core`: expansión RRULE con zona (rrule-temporal 2.3 + temporal-polyfill 1.0.9), excepciones, rachas, esquemas Zod. Tests: 39 Vitest (medianoche AR, DST Madrid/NY, Auckland, 29/02, cambio de año, COUNT=9) y 63 pgTAP. EXPLAIN en `docs/perf/f2-range-query.md` (0,11 ms con 2 años y 30k ítems). Desvíos: `items_in_range` es SECURITY DEFINER (RLS impedía usar el índice GiST por `&&`); `series_end` de reglas COUNT lo calcula `@gp/core` y lo pasa quien llama. |
| F3 | Hecha (PR #35) | Auth con un solo cliente SSR (cookies), proxy que refresca sesión y manda a `/login?next=` (nunca "datos vacíos"), modal de sesión vencida (`onAuthStateChange`). Email + contraseña con código OTP (templates propios en `supabase/templates`), recuperar contraseña con código, Google/Apple detrás de `AUTH_GOOGLE`/`AUTH_APPLE` (apagados hasta tener credenciales). Callback OAuth que verifica el intercambio y el perfil. Onboarding (usuario, zona, semana), Ajustes (perfil, foto 256 px WebP en Storage con RLS, tema, idioma, descanso, privacidad, export JSON paginado + .ics, cerrar sesión, borrar cuenta con `delete_account()`). Legales ES/EN (Ley 25.326, Pyrux). Sin Google Analytics. Tests: e2e de registro, login, sesión vencida, reset y borrado + axe; pgTAP de Storage y borrado. CI e2e levanta Supabase local. **Falta para staging:** keys del proyecto de staging en Vercel y templates/SMTP (Resend) en el dashboard. |
| F4 | Hecha (PR #36) | Vista Hoy (tira de semana con progreso, carta del día con hábitos y agenda, checks optimistas que mandan el estado explícito, carga de valores), carga rápida con parser local es/en (`@gp/core/quick-add`, 118 frases, chrono solo para fechas y cargado recién al abrir el sheet) y vista previa editable, editor completo (presets de repetición ⇄ RRULE en `@gp/core/repeat`, RRULE personalizada, alcance este / siguientes / todos con COUNT restante, recordatorio por defecto 1 h), Goals con meta medible (hábito con valor) o progreso por cumplimiento, estados vacío / carga / error con reintentar. Colores de goal como tokens de paleta. Tests: unit (parser, presets, agenda, formulario con alcances, progreso) + e2e de quick add, doble tilde, CRUD de evento, recurrente con "solo este" y "siguientes", hábito medible + goal, axe. |
| F5 | Hecha (PR #37) | `/calendar`:
- Vista mes: 6 semanas con datos de los meses vecinos, grilla ARIA con foco itinerante (flechas, Home/End, Enter abre el día); en mobile solo puntos.
- Vista semana (desktop/tablet): grilla de cuartos de hora, carriles para superpuestos, fila de hábitos y todo el día, línea de "ahora".
- Arrastrar o Alt + flechas para mover, con diálogo de alcance para recurrentes (`movePlan`: "todos" corre la serie y sus BYDAY con `shiftByDay`, "siguientes" conserva el COUNT restante), update optimista con rollback y toast.
- Swipe entre días en Hoy (motion). Atajos N / T / ⌘K, Esc nativo de los dialogs. Prefetch del rango vecino.
- Tests: unit (layout de mes y carriles, movePlan, shiftByDay) y e2e (grilla por teclado + axe, drag a otro día y hora, Alt+flechas, recurrente con "solo este", atajos, swipe).
- **Lighthouse en el PR queda para F12** (no hay Lighthouse CI todavía). |
| F6 | Hecha (PR #38) | `/stats`:
- Un solo cálculo, `periodStats` en `@gp/core`: cumplimiento sobre lo vencido (un hoy pendiente nunca cuenta en contra), por día de la semana con mejor día, serie diaria y por ítem con rachas que cruzan el mes (historia de 90 días). Goals usa el mismo cálculo.
- Gráfico SVG de hábitos medibles con la meta.
- Anual: heatmap de 12 meses y tendencia por mes, detrás de `has_entitlement('annual_stats')` consultado en el server (con `paywall_enabled=false` queda abierto).
- Las agregaciones corren en TS sobre `items_in_range`, no en SQL, así que no hay EXPLAIN nuevo: el costo es el de la agenda, ya paginada.
- Tests: unit con un dataset fijo; e2e de tildar → stats del mes con racha y axe. |
| F7 | Hecha (PR #39) | Recordatorios, push, PWA, offline, .ics:
- **PWA**: manifest, íconos PNG (192, 512 y maskable) generados del SVG, apple-icon y service worker de Serwist (`@serwist/turbopack`: el SW se arma con esbuild-wasm en un route handler, `/serwist/sw.js`, fuente en `worker/sw.ts` con su propio tsconfig). CSP con `worker-src` y `manifest-src`.
- **Recordatorios**:
  - `nextFire` y `outsideQuietHours` en core, testeados con DST de Madrid, Nueva York y Auckland.
  - `reminder_jobs` guarda el próximo disparo. `/api/jobs/reminders` (Bearer `CRON_SECRET`) reclama con lock (`for update skip locked`), manda el push, registra en `notifications` y re-materializa.
  - Cambiar el ítem o sus excepciones borra sus jobs (trigger).
  - `pg_cron` llama al job cada minuto vía `pg_net`: URL en `app_config.reminders_job_url`, secreto en Vault `reminders_job_secret`; sin config no hace nada.
- **Push**: VAPID con permiso en dos pasos (explicación propia → prompt del navegador), botón de prueba, guía de iOS "Agregar a inicio" y borrado de suscripciones 404/410.
- **Offline**:
  - Navegaciones NetworkFirst (4 s) en cache `pages`, con 14 días precalentados desde el layout.
  - Un redirect a `/login` no se cachea y vacía el cache.
  - Cola de tildes y valores en IndexedDB (una op por ocurrencia), que se sincroniza en `/api/sync` con `idempotency_keys`. Página `/~offline`.
- **Feed .ics** por usuario: token de 32 bytes que solo se guarda hasheado, se muestra una vez y se puede rotar o revocar. Botón "Agregar a Google".
- **Fix (bug real)**: las ocurrencias cuya hora local no existe por DST (02:30 el día del cambio) desaparecían. Ahora la expansión se hace en hora de pared y se corre a 03:30 (RFC 5545).
- **Fix**: el export JSON/ICS no paginaba items ni excepciones (`readAll` compartido).
- **Tests**:
  - unit de `fire_at`, DST, horario de descanso y filas;
  - pgTAP de jobs, locks, invalidación, cron, feeds y grants de `service_role`;
  - e2e de manifest, íconos, SW, tilde offline → sync, días precalentados offline, página offline, job con secreto y feed con revocación.
- **Pendiente con Gino**: la prueba real de push en Android Chrome y en la PWA de iOS (ver TODO). |
| F8 | Hecha (PR #40) | API REST, MCP y conexiones de IA:
- **Una sola lista de operaciones** (`lib/api/operations.ts`, esquemas Zod): la usan las rutas REST, las tools MCP y el OpenAPI 3.1 (`/api/v1/openapi.json`, docs con Scalar en `/docs/api`).
- **DB**: `api_call()` (solo `service_role`) fija claims y actor, hace `set local role authenticated` (RLS de verdad) y en modo `read` rechaza escrituras en SQL. Auditoría por actor (`token` / `oauth`) → historial por conexión con deshacer. `rate_limit_take` (bucket en Postgres), tokens personales hasheados (máx. 20), `upsert_ai_connection`, `connection_history`, limpieza diaria con pg_cron.
- **REST** `/api/v1`: agenda, search, goals, items (crear con texto libre o estructurado, editar con alcance, mover, borrar), entries (completar, valor), undo. `Idempotency-Key` (misma clave + mismo cuerpo → misma respuesta con `Idempotent-Replayed`; otro cuerpo → 422), 429 con `Retry-After` (`API_RATE_LIMIT_PER_MINUTE`, 120 por defecto), errores `{error:{code,message,issues}}`.
- **MCP** `/mcp` con `@modelcontextprotocol/server` 2.4 (spec 2026-07-28 + fallback stateless 2025): 12 tools; las de escritura ni aparecen para conexiones de solo lectura. Protected Resource Metadata en `/.well-known/oauth-protected-resource[/mcp]` → OAuth Server de Supabase (DCR habilitado en `config.jsonc`). Acepta tokens `gp_…` como Bearer.
- **UI**: `/settings/connections` (IAs con acceso / revocar / reactivar, tokens con alta que muestra el valor una vez, historial con deshacer), `/oauth/consent` (solo leer o leer y escribir), guía `/docs/connect` (Claude, ChatGPT, Gemini CLI, Claude Code, Cursor, curl para Gino OS).
- **Tests**: pgTAP 060 (14: permisos, read-only, RLS entre usuarios, auditoría, rate limit, límite de tokens); e2e de REST (401, idempotencia, 403 de solo lectura, 400 con issues, undo, contrato OpenAPI), 429, MCP con token y flujo OAuth completo (DCR → consentimiento → canje PKCE → MCP de solo lectura → revocar → 401) + axe.
- **Desvíos**: el flujo OAuth se prueba directo con Playwright contra el OAuth Server local, no con MCP Inspector. La regla WAF de Vercel queda para F11 (cuando haya prod).
- **Pendiente con Gino**: habilitar el OAuth Server en staging y aplicar la migración `20261203120000_api.sql` (ver TODO). |
| F9 | Hecha (PR #41) | Social:
- **DB** (`20261204120000_social.sql`): helpers `blocked_between`, `are_friends`, `item_people`, `can_view_item`, todos SECURITY DEFINER; funciones `search_profiles` (por prefijo de username), `list_friends`, `send_friend_request` (si el otro ya había pedido, acepta), `respond_friend_request`, `remove_friend`, `block_user` (corta amistad, membresías compartidas y kudos), `profile_card`, `invite_preview` / `accept_invite` (links de 10 usos y 14 días, token hasheado), `share_item` (solo a amigos), `item_people_list` y `friend_feed`. Los perfiles ajenos nunca exponen zona, horario de descanso ni email. Kudos con policy `can_kudos` (solo sobre actividad visible, a quien la hizo, nunca a uno mismo). Sin inserts directos en `item_members`.
- **Avisos sociales**: trigger en `entries` → `social_pushes` (único por persona, hábito y día; respeta `notify`; nada para días viejos). El job de cada minuto (`/api/jobs/reminders`) los manda; en horario de descanso o con más de 2 h quedan solo en la bandeja.
- **Visibilidad**: privado / amigos / solo los que lo comparten, en el editor (por defecto la del perfil). Compartir convierte "privado" en "miembros".
- **UI**: pestaña Amigos (Ajustes pasa a un ícono arriba en el teléfono) con solicitudes, actividad con kudos, búsqueda, link de invitación, amigos, compartidos y bloqueados; perfil `/u/[username]`; `/invite/[token]`; `/items/[id]/people` con ranking de 30 días (cumplimiento y racha), racha grupal, sumar amigos, link, avisos on/off y salir. Los miembros que abren un ítem ajeno van a la página de personas.
- **Tests**: pgTAP 070 (26: amigo, no amigo, bloqueado en las dos direcciones, ex miembro, kudos, invitaciones, avisos); unit de `groupStats`; e2e con 2 usuarios (solicitud → aceptar → compartir → ranking → feed → kudos → bloqueo oculta todo) e invitación por link + axe.
- **Fix de test**: el e2e semanal de ítems era flaky con carga (la pestaña Hoy oculta tarda en revalidar).
- **Pendiente con Gino**: aplicar la migración en staging (ver TODO). |
| F10 | Hecha (PR #42) | Pagos armados y apagados (`paywall_enabled = false`):
- **DB** (`20261205120000_payments.sql`): `record_purchase` (solo `service_role`), idempotente por `(provider, provider_ref)` y monótona (pendiente → pagado → reintegrado: un webhook repetido o desordenado nunca deshace un pago ni un reintegro, y una referencia nunca cambia de cuenta). Precio en `app_config.prices` (US$2 / ARS 2500), editable sin deploy.
- **Mercado Pago** (Checkout Pro con `fetch`, sin SDK): preferencia con `external_reference = user|producto`. Webhook `/api/webhooks/mercadopago`: verifica `x-signature` (HMAC del manifest `id;request-id;ts`, con tolerancia de tiempo) y después **le pregunta a la API de MP** el estado real del pago (el cuerpo de la notificación no se cree).
- **Polar**: checkout con `external_customer_id` + metadata. Webhook `/api/webhooks/polar` con firma Standard Webhooks; `order.paid` acredita, `order.refunded` revoca.
- Nada se acredita en el cliente ni en el redirect de vuelta: solo el webhook. Restaurar = iniciar sesión (la compra va atada a la cuenta).
- **UI**: paywall en "Año completo" de Estadísticas (precio, botón por proveedor configurado, "confirmando el pago" al volver, error) y sección Compras en Ajustes. Cada proveedor aparece solo si tiene credenciales.
- **Tests**: pgTAP 080 (13: el cliente no puede insertar ni llamar `record_purchase`, flag, pendiente/pagado/replay/reintegro/cambio de cuenta); unit de las dos firmas; e2e de webhooks firmados (Polar con replay y reintegro, MP contra un mock de su API, un pago rechazado que se ignora, webhooks falsificados → 401).
- **Activación** (cuando Gino avise): Vercel Pro, credenciales de producción (`MP_ACCESS_TOKEN`, `MP_WEBHOOK_SECRET`, `POLAR_ACCESS_TOKEN`, `POLAR_WEBHOOK_SECRET`, `POLAR_PRODUCT_ID`, `POLAR_API_URL=https://api.polar.sh`), webhooks apuntando a `/api/webhooks/*` y `update app_config set value = 'true' where key = 'paywall_enabled'`. |
| F11 | **Hecho 2026-12-07: prod live (tag `v2.0`)**. Supabase prod `igdditezfbqijdrvktpp` (sin staging: free tier lleno). Vercel Production con las claves nuevas, VAPID, CRON_SECRET y `AUTH_GOOGLE`; Preview sin clave de Supabase (nunca apunta a prod; los previews se prueban con el e2e de CI contra Supabase local). Smoke sin sesión verde contra prod. Pendiente de Gino: SQL de cron/vault (recordatorios) y el primer alta manual. Pre-corte (PR #43): | - **Landing** en `/` para quien no tiene sesión (rewrite del proxy a `/welcome`, la URL queda en `/`), con capturas reales del seed generadas por `apps/web/scripts/screenshots.mjs`. Los ejemplos de carga rápida que muestra están fijados en los tests del parser.
- **README** para reclutadores: GIF (`scripts/demo-gif.mjs`), diagrama de arquitectura, decisiones, calidad y cómo correrlo. Nuevo `apps/web/.env.example`.
- **Auditoría** (`docs/perf/f11-audit.md`): axe WCAG 2.2 AA en todas las pantallas clave en los dos temas (`e2e/a11y.spec.ts`). Arreglados: regiones scrolleables sin foco (grilla de semana, bloques de código), encabezados de la semana pisados a 360 px y el logo partido en el header de escritorio. Lighthouse mobile 99–100 en la app; la landing da 93 (LCP 3,2 s contra 26,5 s en v1, peso 381 KiB contra 5 MB). Llegar a ≥95 requiere achicar el JS compartido (follow-up).
- **Perf de la landing** (PR #45): Sentry cliente con `import()` solo si hay DSN y mensajes de next-intl por grupo de rutas (`components/client-messages.tsx`). Lighthouse mobile 93 → 95–96.
- **Falta (Gino)**: proyecto Supabase de prod, migraciones, `LAUNCH_MODE=live` en prod, smoke e2e contra prod y tag `v2.0`. Checklist en TODO.md. |
| F12 | **App lista salvo builds (2026-12-07)**: Hoy, Calendario, Goals, Estadísticas, Ajustes; tema claro/oscuro y fuentes; push por Expo (server + app); login nativo con Google (Android); `eas.json`; ficha de Play en `docs/play/`. Falta lo que pide cuentas de Gino (TODO "❓ Gino"): token de EAS, FCM, cliente OAuth Android, Play Console. iOS: código listo, sin builds (no hay Apple Developer). | - `apps/mobile`: Expo SDK 58.1.1 + expo-router, React 19.3.0 / RN 0.88.1 (las que fija Expo 58; la web sigue en React 19.3.1).
- **Estilos con NativeWind** (decisión de Gino, 04/12): `nativewind` 4.2.7 es la última estable y pide Tailwind 3, así que mobile fija `tailwindcss` 3.4.19 (la web sigue en Tailwind 4). La 5.0 (Tailwind 4) está en RC. Paleta única en `apps/mobile/colors.js` (la usan `tailwind.config.js` y la barra de tabs).
- Reusa `@gp/core` (`buildAgenda`, movido desde la web en PR #49; `authErrorKey`; `parseQuickAdd`; `profilePatch`) y `@gp/db`. Los textos son los mismos `apps/web/messages/*.json` vía `use-intl` (locale del dispositivo, es por defecto).
- Pantallas: login, signup, verificación con código de 6 dígitos (+ reenviar), recuperar y nueva contraseña, onboarding (usuario), Hoy (navegación por día, hábitos y agenda, checks y valores con UI optimista, quick-add) y Ajustes (perfil, cerrar sesión).
- Offline: cola en AsyncStorage con el mismo modelo que la web (una op por ocurrencia, gana la última) y último día visto en caché; se sincroniza al cargar un día. Sin effects: sesión con `useSyncExternalStore`, datos con `use()` + Suspense + transiciones.
- Calidad: typecheck, lint estricto y Vitest (cola y `applyOps`) en turbo; `pnpm --filter @gp/mobile export:check` bundlea Android (Hermes).
- `api-client` no existe: la app usa supabase-js + funciones de dominio, igual que la web.
- `updates.enabled = false` hasta configurar EAS Update. Solo tema oscuro por ahora. |
| F13 | **Rediseño web (2026-12-08, rama `v2/redesign`)**. F12 (Android) en pausa: mobile solo compila. | Por qué: Gino vio la v2 en prod como "app genérica hecha con IA".
- **Sistema de diseño** (`apps/web/DESIGN.md`, `PRODUCT.md`): concepto "cielo del año", fondo Pyrux (estrellas + nebulosa), ember solo para lo principal, Unbounded + Manrope (sin mono), radios por jerarquía, lucide. ESLint bloquea radios arbitrarios, hex en `className` y `max-w-xl` en la app; `impeccable detect` en CI (regla `radial-halo` ignorada por la nebulosa de marca).
- **Shell**: sidebar expandible con tooltips (cookie), barra inferior + FAB en el celu, idioma ES/EN en todos lados (landing, auth, onboarding, sidebar, footer).
- **Pantallas**: Hoy en 3 zonas, objetivos con íconos (45 curados, sugeridos por el título), editor en 2 columnas, calendario (sin semana fantasma de otro mes), stats con el cielo del año, quick-add con un solo campo de texto y chips.
- **Hábitos medibles eliminados** (migración `20261208120000_redesign.sql`): sin valor/unidad/meta, sin `log_value`, progreso del goal solo por cumplimiento.
- **Onboarding en 5 pasos** (`/onboarding/[step]`, `profiles.onboarded_at`): bienvenida, perfil (obligatorio), objetivo y hábitos (salteables), listo.
- **Auth**: Google con Google Identity Services + `signInWithIdToken` (sin pasar por el dominio de Supabase; `NEXT_PUBLIC_GOOGLE_CLIENT_ID` + `AUTH_GOOGLE`), Apple visible y deshabilitado ("Próximamente"), pantallas en 2 columnas con el cielo.
- **Landing nueva** con capturas reales por idioma (`scripts/screenshots.mjs` → `public/landing/{es,en}`) y footer compartido "Hecho por Pyrux".
- Bugs de raíz: hidratación del toggle de tema (ahora por CSS), logo invisible en el celu (ids de gradiente únicos), 404 del primer login cubierto por `e2e/first-run.spec.ts` (no se reprodujo local; el flujo de Google por redirect que lo rodeaba ya no existe).
- Tests: paridad de mensajes es/en, e2e `first-run` y `layout`, specs adaptadas; pgTAP 030 sin medibles. |

## Contexto

La v1 (Next 16.2 + Supabase) se hizo con IA y tiene problemas de base. El esquema, las RPC y la RLS están fuera del repo. No hay tests ni CI. Se pre-generan logs día por día, hay borrados de 7 a 9 llamadas sueltas desde el navegador, todo se fetchea en el cliente y la accesibilidad está rota. El objetivo de la v2 es un planner con calidad "tipo Apple" que sirva de proyecto de CV y además sea el calendario real de Gino, manejado por Gino OS vía MCP. La base arranca de cero: no hay usuarios reales.

## Decisiones tomadas con Gino (preguntas respondidas)

| Tema | Decisión |
|---|---|
| Base v1 | Se borra ya, sin mostrar la lista antes: aprobar este plan cuenta como el OK. La v1 baja y el dominio muestra "v2 en camino". |
| Backups | Se borran sin mostrarlos antes. Se buscan dumps locales y se borran solo los que sean claramente de Goal Planner. |
| Nativa | Expo + monorepo pnpm desde la fase 1. |
| Hosting | Gratis (Vercel Hobby). Los pagos quedan armados en modo test detrás de un flag apagado. Cuando Gino avisa: se pasa a Vercel Pro y se prende el flag. |
| Pagos web | Mercado Pago (AR) + Polar (internacional, merchant of record). |
| Paywall | Las estadísticas **anuales** son pagas (US$2, de por vida). Las mensuales son gratis. |
| Social | Círculos chicos. Hábitos y tareas compartidas con miembros, ranking y racha grupal dentro del ítem, kudos y feed de amigos. Todo privado por defecto. |
| Lenguaje natural | Sin gastar plata. Las IAs de cada usuario usan MCP y la API. Dentro de la app hay una caja de carga rápida con parser propio y gratis (es/en). |
| Diseño | Checkpoint visual: mockups antes de codear la UI (primer paso tras aprobar el plan). |
| Login | Email + contraseña, Google y Apple. |
| Offline | Leer lo cacheado y tildar o cargar valores con una cola que se sincroniza después. Crear y editar requiere conexión. |
| Gino OS | Solo se deja el MCP listo y documentado. La conexión se hace en otra sesión. |
| Dominio durante el desarrollo | Prod muestra "Goal Planner 2.0, próximamente". Las fases se deployan a `staging.goalplanner.com.ar`. |
| Vistas | Mes y semana. En mobile, la vista principal es **la carta de un solo día** de la vista semana, y se pasa de día con un swipe. Arrastrar para mover o cambiar la duración. Atajos de teclado y ⌘K. |
| Avisos sociales | Un push por cada hábito compartido que un compañero cumple. Máximo 1 por hábito por día, nunca en horario de descanso y se puede apagar. |
| Goals | Rango libre de fechas y, opcionalmente, una meta medible ligada a un hábito (por ejemplo, "bajar a 85 kg"). |
| Responsable legal | Pyrux. |
| Recordatorio por defecto | 1 hora antes, solo para lo que tiene hora. Después se cambia por ítem. |

## Informe v1 (auditoría)

**Datos y bugs**
- Los logs se pre-generan día por día en las RPC de crear y editar. PostgREST corta en 1000 filas sin dar error (`goal-data-utils.ts:139`, `use-analytics-data.ts:227`), así que el progreso y las estadísticas quedan mal en cuanto hay pocas tareas anuales.
- Los borrados no son atómicos. `deleteGoalWithRelatedData` hace de 7 a 9 llamadas (`goal-service.ts:322`), `deleteTask*` y `deleteHabit*` ignoran errores, y "conservar logs pasados" no puede funcionar. `deleted_at` existe pero nunca se usa: todo es borrado físico.
- El callback de OAuth no chequea nada (`auth/callback/route.ts:44`). Si falla el insert, queda un usuario sin fila en `users`.
- Fechas:
  - `new Date('YYYY-MM-DD')` se interpreta en UTC (`goal-data-utils.ts:270`), así que una meta del 01/01 cuenta para el año anterior.
  - `toISOString().slice(0,10)` marca "hoy" como mañana después de las 21 (`productive-days.tsx:81`).
  - El "hoy" del cliente y el `CURRENT_DATE` del server (en UTC) no coinciden cerca de la medianoche.
- Tildar:
  - Se manda `!completed` desde el estado viejo, sin update optimista ni rollback.
  - El guard contra doble click es por instancia.
  - El refetch se descarta si hay otro en curso, así que el siguiente click deshace el cambio.
  - No hay AbortController: una respuesta vieja puede pisar una nueva.
- Los errores se ven como vacíos. El calendario muestra `[]` y nunca reintenta, y hay errores que se descartan en todos lados. La sesión vencida aparece como "no tenés goals" porque no hay `onAuthStateChange` global.
- Hay 2 números de progreso distintos para el mismo goal: la página de goals y la de stats no coinciden.
- El mes del calendario trae los 3 meses, pero los días del mes vecino aparecen vacíos. La semana analítica ignora el mes elegido.

**Seguridad**
- No se encontraron secretos en el historial de git: nunca se subió un `.env`.
- El project ref de Supabase está hardcodeado 3 veces. Riesgo bajo.
- Toda la seguridad depende de una RLS que no está en el repo y no se puede auditar. Las RPC reciben `p_task_id` sin verificar al dueño, y `delete_own_account` no borra el Storage.
- Hay 2 clientes de auth con 2 stores de sesión (cookie y localStorage).
- No hay CSP ni headers de seguridad. Google Analytics carga sin consentimiento.
- `.gitignore` no cubre `.env.production` ni `.env.development`.
- **El repo es público** (Pyrux-Labs/Goal_Planner): hay que extremar el escaneo de secretos.
- Encontrado al sacar el snapshot (F0): `create_task_with_repeat_days`, `create_habit_with_repeat_days` y los `update_*` son `SECURITY DEFINER` (saltean RLS) y **no verifican que `p_goal_id` sea del usuario**: se podían colgar tareas de un goal ajeno. La RLS estaba activa en las 8 tablas con políticas por `auth.uid()`.

**Deuda y UI**
- No hay tests, CI ni Dependabot.
- `next`, `@supabase/*` están en `latest`, y `eslint-config-next` está en 15.3.1 mientras Next va por 16.2.
- Hay dependencias sin usar: Radix, cva, next-themes y tailwindcss-animate. `test_logs.mjs` usa `dotenv`, que no está declarado.
- 18 fetches con `useEffect`, sin cancelación. Todas las páginas son client components.
- Accesibilidad:
  - Ningún modal tiene `role="dialog"` ni focus trap.
  - Hay divs y spans clickeables sin soporte de teclado.
  - Los labels no están asociados a sus inputs (hay 1 solo `htmlFor` en todo el repo).
  - `lang="en"` fijo, y todo el texto está hardcodeado en inglés.
- Hay 4 implementaciones de modal y los colores están duplicados entre Tailwind y CSS. Las fuentes se cargan con `@import` de Google en vez de `next/font`, y `metadataBase` apunta a la URL de preview.
- El README está desactualizado ("Next 15", "Node 18+").

## Stack v2 y versiones (verificadas en npm el 2026-12-01)

Regla: **última estable de todo**. Si dos paquetes son incompatibles, se fija la última versión compatible y se documenta acá.

- Runtime: Node 26 LTS, pnpm 12.21 (store en `/mnt/hera/dev/pnpm`), Turborepo.
- Framework: `next` 16.4.6, `react`/`react-dom` 19.3.1, React Compiler 1.0, `eslint-config-next` 16.4.6.
- TypeScript:
  - `typescript` **6.0.3** como dependencia principal, porque `typescript-eslint` 8.74 exige TS <6.1.
  - `typescript@7.0.2` (el compilador nativo) como alias `tsc7` para el typecheck rápido en CI.
  - Cuando `typescript-eslint` soporte TS 7, se unifica.
  - Config `strict` + `noUncheckedIndexedAccess` + `exactOptionalPropertyTypes`.
- UI:
  - `tailwindcss` 4.3.5 (config por CSS `@theme`).
  - `motion` 14.14 (ex Framer Motion).
  - Radix primitives (dialog, dropdown, popover, etc.), `lucide-react` 1.84, `cva`, `tailwind-merge` 3.7.
  - `next-themes` 0.4.6, ahora usado de verdad.
- Datos y validación: `@supabase/supabase-js` 2.120, `@supabase/ssr` 0.12.7, CLI `supabase` 3.4, `zod` 4.6.7.
- Fechas y recurrencia: `rrule-temporal` 2.3 (RRULE RFC 5545 sobre Temporal, con zonas horarias correctas), `temporal-polyfill` donde haga falta, `@date-fns/tz` 1.5.
- Funcionalidades:
  - Carga rápida: `chrono-node` 2.10 (es/en) + reglas propias.
  - Idiomas: `next-intl` 4.16.
  - PWA: `serwist` / `@serwist/next` 9.6. Push: `web-push` 4.0.
  - Feed .ics: `ical-generator` 11.
- API e IA: `mcp-handler` 2.4 + `@modelcontextprotocol/sdk` 1.32. OpenAPI con `@asteasolutions/zod-to-openapi` 9.1 y docs con Scalar.
- Calidad:
  - Tests: `vitest` 5.1, `@playwright/test` 1.65, pgTAP + basejump test helpers.
  - Observabilidad: `@sentry/nextjs` 11.21. Limpieza de código muerto: `knip`.
- Nativa (F11): Expo SDK 58 (React Native 0.88), expo-router, EAS Build y RevenueCat.

## Arquitectura v2

```
apps/web        Next 16 (App Router, Server Components + Server Actions)
apps/mobile     Expo (F11)
packages/core   tipos de dominio, esquemas Zod, motor de recurrencia, parser de carga rápida, i18n compartido
packages/db     tipos generados (supabase gen types) + cliente tipado
packages/api-client  cliente de la API REST (lo usan mobile y los tests)
supabase/       config.toml, migrations/, tests/ (pgTAP), seed.sql
```

- **Lectura**: Server Components con el cliente de servidor y el usuario de `getClaims()`. Se cachea con `"use cache"` y tags por usuario cuando corresponde.
- **Escritura**: Server Actions validadas con Zod, que llaman a **funciones de Postgres** (una por operación de dominio, en una sola transacción y con RLS activa). La lógica que tiene que ser atómica vive en SQL y la reutilizan la web, la API y el MCP.
- **Interactividad**: `useOptimistic` + `useTransition` para tildar, sin useEffect para fetchear. Las mutaciones son idempotentes: un upsert por `(item, usuario, ocurrencia)` que fija un estado explícito (`done` o `undone`), nunca un toggle.
- **API y MCP**: corren en `apps/web` (`/api/v1/*`, `/mcp`). Se autentican con un JWT de OAuth (Supabase OAuth 2.1 Server, verificado con JWKS) o con un token personal (hasheado). En los dos casos las consultas van por una conexión Postgres (Supavisor, modo transacción) con `set local role authenticated` + `request.jwt.claims`, así que **la misma RLS protege todo**.
- **Auditoría y deshacer**: un trigger genérico registra antes y después, el actor (usuario, token o cliente OAuth) y la idempotency-key. Deshacer es una función que revierte una entrada si nadie la pisó después.

### Modelo de datos (resumen)

Todas las tablas tienen IDs `uuid` (v7 para que tengan orden), RLS activa y grants explícitos: es el nuevo default de Supabase desde el 30/10/2026. Hay índices en todas las FK y en las columnas que se filtran.

- `profiles`: username citext único, nombre, avatar, `timezone`, `locale`, `week_start`, horario de descanso, privacidad por defecto.
- `goals`: rango de fechas, color, categoría y meta opcional (`metric_item_id`, `target_value`, `direction`).
- `items`: tabla unificada `kind ∈ {task, habit, event}`.
  - Campos: título, notas, lugar, `all_day`, `dtstart` local + `tzid`, duración, `rrule` (texto RFC 5545), `measure` (`check` o `value`, más unidad y objetivo diario), `visibility`, `deleted_at`.
  - Se guarda la serie, no las ocurrencias.
- `item_exceptions`: ocurrencias canceladas o movidas, con un override por ocurrencia. Soporta "este / este y los siguientes / todos". "Este y los siguientes" parte la serie con `UNTIL`.
- `entries`: lo completado y lo medido. `(item_id, user_id, occurrence_date)` único, estado y `value numeric`. Es lo único que crece con el uso.
- `reminders`: offset por ítem, más `reminder_jobs` con el próximo disparo materializado (`fire_at`).
- `push_subscriptions` (web push y token de Expo) y `notifications` (bandeja interna).
- Social: `friendships`, `blocks`, `invites` (token de link), `item_members` (rol y aviso on/off), `reactions` (kudos).
- IA: `personal_tokens` (hash, scopes, `last_used`), `ai_connections` (client_id OAuth, nivel de acceso, revocada), `audit_log`, `idempotency_keys`, `rate_limits`.
- Pagos: `purchases` y la vista `entitlements`. `app_config` (por ejemplo `paywall_enabled`) se puede cambiar sin deployar.

Las ocurrencias se calculan en `packages/core` (rango → expansión RRULE + excepciones + entries) tanto en el server como en el cliente. Las estadísticas comparan las ocurrencias esperadas del período con las entries reales.

### Recordatorios y push (sin costo)

`pg_cron` corre cada minuto y hace `pg_net` POST a `/api/jobs/reminders` en Vercel, con un secreto guardado en Vault. Esa ruta toma los `reminder_jobs` vencidos, envía web push (VAPID) o push de Expo, recalcula el próximo `fire_at` con el motor RRULE y respeta el horario de descanso.

- Vercel Schedules en Hobby tiene un jitter de 15 minutos y Cron Jobs corre una vez por día, así que **no sirven** para "1 hora antes".
- En iOS el push web funciona solo con la PWA instalada (iOS 16.4 o posterior). Si el usuario lo rechaza, iOS no vuelve a preguntar, así que se pide permiso con una pantalla previa propia.

### Google Calendar (solo exportar)

- Un feed `.ics` por usuario con URL secreta y revocable. Funciona con Google, Apple y Outlook, aunque Google lo refresca cada varias horas.
- Un botón "Agregar a Google" por evento (link template, instantáneo).
- Sin escritura vía API de Google, para evitar la verificación de scopes sensibles. Si después se quiere sync instantáneo, va como fase aparte.

## Fases

Cada fase:
- Rama `v2/fN-nombre` → PR a `main` con deploy de preview (base de staging).
- Merge con CI en verde: typecheck, lint, unit, pgTAP, build, e2e y migraciones contra Supabase local.
- Deploy a staging. Producción sigue con "próximamente" mediante `LAUNCH_MODE=soon` en el proxy.
- En el PR van los números de performance (Lighthouse y EXPLAIN) y se actualizan `docs/PLAN-v2.md` y `CLAUDE.md`.

**Paradas planificadas**:
1. El checkpoint de diseño (F0).
2. Cuando hace falta una cuenta o una credencial que solo Gino puede crear. Mientras tanto se sigue con stubs y no se frena el resto.
3. Usage ≥90%, con el protocolo de cierre.

### F0 — Congelar v1, medir, limpiar y diseñar
- Tag `v1.0` + rama `v1` desde `main` (d0fbba9). No se tocan `Alpha_1.0` ni `goal_planner_alpha`.
- **Baseline v1 antes de bajarla**:
  - Lighthouse mobile y desktop de landing, calendar y stats.
  - Web Vitals.
  - `EXPLAIN ANALYZE` de `get_user_events_current_month` y de las queries de stats.
  - Todo queda en `docs/perf/v1-baseline.md`.
- Borrado:
  - El proyecto Supabase de la v1 completo (base, usuarios de auth, bucket `profile_pictures`, edge function de mails).
  - Los dumps locales de Goal Planner que haya en `/mnt/hera`, `/mnt/hestia/Backup` y `~` (se buscan, se verifica el contenido y se borran con `rm` puntual, nunca `rsync --delete` fuera de Backup).
  - Se registra qué se borró en el PR.
- Se crean 2 proyectos Supabase (región `sa-east-1`): **staging** y **prod**. Dev y CI usan Supabase local (Docker).
- En `main`, la página "Goal Planner 2.0 — próximamente". Se configura `staging.goalplanner.com.ar`.
- Se instala la skill `frontend-design` de Anthropic.
- Mockups de 5 pantallas en un Artifact:
  - calendario mes y semana (desktop),
  - carta de día con swipe (mobile),
  - detalle de un hábito medible con su gráfico,
  - creación con carga rápida,
  - modo claro.
- Paleta Pyrux y Manrope/JetBrains Mono. **PARADA: aprobación del diseño.**

### F1 — Fundaciones (monorepo, toolchain, CI)
- pnpm workspaces + Turborepo. `apps/web` se arma sobre un esqueleto nuevo de Next 16.4 y se portan solo las piezas que valen la pena. Se borran `package-lock.json`, `test_logs.mjs` y las dependencias sin uso.
- Todo en la última versión (ver tabla). Tailwind 4 con tokens de la paleta en `@theme` (oscuro por defecto y claro), `next/font` para las fuentes, ESLint 10 flat + typescript-eslint + jsx-a11y, React Compiler y knip.
- Variables de entorno validadas con Zod (falla el build si falta una), y `.gitignore` con `.env*`.
- Seguridad:
  - CSP con nonce desde `proxy.ts`, más HSTS, frame-ancestors, Referrer-Policy y Permissions-Policy.
  - gitleaks en CI y Dependabot (npm y actions, agrupado semanal).
- CI en GitHub Actions: typecheck, lint, vitest, `supabase start` + `db reset` + `test db`, build y Playwright. Con branch protection en `main`.
- Sentry (web, con source maps), next-intl (es-AR por defecto, en) y un esqueleto de a11y (axe en Playwright).
- **Test**: CI en verde con un smoke e2e. **Deploy**: staging muestra el shell vacío.

### F2 — Base de datos y motor de dominio
- `supabase/migrations`: esquema completo (arriba), funciones de dominio (crear, editar o mover con alcance, borrar, completar, medir, deshacer), trigger de auditoría, RLS en todas las tablas, grants explícitos, índices y seed de desarrollo.
- `supabase gen types` → `packages/db`, chequeado en CI (falla si los tipos quedan desactualizados).
- `packages/core`:
  - Expansión RRULE con zona horaria (rrule-temporal).
  - Excepciones y cálculo de rachas y cumplimiento.
  - Esquemas Zod compartidos.
- **Tests antes de los fixes**:
  - Vitest de cada bug de fechas de la v1: medianoche AR, DST de Madrid y Nueva York, Auckland, 29/02, cambio de año y `COUNT=9` semanal de las inyecciones.
  - pgTAP: RLS de cada tabla con 2 usuarios, que la función de borrado sea atómica, que el upsert sea idempotente y que sin sesión no se vea nada.
- EXPLAIN de la consulta de rango con 2 años de datos de prueba → al PR.

### F3 — Auth, perfil, cuenta y legales
- Un solo cliente SSR (sin localStorage) y `onAuthStateChange` global: si la sesión vence, aparece un modal de re-login, nunca "datos vacíos".
- Email + contraseña con verificación OTP. Supabase exige SMTP propio para producción, así que se usa **Resend solo para mails de auth**. No hay mails de notificaciones.
- Google (PKCE, probado e2e en staging). Apple en la web: el código queda listo, pero **requiere la cuenta Apple Developer (US$99)**. Si todavía no existe, queda detrás de un flag hasta F11.
- Onboarding sin goals huérfanos: todo se crea con una sola función al final.
- Perfil: username, foto (Storage con RLS), zona horaria y semana.
- Settings: tema, idioma, horario de descanso, privacidad, exportar todo (JSON + .ics) y borrar la cuenta (función que borra datos y Storage, con confirmación).
- Política de privacidad y términos ES/EN (Ley 25.326, responsable Pyrux, registro de la base ante la AAIP anotado como tarea para Gino). Consentimiento de analytics o eliminar Google Analytics: Vercel Analytics no usa cookies.
- **Test**: e2e de registro, login, sesión vencida y borrado. pgTAP de Storage.

### F4 — Núcleo: goals, tareas, hábitos y eventos
- CRUD completo con Server Actions. Recurrencia con presets (diario, días de la semana, cada N, mensual, "N veces") y RRULE personalizada, alcance "este / siguientes / todos".
- Eventos con fecha, hora, duración, lugar (link a mapas), notas y recordatorio (por defecto 1 hora antes).
- Hábitos `check` o `value` (kg, minutos, vasos) con objetivo diario. Goals con meta medible y progreso calculado.
- Carga rápida: caja con parser `packages/core/quick-add` (es/en: "dentista el jueves a las 10", "gym lun mie vie 19hs", "inyección todos los lunes 9 veces"), con vista previa editable antes de guardar. Tests de tabla con más de 100 frases.
- Estados vacíos, de error (con reintentar) y de carga diseñados.
- **Test**: unit del parser y la recurrencia. e2e de crear, editar y borrar cada tipo, y de tildar dos veces rápido (estado final correcto).

### F5 — Calendario
- Vista mes y semana en desktop y tablet. En mobile, una carta de día de la semana con swipe (motion, con `prefers-reduced-motion`).
- Arrastrar para mover o cambiar la duración, con alcance para recurrentes. Teclado completo (flechas, N, T, ⌘K, Esc) y roles ARIA de grid.
- Carga por rango visible con prefetch del rango vecino. Los días de meses vecinos se muestran con datos.
- Tildar con update optimista y rollback con toast si falla.
- **Test**: Playwright desktop + iPhone/Pixel en 3 zonas horarias, axe sin violaciones y Lighthouse en el PR.

### F6 — Estadísticas
- Mensuales (gratis): cumplimiento, rachas, mejores días y gráficos de hábitos medibles (peso en el tiempo con la meta).
- Anuales: heatmap del año y tendencias, detrás de `entitlement('annual_stats')`, **validado en el server**. Mientras `paywall_enabled=false`, se habilitan para todos.
- Un solo cálculo (en `core`), así que no hay números distintos entre páginas.
- **Test**: unit de las métricas con datasets fijos y EXPLAIN de las agregaciones.

### F7 — Recordatorios, push, PWA, offline e .ics
- Serwist: manifest, íconos e instalación (con una guía para iOS "Agregar a inicio").
- Web push VAPID con pedido de permiso en dos pasos. `pg_cron` → `/api/jobs/reminders`. Horario de descanso.
- Offline: cache de la agenda (14 días) y cola de tildes y valores en IndexedDB, que se sincroniza con la idempotency-key.
- Feed `.ics` por usuario y botón "Agregar a Google".
- **Test**: unit del cálculo de `fire_at` (DST), e2e offline (tildar sin red y sincronizar al volver) y prueba real de push en staging (Android Chrome + iOS PWA).

### F8 — API REST, MCP y conexiones de IA
- **API** `/api/v1`: los mismos esquemas Zod producen OpenAPI 3.1, con docs en `/docs/api` (Scalar).
  - Tokens personales (`gp_…`, se muestran una vez, scopes `read` o `read_write`, revocables).
  - Header `Idempotency-Key`.
  - Rate limit por token (bucket en Postgres) + regla WAF de Vercel.
- **MCP** `/mcp`:
  - Streamable HTTP (spec 2026-07-28, con Protected Resource Metadata RFC 9728).
  - OAuth 2.1 con el **OAuth Server de Supabase** (beta, gratis) y Dynamic Client Registration.
  - Pantalla de consentimiento propia en `/oauth/consent`, donde se elige **solo leer** o **leer y escribir**.
  - Tools: `get_agenda(range)`, `search`, `create`, `update`, `move`, `complete`, `log_value` y `delete` para items, goals y hábitos, más `undo(action_id)`.
  - Los tokens personales también sirven como Bearer, para los clientes que no hacen OAuth.
- **Conexiones** en Settings: lista de IAs y tokens, nivel de acceso, último uso, revocar e **historial por conexión con botón deshacer**.
- Guía de cómo conectarlo en Claude (custom connector), ChatGPT (developer mode / plugins), Gemini CLI (`httpUrl` + `/mcp auth`) y Cursor, más un snippet para Gino OS.
- Plan B si el OAuth Server de Supabase (beta) falla con algún cliente: queda el Bearer con token personal, que alcanza para Claude Code, Cursor y Gemini CLI.
- **Test**: contrato OpenAPI, e2e del flujo OAuth con MCP Inspector, scopes (un token de solo lectura no puede escribir), idempotencia, 429 por rate limit y deshacer.

### F9 — Social
- Amigos: búsqueda por username, link de invitación, aceptar o rechazar, bloquear (oculta en las dos direcciones) y eliminar.
- Ítems compartidos: el dueño invita, cada miembro carga sus propias entries, ranking dentro del ítem (cumplimiento y racha), racha grupal y kudos.
- Feed de amigos (solo lo que se compartió). Push "X ya fue al gym hoy" con los límites acordados.
- Privacidad: por ítem (privado, amigos, miembros), por defecto privado. El perfil muestra solo lo que se elige.
- **Test**: pgTAP de cada caso de visibilidad (amigo, no amigo, bloqueado, ex miembro). e2e con 2 usuarios.

### F10 — Pagos (apagados)
- `purchases` + `entitlements`. Mercado Pago Checkout Pro (webhook con verificación `x-signature`) y Polar (checkout + webhook firmado). Se acreditan solo vía webhook, en el server y de forma idempotente.
- "Restaurar compra": va atada a la cuenta, así que en la web alcanza con iniciar sesión. En la nativa se usa RevenueCat (F11) y se unifica en `entitlements`.
- Flag `paywall_enabled` en `app_config`. **Checklist de activación** cuando Gino avise:
  1. Vercel Pro (US$20/mes).
  2. Credenciales de producción de Mercado Pago y Polar.
  3. Prender el flag.
- **Test**: webhooks con payloads firmados de sandbox, doble webhook y un cliente que intenta desbloquear sin pagar.

### F11 — Pulido, landing, README y lanzamiento de v2
- Auditoría final: a11y (teclado, lector de pantalla, contraste AA en los dos temas), Lighthouse ≥95 en mobile en las páginas clave, Web Vitals y `security-review`.
- Landing nueva (sin texto de relleno: el producto real con capturas reales). README para reclutadores: GIF, diagrama de arquitectura, decisiones y cómo correrlo. `CLAUDE.md` final.
- **Corte**:
  1. Migraciones a prod.
  2. `LAUNCH_MODE=live`.
  3. Smoke e2e contra prod.
  4. Tag `v2.0`.

### F12 — App nativa (Expo)
- `apps/mobile` con Expo SDK 58 + expo-router.
  - Reusa `core`, `db` y `api-client`.
  - Auth con Google y Apple nativos.
  - Push con Expo y offline con la misma cola.
  - Widget de "hoy" si entra.
- Compra no consumible vía RevenueCat (StoreKit y Play Billing), validada en el server por webhook.
- EAS Build en la nube (sin Mac) → TestFlight y testing interno de Play.
- Requiere que Gino abra las cuentas **Apple Developer (US$99/año)** y **Google Play (US$25 una vez)**: es una parada para él.
- Fichas de las tiendas, política de privacidad y declaración de datos.

## Límites de los planes gratis y qué cambia con Pro

| Servicio | Free (lo que usamos) | Con Pro |
|---|---|---|
| Supabase | 500 MB de base, 1 GB de Storage, 5 GB de egress, 50k MAU, 2 proyectos, **se pausa tras 7 días sin actividad** (staging: lo mantiene activo el cron de recordatorios), sin backups descargables ni PITR. | US$25/mes: 8 GB, backups diarios, sin pausa, branching por PR. |
| Vercel Hobby | Solo uso no comercial, Cron una vez por día o Schedules cada 15 minutos (beta). | US$20/mes por seat con US$20 de crédito; se habilita el cobro. |
| Sentry | Plan Developer (1 usuario, cuota de errores limitada). | Team si hace falta. |
| Resend | 3k mails/mes (100 por día) solo para auth. | Pago si crece. |
| OAuth Server de Supabase | Beta, gratis en todos los planes. | Revisar el precio cuando salga de beta. |

Medidas de diseño para entrar en el free:
- Guardar series y no ocurrencias.
- Retención del `audit_log` de 15 días (pg_cron).
- Avatares redimensionados a 256 px en WebP.
- Rate limits.

## Lo que necesito de Gino (no frena el resto)
- ~~Login en Supabase CLI y Vercel CLI~~ (hecho).
- **Antes del corte (F11):** pausar `tanda` (o pasar a Pro) para poder crear el proyecto Supabase de prod; el free permite 2 activos por cuenta.
- Credenciales:
  - Google OAuth (cliente nuevo para staging y prod).
  - Cuenta Resend.
  - Sandbox de Mercado Pago y de Polar.
  - ~~DSN de Sentry.~~ (hecho el 24/12, por la integración de Vercel)
- DNS de `staging.goalplanner.com.ar`.
- Más adelante: Apple Developer y Google Play (F3/F12), y el aviso para activar los pagos.

## Verificación global
- `pnpm turbo typecheck lint test build` en verde local y en CI en cada fase.
- `supabase test db` (pgTAP, RLS) en verde.
- Playwright: chromium desktop + WebKit iPhone + Pixel, con zonas horarias AR, Madrid, Nueva York y Auckland.
- Números de performance antes y después en cada PR, contra `docs/perf/v1-baseline.md`.
- Staging probado a mano con flujos reales (los de Gino: turno, recital, inyección semanal ×9, gym y peso) antes del corte.

## Fuentes
- Supabase free tier: https://supabase.com/docs/pricing · https://www.ssdnodes.com/learn/is-supabase-free-cloud-vs-self-hosted
- Supabase, grants explícitos para la Data API (30/10/2026): https://supabase.com/changelog/45329-breaking-change-tables-not-exposed-to-data-and-graphql-api-automatically
- Supabase OAuth 2.1 Server y MCP: https://supabase.com/docs/guides/auth/oauth-server · https://supabase.com/docs/guides/auth/oauth-server/mcp-authentication
- Spec de autorización de MCP 2026-07-28: https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization · https://www.descope.com/blog/post/july-2026-mcp-revision
- Clientes MCP: https://geminicli.com/docs/tools/mcp-server/ · https://tokenrip.com/blog/add-mcp-to-chatgpt · https://truthifi.com/education/state-of-mcp-2026-ai-agents-custom-connectors
- Supabase Cron y pg_net: https://supabase.com/docs/guides/functions/schedule-functions
- Tests de RLS con pgTAP y helpers: https://supabase.com/docs/guides/database/postgres/testing-row-level-security · https://github.com/usebasejump/supabase-test-helpers
- Vercel Hobby (no comercial) y Pro: https://vercel.com/docs/plans/hobby · https://vercel.com/pricing
- Límites de Vercel Cron y Schedules: https://vercel.com/docs/cron-jobs/usage-and-pricing · https://vercel.com/docs/schedules/limits
- Cloudflare / OpenNext (descartado): https://opennext.js.org/cloudflare · https://developers.cloudflare.com/workers/framework-guides/web-apps/opennext/
- Pagos: Polar (Argentina soportada): https://polar.sh/docs/merchant-of-record/supported-countries · cierre de Lemon Squeezy: https://dev.to/getpaidatlas/lemon-squeezy-is-shutting-down-where-to-move-if-stripe-managed-payments-doesnt-cover-your-country-2gm3 · Mercado Pago Checkout Pro: https://www.mercadopago.com.ar/developers/es/docs/checkout-pro-preferences/overview
- RevenueCat: https://www.revenuecat.com/plans · https://www.revenuecat.com/docs/platform-resources/non-subscriptions
- Push web en iOS: https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/ · https://webkit.org/?p=16535 · https://documentation.onesignal.com/docs/en/web-push-for-ios
- Apple 4.2 y 4.8: https://www.mobiloud.com/blog/app-store-review-guidelines-webview-wrapper · https://developer.apple.com/app-store/review/guidelines/
- Expo SDK 58: https://expo.dev/changelog/sdk-58
- Referencias para el modelo social: Strava (privacidad y kudos) https://road.cc/content/news/249224-breaking-down-stravas-simpler-clearer-privacy-controls · Habitica (parties y quests) https://www.geekwire.com/2016/conquer-personal-monsters-app-week-habitica-turns-lists-role-playing-game/ · apps de pares https://apps.apple.com/app/id6758521411
- Skill de diseño frontend: https://claude.com/resources/articles/improving-frontend-design-through-skills
- Peer dependency de TypeScript en typescript-eslint (<6.1): `npm view typescript-eslint peerDependencies` (2026-12-01)
