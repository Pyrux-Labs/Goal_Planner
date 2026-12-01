# Baseline de performance — v1.0

Medido el 2026-12-01 contra producción (https://www.goalplanner.com.ar), commit `d0fbba9` (tag `v1.0`).
Lighthouse 13 (`npx lighthouse@latest`), Chrome headless, perfil mobile por defecto (Moto G Power, 4G lento) y `--preset=desktop`.

| Página | Perfil | Perf | A11y | Best practices | SEO | LCP | TBT | CLS | FCP | Peso total |
|---|---|---|---|---|---|---|---|---|---|---|
| /landing | mobile | 74 | 89 | 100 | 92 | **26.5 s** | 70 ms | 0.004 | 1.6 s | **5044 KiB** |
| /landing | desktop | 78 | 94 | 100 | 92 | 4.7 s | 0 ms | 0.002 | 0.5 s | 5044 KiB |
| /register | mobile | 99 | 84 | 100 | 92 | 1.6 s | 40 ms | 0 | 1.6 s | 501 KiB |
| /register | desktop | 100 | 85 | 100 | 92 | 0.5 s | 0 ms | 0 | 0.5 s | 501 KiB |

Observaciones:
- El LCP de la landing es la imagen de fondo/captura sin optimizar (~4,5 MB de imágenes): `landing_bg.png`, `CalendarScreenshot.png`, `possibilityLandingPage.jpg` servidas sin `next/image`.
- Accesibilidad 84–94: labels sin asociar, contraste y botones sin nombre accesible (ver auditoría en `docs/PLAN-v2.md`).

## Lo que no se pudo medir
- **Páginas autenticadas (calendar, stats):** requieren una cuenta con verificación por mail en la base v1; no se creó una para no generar datos nuevos en una base que se borra.
- **`EXPLAIN ANALYZE` de `get_user_events_current_month`:** el esquema y la RPC vivían solo en el dashboard de Supabase y la CLI no tenía acceso. Se intenta antes de borrar el proyecto si hay login; si no, la comparación de la v2 se hace contra la complejidad conocida de la v1 (logs pre-generados: una fila por día por tarea/hábito, corte silencioso a 1000 filas).

Los números de la v2 se agregan en cada PR de fase con el mismo método.
