# Google Play: ficha de Goal Planner

Todo lo que pide Play Console, listo para copiar. Gino solo crea la cuenta (US$25), crea la app y sube el AAB.

## Datos de la app

| Campo | Valor |
|---|---|
| Nombre de la app (≤ 30) | `Goal Planner` |
| Paquete | `ar.com.goalplanner.app` |
| Idioma predeterminado | Español (Latinoamérica) – es-419 |
| App o juego | App |
| Gratis o pago | Gratis |
| Categoría | Productividad |
| Etiquetas | Calendario, Hábitos, Productividad, Planificador |
| Email de contacto | pyrux@pyrux.com.ar |
| Sitio web | https://www.goalplanner.com.ar |
| Política de privacidad | https://www.goalplanner.com.ar/legal/privacy |
| Borrado de cuenta (URL que pide Play) | https://www.goalplanner.com.ar/settings (Ajustes → Borrar cuenta; también desde la app web sin instalar nada) |

## Descripción breve (≤ 80)

```
Tus goals, hábitos, tareas y eventos en un calendario, con estadísticas reales.
```

## Descripción completa (≤ 4000)

```
Goal Planner junta en un solo lugar lo que querés lograr y lo que hacés cada día.

Escribí "dentista el jueves a las 10" o "gym lunes, miércoles y viernes" y queda agendado. Tildá lo que hiciste, anotá valores como tu peso o los minutos que leíste, y mirá cómo vas.

QUÉ PODÉS HACER
• Goals: agrupá tareas y hábitos bajo un objetivo ("Bajar a 85 kg", "Aprobar inglés") y seguí el avance real, no una barra inventada.
• Hábitos medibles: con check o con valor (kg, km, minutos, páginas), con meta diaria y rachas.
• Tareas y eventos: con repetición flexible (todos los días, días de la semana, cada N semanas, mensual), recordatorios y horario de descanso.
• Calendario: el mes entero de un vistazo y el detalle de cada día.
• Estadísticas: cumplimiento del mes, tu mejor día de la semana y rachas por hábito.
• Sin conexión: tildá y anotá aunque no tengas señal; se sincroniza cuando vuelve la red.
• Tema claro y oscuro, en español e inglés.
• Tu cuenta es la misma en la web (goalplanner.com.ar): lo que cargás en el teléfono lo ves en la compu.

TUS DATOS SON TUYOS
Sin publicidad y sin rastreo. Podés exportar todo (JSON o calendario .ics) o borrar tu cuenta cuando quieras desde Ajustes.

Hecho en Rosario por Pyrux.
```

## Gráficos

| Recurso | Archivo | Estado |
|---|---|---|
| Ícono 512×512 | — | **Falta**: la app todavía usa el ícono por defecto de Expo. Exportar el ícono de la web (`apps/web/app/icon.svg`) a PNG 512×512 y a `apps/mobile/assets/icon.png` + adaptive icon. |
| Gráfico de funciones 1024×500 | — | **Falta** (opcional para publicar en prueba interna; obligatorio en producción). |
| Capturas de teléfono (2–8, 1080×2160) | `docs/play/screenshots/1-hoy.png` … `5-login.png` | Listas. Generadas del export web de la app con el seed local (`gino@dev.local`). Reemplazables por capturas de un teléfono real cuando exista el APK. |

## Seguridad de los datos (Data safety)

- ¿La app recopila o comparte datos del usuario? **Sí, recopila. No comparte** (los proveedores que procesan por nuestra cuenta no cuentan como "compartir" para Play).
- ¿Los datos se encriptan en tránsito? **Sí** (HTTPS en todo).
- ¿El usuario puede pedir que se borren? **Sí** (Ajustes → Borrar cuenta, en la app web; borra todo al instante).

| Tipo de dato (Play) | ¿Se recopila? | Obligatorio | Para qué |
|---|---|---|---|
| Información personal → Dirección de email | Sí | Sí | Funcionalidad de la app, administración de la cuenta |
| Información personal → Nombre | Sí | No (opcional) | Funcionalidad de la app |
| Información personal → ID de usuario | Sí | Sí | Funcionalidad de la app, administración de la cuenta |
| Fotos | Sí (foto de perfil, solo si la sube desde la web) | No | Funcionalidad de la app |
| Salud y actividad física → Información de salud | Sí, si el usuario la carga (por ejemplo, peso como valor de un hábito) | No | Funcionalidad de la app |
| Calendario → Eventos del calendario | Sí (eventos y tareas que carga el usuario en la app; no lee el calendario del teléfono) | Sí | Funcionalidad de la app |
| Información y rendimiento de la app → Registros de fallas, Diagnóstico | Sí (Sentry, cuando haya DSN) | Sí | Análisis (estabilidad) |
| Identificadores del dispositivo u otros → ID de dispositivo | Sí (token de notificaciones, solo si activa los recordatorios) | No | Funcionalidad de la app |

No se recopila: ubicación, contactos, mensajes, archivos, audio, historial web, información financiera (los pagos están apagados), apps instaladas.

## Clasificación de contenido (cuestionario IARC)

Categoría "Todas las demás apps" (utilidad / productividad). Todas las respuestas **No**: sin violencia, sexo, lenguaje, drogas, apuestas ni compras. Interacción entre usuarios: **Sí, limitada** (amigos que el usuario acepta pueden ver ítems que él marca como compartidos y mandar "kudos"; no hay chat ni contenido público). Comparte ubicación: No. Compras digitales: No.

Público objetivo: 13 años o más (la política lo dice). No está dirigida a niños.

## Otras declaraciones

- Anuncios: **No contiene anuncios.**
- Acceso a la app: requiere cuenta. Para revisión, crear un usuario de prueba en prod (lo hace Gino) y cargarlo en "Acceso a la app" con email y contraseña.
- App gubernamental / financiera / de salud: No.
- Permisos: notificaciones (`POST_NOTIFICATIONS`) e internet. Nada sensible.

## Publicar (cuando esté la cuenta)

1. Play Console → Crear app → datos de arriba.
2. Firma: dejar que Google administre la clave (Play App Signing). La clave de subida la genera EAS en el primer build.
3. Subir el AAB: `cd apps/mobile && pnpm dlx eas-cli build --platform android --profile production`, después `pnpm dlx eas-cli submit --platform android --profile production` (necesita una cuenta de servicio de Google Play cargada en EAS) o subirlo a mano en "Prueba interna".
4. Prueba interna con Gino y Ana; después producción.
