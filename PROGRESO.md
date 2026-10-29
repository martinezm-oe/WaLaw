# PROGRESO — Walaw
> Última sesión automática: 2026-10-29 08:25 COT — repaso de la demo: la lista de Procesos y Avisos muestran quién demanda a quién (antes solo radicado y juzgado). 30 suites en verde.

> Última actualización: 2026-10-29 08:25 COT. **P0 y P1 completos.** Las próximas sesiones repasan la app como en la demo (docs/demo.md) y corrigen lo que encuentren. P2 queda para después del viernes.

## PENDIENTES DE OSCAR

Nada de esto bloquea el trabajo de hoy, pero sí las features de los días 2 en adelante.

1. **Crear proyecto en Supabase** (≈10 min) — bloquea probar `feature/db-schema` y `feature/auth` con datos reales.
   1. Entra a https://supabase.com → *Sign in with GitHub*.
   2. *New project* → nombre `walaw`, región **São Paulo (sa-east-1)**, inventa una contraseña de base de datos y guárdala.
   3. Cuando termine de crear: *Project Settings → API*. Copia **Project URL**, **anon public** y **service_role**.
   4. Pégalas en Vercel (paso 2.4), no en el chat ni en GitHub.
2. **Conectar el repo a Vercel** — ✅ HECHO (26-oct). ✅ **Prueba 2.5 confirmada (28-oct, 8 p. m.)**: desde Vercel la Rama Judicial respondió `"ok": true`. Ojo: a veces el primer intento tarda; si en la demo un proceso queda "No consultado", dale "Consultar ahora" otra vez.
   1. Entra a https://vercel.com → *Sign in with GitHub*.
   2. *Add New → Project* → elige `WaLaw` → *Import* (no cambies nada) → *Deploy*.
   3. *Settings → Git → Production Branch*: escribe `develop` y guarda (así la URL pública muestra la última versión mientras construimos; `main` queda para versiones finales).
   4. *Settings → Environment Variables*: agrega `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` (del paso 1.3) y `CRON_SECRET` (cualquier frase larga inventada, p. ej. 40 letras al azar).
   5. Cuando termine, abre `https://<tu-proyecto>.vercel.app/api/spike/cpnu?radicado=05001310300820190045000` y dime si ves datos (`"ok": true`) o un error. **Esta es la prueba que decide si el robot puede vivir en Vercel** (ver `docs/fuentes/cpnu.md`).
3. **Darme 2–3 radicados reales de tus procesos** (opcional para hoy; los necesito para la demo del día 7) y uno de lo contencioso administrativo si decides incluir SAMAI.
4. **Resend (correos)** (≈5 min + dominio) — sin esto NO salen los correos diarios ni las invitaciones por correo (la app funciona igual: las invitaciones se copian por WhatsApp).
   1. https://resend.com → *Sign up* con GitHub → *API Keys → Create API Key* (nombre `walaw`, permiso *Sending access*).
   2. Pégala en Vercel → *Settings → Environment Variables* como `RESEND_API_KEY` → *Redeploy*.
   3. ⚠️ Mientras no verifiques un dominio, Resend **solo deja enviar a tu propio correo** (sirve para probar la demo).
      Para enviar a los abogados del bufete: compra un dominio (ej. `walaw.co`, ~US$10–30/año), en Resend → *Domains → Add Domain*,
      copia los registros DNS que te muestra en tu proveedor de dominio y, cuando diga *Verified*, agrega en Vercel
      `CORREO_REMITENTE` = `Walaw <avisos@tudominio.co>`.
5. **Decidir sobre SAMAI** (1 min, decisión de negocio) — SAMAI bloquea a los robots que se identifican como tales. Elige una:
   - a) Escribir al Consejo de Estado (`cetic@consejodeestado.gov.co`) pidiendo autorización para consultar con un robot. Lo más limpio.
   - b) Consultar SAMAI simulando un navegador. Funciona, pero es saltarse un filtro que pusieron a propósito.
   - c) **(Recomendado)** Hacer la demo solo con CPNU y decidir SAMAI después.
   Detalle en `docs/fuentes/samai.md`.
6. **Conectar GitHub con la base de datos** — ✅ HECHO (27-oct): las 10 tablas ya existen en Supabase, todas con seguridad RLS activa (verificado por GitHub Actions). Cada cambio futuro se aplica solo.
   - ✅ Contraseña de la base de datos cambiada y secreto actualizado (27-oct); verificado de nuevo: 10/10 tablas.
7. **Dos ajustes de acceso en Supabase** (≈3 min) — sin esto los enlaces de los correos (confirmar cuenta, recuperar contraseña) llevan a una página equivocada.
   1. Supabase → **Authentication** → **URL Configuration**.
      - **Site URL:** la dirección de tu app en Vercel (ej. `https://walaw-xxxx.vercel.app`) → **Save**.
      - **Redirect URLs** → **Add URL** → `https://walaw-xxxx.vercel.app/**` (con tu dirección y los dos asteriscos) → **Save**.
   2. Supabase → **Authentication** → **Sign In / Providers** → **Email** → apaga **Confirm email** → **Save**.
      Por qué: el correo gratuito de Supabase solo envía ~2 correos por hora; con la confirmación prendida, los bufetes de la demo se quedarían esperando. Cuando conectemos Resend se puede volver a prender.
8. **Decidir los precios** (decisión de negocio, sin prisa antes de la demo) — puse precios SUGERIDOS en `src/lib/planes.ts`:
   Básico (100 procesos) $149.000/mes · Profesional (500) $349.000/mes · Firma (2.000) $749.000/mes · anual = 10 meses (2 gratis).
   Dime los tuyos ("Básico 120.000…") y los cambio en un minuto. Están pensados para cubrir los ~US$50/mes de servidores con el primer cliente.
9. **(Opcional) Recibir aviso de cada solicitud de demo por correo** — en Vercel agrega `CORREO_AVISOS_WALAW` = tu correo (requiere Resend).
   Mientras tanto, las solicitudes se ven en Supabase → *Table Editor* → `solicitudes_demo`.

10. **Datos para la política de datos y los términos** (2 min) — dime en el chat: nombre completo o razón social, cédula o NIT, ciudad y dirección, y un correo para consultas de datos personales. Hoy aparecen como "pendiente de completar" en `/privacidad` y `/terminos`. Idealmente, que un abogado (¡tú!) revise esos dos textos.

11. **Activar tu Panel del dueño** (2 min) — en Vercel → *Environment Variables* → agrega `CORREOS_DUENOS` (tipo **Config**, Production y Preview) con el correo con el que entras a Walaw → *Redeploy*. Luego en la app aparece **Panel del dueño** en el menú: ahí deja tu propio bufete como **Activo sin vencimiento**.

12. **Prueba con un abogado** — cuando estés con tu papá, sigue `docs/guia-prueba-con-abogado.md` (≈45 min) y cuéntame lo que encuentren.

> Nota para más adelante: el plan gratis de Resend permite 100 correos al día. Con más de ~80 abogados recibiendo el correo diario hará falta su plan pago (≈20 USD/mes).

## Tabla de features

| Feature | Estado | Rama | Notas |
|---|---|---|---|
| Rama `develop` | hecha | `develop` | Creada desde `main`. |
| Setup del proyecto | hecha | `feature/setup` | Next.js 15 + TS + Tailwind 4 + shadcn/ui + Supabase (clientes listos, sin llaves) + PWA. Lint y build OK. |
| Spike CPNU / SAMAI | hecha | `feature/spike-cpnu` | CPNU funciona desde EE. UU.: proceso real completo (309 actuaciones, 7,7 s). Riesgo: la fuente se cae a ratos (502/503). SAMAI bloquea robots: decisión de Oscar (pendiente 5). Falta confirmar desde Vercel (pendiente 2.5). Ver `docs/fuentes/`. |
| Esquema BD (migraciones) | hecha (aplicada en Supabase 27-oct) | `feature/db-schema` | 9 tablas + RLS + alta automática de bufete/invitados. 28 pruebas de seguridad pasan en Postgres local (`npm run db:test`). Se aplica sola en Supabase vía GitHub Actions (secreto `SUPABASE_DB_URL`); verificado: 10/10 tablas con RLS. Ver `docs/base-de-datos.md`. |
| Autenticación | hecha | `feature/auth` | Registro (crea bufete + 15 días), ingreso, recuperar contraseña, invitaciones con enlace (correo si hay Resend), equipo y roles, ajustes, menú lateral/inferior, banner de prueba. Probado de punta a punta en navegador contra Supabase local (`npm run e2e:auth`, 16 pruebas). Falta pendiente 7 en Supabase real. |
| Registro de procesos | hecha | `feature/registro-procesos` | Lista con búsqueda (radicado/alias/despacho/parte), filtros (fuente, responsable, estado), orden por último cambio, paginación; registro individual con consulta inmediata; carga masiva con plantilla Excel (detecta radicados dañados por Excel, repetidos, responsables fuera del equipo) y primera consulta por lotes con barra de avance. Probado de punta a punta (`npm run e2e:procesos`, 20 pruebas). |
| Conectores | hecha | `feature/conectores` | `src/lib/fuentes/` (CPNU real, SAMAI en espera) + `src/lib/vigilancia.ts` (guardar, sin duplicados, log, avisos). 16 pruebas (`npm test`) con CPNU falso + Supabase local. Revisión automática en GitHub (`ci.yml`). La ruta `/api/spike/cpnu` se mantiene hasta que Oscar haga la prueba 2.5. |
| Detalle de proceso | hecha | `feature/detalle-proceso` | Datos generales, partes por rol, línea de tiempo por mes (nuevas resaltadas, términos, documentos; 40 recientes + ver todas), consultar ahora, alias y responsable, notas internas, archivar/eliminar, avisos se marcan leídos al abrir. `npm run e2e:detalle` (19 pruebas). Corrigió un riesgo: actuaciones con fecha atrasada. |
| Robot diario | hecha | `feature/robot-diario` | Vercel Cron 4:00 a. m. COT, eslabones encadenados (límite 60 s), reserva de procesos, reintentos hasta 7:15 a. m., cierre único del día, no consulta archivados ni bufetes vencidos. Pantalla *Procesos no consultados*. 6 pruebas SQL + 17 de punta a punta (`npm run e2e:robot`) incluyendo caídas de la Rama. Ver `docs/robot.md`. |
| Notificaciones | hecha (falta Resend) | `feature/notificaciones` | Bandeja de avisos agrupada por día (sin leer, marcar todas), contador en el menú, correo diario único por abogado con sus procesos que cambiaron (si no hubo cambios no se envía), respeta la preferencia de Ajustes, nunca reenvía. `npm run e2e:notificaciones` (15 pruebas) con Resend falso. Corrigió: la primera consulta del robot generaba avisos falsos. |
| Resumen semanal | hecha (falta Resend) | `feature/resumen-semanal` | Lunes, en el mismo cierre del robot: abogado → sus procesos con movimiento (si no hubo, no se le envía); admin → resumen del bufete (totales, nuevas, quietos +30 días, no consultados, sin responsable, movimiento por abogado). `npm run e2e:resumen` (9 pruebas). |
| Dashboard | hecha | `feature/dashboard` | Inicio: procesos vigilados, cambios hoy y en 7 días, sin movimiento +30 días, no consultados; gráfica de actuaciones por semana (12 semanas, tooltip con mouse y teclado, vista de tabla); últimos cambios; procesos por responsable y por fuente (enlazan a la lista filtrada). Sin scroll horizontal en celular. `npm run e2e:dashboard` (13 pruebas). |
| Reportes | hecha | `feature/reportes` | Página Reportes: Excel de procesos (con/sin archivados), actuaciones por rango de fechas (todas o solo las mías), informe de registro (resumen + detalle por abogado); fechas como fecha real de Excel, filtros y encabezado. Acciones masivas en la lista: seleccionar todos, asignar/quitar responsable, archivar/reactivar, eliminar (admin, con confirmación); vista de archivados. `npm run e2e:reportes` (15 pruebas). |
| Landing y planes | hecha | `feature/landing-y-planes` | Página pública (propuesta de valor, cómo funciona, beneficios, honestidad con la fuente, preguntas frecuentes), formulario *Solicitar demo* (guarda en la base, anti-spam, aviso opcional por correo), página `/planes` con mensual/anual (precios en `src/lib/planes.ts`, pendientes de Oscar). Banner de días de prueba en la app. La app instalada abre en `/app`. `npm run e2e:landing` (10 pruebas). |
| QA final | hecha | `feature/qa-final` | 12 grupos de pruebas (~180 verificaciones) en verde con `scripts/probar-todo.sh`; auditoría de accesibilidad (axe, WCAG AA), celular sin desbordes, PWA instalable, encabezados de seguridad, 404 y pantalla de error en español. 8 hallazgos corregidos (ver `docs/qa.md`). Guía de demo en `docs/demo.md`. El bufete demo con procesos reales lo crea Oscar con sus radicados (no se inventan). |
| Revisión de código (27–28 oct) | hecha | varias `feature/*` | Prueba vencida avisa y no consulta; solo el admin elimina (también en la base de datos); reportes y tablero sin tope de 1.000 filas; dependencias sin vulnerabilidades. |
| Política de datos y términos | hecha (faltan datos de Oscar) | `feature/politica-datos` | `/privacidad` (Ley 1581) y `/terminos`, casilla obligatoria con aceptación guardada. Datos del responsable pendientes (punto 10). |
| Panel del dueño | hecha | `feature/panel-dueno`, `feature/estado-robot` | `/app/dueno` (variable `CORREOS_DUENOS`): activar/renovar por meses, pruebas, suspender, demos y estado del robot de 7 días. Suscripción con vencimiento automático. |
| Límites por plan | hecha | `feature/limites-plan` | Procesos activos y personas según el plan; la prueba usa los del Profesional. |
| Eliminar bufete | hecha | `feature/eliminar-bufete` | Ajustes → eliminar con todos sus datos (derecho de supresión). Enlaces vencidos explicados al ingresar. |
| Centro de ayuda | hecha | `feature/centro-ayuda` | `/app/ayuda` con estados, robot, Excel, equipo, celular y cuenta. |
| Celular con nombres largos | hecha | `feature/movil-nombres-largos` | Nada se desborda a 390 px (prueba `e2e/movil.mjs`). |
| Compartir y buscadores | hecha | `feature/seo-whatsapp` | Imagen al compartir en WhatsApp, sitemap y metadatos. |
| Robustez del robot | hecha | `feature/vigia-formato-cpnu`, `feature/correo-a-tiempo`, `feature/historial-recortado` | Detecta cambios de formato de la Rama (vigía diario en GitHub), correos a las 7:40 aunque no haya terminado, aviso de historial incompleto (>600). |
| Correos que cuidan al abogado | hecha | `feature/correo-no-consultados`, `feature/correo-fin-prueba` | El correo diario avisa los procesos que no se pudieron consultar; avisos de fin de prueba (3 días, el día y el siguiente). |
| Anti-spam en demo | hecha | `feature/limite-demo` | Máx. 3 solicitudes por correo/hora y 30/hora en total (en la base de datos). |
| Pegar radicados en lote (P0 #1) | hecha (28-oct) | `feature/pegar-radicados` | Procesos → Registrar → **Pegar radicados**: asistente Carga → Búsqueda → Informe (encontrados, no encontrados, inválidos, repetidos, ya registrados, sin cupo), descargable en Excel. `npm run e2e:pegar` (27 pruebas) + 8 unitarias. |
| "¿Cuáles me faltan?" (P0 #2) | hecha (28-oct) | `feature/cuales-faltan` | Procesos → **¿Cuáles me faltan?**: pega radicados y dice ya vigilado / archivado / no registrado / inválido, con filtros, copiar y "Registrar los que faltan". `npm run e2e:verificar` (20 pruebas). |
| Buscador en Avisos (P0 #3) | hecha (28-oct) | `feature/buscador-avisos` | Buscador (radicado con o sin guiones, alias, despacho, partes, texto de la actuación), se combina con "Sin leer"; grupos Hoy / Ayer / Anteriores. `npm run e2e:avisos` (18 pruebas). |
| Dos revisiones al día (P0 #4) | hecha (28-oct) | `feature/dos-revisiones` | Segundo cron a las **3:00 p. m.** (`/api/cron/robot-tarde`): vuelve a consultar lo revisado antes del mediodía, reintenta hasta las 5:30 p. m., lo nuevo aparece en Avisos y sale en el correo de la mañana siguiente (la tarde no envía correos). Panel del dueño muestra la tarde aparte. Migración `…008` (columna `turno`). `npm run e2e:tarde` (17 pruebas) + 6 unitarias. |
| Monitor de consultas (P0 #5) | hecha (28-oct) | `feature/monitor-consultas` | **Consultas** (solo admin, en el menú y botón "Monitor de consultas" en Inicio): revisión de hoy (consultados, no consultados, sin consultar), últimos 30 días (consultas, % exitosas, tiempo ahorrado a 3 min por proceso), gráfica por día con leyenda/tooltip/tabla y consultas por fuente. Migración `…009` (función `consultas_por_dia` con RLS del bufete). `npm run e2e:consultas` (22 pruebas) + 3 unitarias + 4 SQL. |
| Resumen semanal en la app (P0 #6) | hecha (28-oct) | `feature/resumen-semanal-app` | **Tu semana** (`/app/semana`, acceso desde Inicio y desde el correo del lunes): cambios que recibiste, cambios en el bufete, consultas y tiempo ganado de los últimos 7 días, tus procesos con movimiento; el admin ve además el resumen del bufete. Correo y página usan la misma lógica (`src/lib/resumen-semana.ts`). `npm run e2e:semana` (19 pruebas) + 2 unitarias. |
| Varias fuentes por proceso (P1 #7) | hecha (28-oct) | `feature/varias-fuentes` | Detalle del proceso → **Fuentes vigiladas**: la CPNU es la principal y se puede activar **Publicaciones procesales** (también en lote desde la lista). Walaw busca en los estados del despacho los documentos con el número del proceso y los muestra con "Abrir documento" (enlace oficial, sin copiar PDF). Va aparte de la CPNU: el portal es lento en horas de oficina y nunca retrasa la revisión principal. Migración `…010` (tabla `proceso_fuentes` con RLS, cola del robot). `npm run e2e:fuentes` (25 pruebas) + 13 unitarias + 6 de integración + 18 SQL. SIUGJ y Tyba no se investigaron. Ver `docs/fuentes/publicaciones.md`. |
| Documentos de las actuaciones (P1 #8) | hecha (28-oct) | `feature/documentos-actuaciones` | Detalle del proceso → en cada actuación con documentos, **Ver documentos**: Walaw pide la lista a la CPNU en ese momento y muestra nombre, tipo y fecha con **Descargar** (PDF oficial de la Rama, sin copias). Endpoints verificados con una sonda en GitHub (`sonda-documentos.yml`). Si la Rama falla: mensaje e "Intentar de nuevo"; con la prueba vencida no consulta. `npm run e2e:documentos` (28 pruebas) + 4 unitarias. Ver `docs/fuentes/cpnu.md`. |
| Bienvenida guiada y "¿Te llamamos?" (P1 #9) | hecha (28-oct) | `feature/bienvenida-guiada` | La primera vez que alguien entra: **recorrido de 5 pasos** que resalta Procesos, Avisos, Reportes y Ayuda en el menú (computador y celular; teclado, Esc para saltar; sale una sola vez y se repite desde Ayuda). Ayuda → **¿Te llamamos?** (celular, horario, motivo) → aparece en el **Panel del dueño** con "Marcar atendida" y correo a `CORREO_AVISOS_WALAW` si hay Resend. Migración `…011` (`usuarios.bienvenida_vista_en`, tabla `solicitudes_llamada` con RLS, máx. 3 al día). `npm run e2e:bienvenida` (35 pruebas) + 10 SQL. |
| Simulador de precios (P1 #10) | hecha (28-oct) | `feature/simulador-precios` | `/planes` → **Calcula cuánto pagarías**: procesos (con atajos 50/150/400/1.000) y personas → plan que le sirve, valor mensual o anual, ahorro anual, costo por proceso y horas al mes que tomaría revisarlos a mano; resalta la tarjeta del plan; +2.000 → "Hablemos". Usa los precios de `src/lib/planes.ts` (pendiente 8). `npm run e2e:simulador` (18 pruebas) + 5 unitarias. Frecuencia por proceso no se hizo (opcional). |
| Repaso de la demo (28-oct noche) | hecha | `feature/repaso-demo` | Recorrido de docs/demo.md en celular y computador. 4 arreglos (ver `docs/qa.md`, sección "Repaso de la demo"): abrir arriba tras registrar, atajos Datos/Partes/Fuentes/Notas en el celular, "demandante contra demandado" en el encabezado, % de consultas exitosas. Las 28 suites en verde. |
| Repaso de la demo (29-oct madrugada) | hecha | `feature/consultas-con-tope` | Rama lenta: tope de tiempo en todas las consultas (robot 52 s por eslabón, registrar / consultar ahora 42 s, lote 50 s, documentos 40 s). Antes, con la Rama lenta, Vercel podía cortar un eslabón y el robot se detenía ese día. `npm run e2e:lenta` (16 pruebas) + 4 unitarias. 29 suites en verde. Ver `docs/qa.md`. |
| Repaso de la demo (29-oct mañana) | hecha | `feature/avisos-actividad-reciente` | Avisos vacío en bufete nuevo → "Mientras tanto: lo más reciente en tus procesos" (8 últimas actuaciones según la fuente, aclarando que no son avisos; enlace desde Inicio); radicado junto a cada aviso; Ajustes: "Recibir correos de Walaw" incluye el resumen de los lunes. `npm run e2e:avisos-recientes` (15 pruebas). 30 suites en verde. Ver `docs/qa.md`. |
| Repaso de la demo (29-oct 7:45 a. m.) | hecha | `feature/repaso-demo-29-manana` | Procesos y Avisos muestran "DEMANDANTE contra DEMANDADO" (en celular y computador); radicado sin partirse en Avisos. +3 e2e en `npm run e2e:procesos` + 5 unitarias. 30 suites en verde. Ver `docs/qa.md`. |
| Release v1.0.0 | esperando a Oscar | `release/v1.0.0` | Todo está en `develop`; borrador en `CHANGELOG.md`. El vigía diario de la Rama empieza a correr al llegar a `main`. No toco `main` hasta que Oscar diga "haz el release" (ver CLAUDE.md). Antes conviene completar los pendientes 1–7 y probar en Vercel. |
