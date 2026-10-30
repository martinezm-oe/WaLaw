# QA final (día 7) — 2026-10-26

## Cómo se revisó
- `scripts/probar-todo.sh`: **12 grupos de pruebas, ~180 verificaciones**, todas seguidas:
  base de datos (SQL + seguridad RLS), unitarias, acceso e invitaciones, registro de procesos y Excel,
  detalle, robot diario (incluye caídas de la Rama), avisos y correo, resumen semanal, tablero, reportes,
  página pública y una **auditoría automática** (accesibilidad WCAG con axe, desbordes en celular,
  errores de consola, PWA instalable, encabezados de seguridad).
- Pantallas revisadas en celular (390 px) y computador (1280 px) con capturas.

## Hallazgos y correcciones
| # | Hallazgo | Corrección |
|---|---|---|
| 1 | En celular, la lista de procesos se salía 55 px hacia la derecha con nombres de juzgado largos | La cuadrícula ahora recorta el texto (`grid-cols-1`) |
| 2 | Texto rojo de los mensajes de error con contraste insuficiente (WCAG AA) | Rojo más oscuro sobre fondo claro |
| 3 | La página 404 salía en inglés | Página "Esta página no existe" en español con enlaces útiles |
| 4 | Si una pantalla de la app fallaba, quedaba en blanco | Pantalla de error amable con "Intentar de nuevo" |
| 5 | Una pantalla de carga global rompía "Registrar proceso" (quedaba en "Registrando…") | Se quitó (ver D37) |
| 6 | Sin encabezados de seguridad | `X-Frame-Options`, `nosniff`, `Referrer-Policy`, `Permissions-Policy`, HSTS; se oculta `X-Powered-By` |
| 7 | Los buscadores podían indexar rutas internas | `robots.txt`: solo la página pública y planes |
| 8 | Pruebas que dependían del orden (compartían datos) | Cada prueba aísla sus datos |
| 9 | (antes, en features) mensajes "1 proceso archivados", confirmación que desaparecía al vaciar la lista, avisos falsos en la primera consulta del robot, actuaciones con fecha atrasada | Corregidos en su feature |

## PWA
- Manifest con nombre, colores, íconos 192/512 y maskable; abre en `/app`; modo `standalone`.
- Service worker registrado en producción; página "Sin conexión".
- Para instalar: en el celular, abrir la app en Chrome (Android) → menú ⋮ → *Instalar app*; en iPhone, Safari → Compartir → *Agregar a inicio*.

## Pendiente que no se pudo probar aquí
- Supabase y Vercel reales (dependen de los pendientes 1, 6 y 7 de Oscar).
- La Rama Judicial real desde Vercel (pendiente 2.5; la última vez estaba caída para todos).
- Correos reales (Resend, pendiente 4).

## Repaso de la demo — 28-oct-2026 (noche, sesión automática)
Recorrido completo de `docs/demo.md` como abogado, en celular (390 px) y computador (1280 px), con capturas.
Las 28 suites de `scripts/probar-todo.sh` en verde antes y después.

| # | Hallazgo | Corrección |
|---|---|---|
| 1 | En el celular, tras **Registrar proceso** la página abría a media línea de tiempo (conservaba la posición del formulario) y no se veía "Proceso registrado. Encontramos N actuaciones" | La página del proceso abre arriba después de registrarlo |
| 2 | En el celular, Datos, Partes, Fuentes y Notas quedaban debajo de 40 actuaciones (~5.000 px de scroll) | Atajos "Datos · Partes · Fuentes · Notas" bajo el encabezado (solo celular) |
| 3 | El encabezado del proceso no decía quién demanda a quién | "DEMANDANTE contra DEMANDADO" bajo el radicado (y el despacho cuando hay alias) |
| 4 | Consultas mostraba "71 % exitosas" porque un radicado **no encontrado** contaba como falla | Exitosa = la fuente respondió; solo cuenta como falla cuando la fuente no contestó |
| 5 | La prueba del tablero fallaba al repetirla sin reiniciar el CPNU falso (actuación idéntica a la de la corrida anterior) | La prueba usa una anotación única y espera a que termine "Consultar ahora" |

Comprobado también: la ruta `/api/spike/cpnu` en Vercel devolvió `"ok": true` (la Rama responde desde Vercel; el primer intento a veces tarda más de 60 s).

## Repaso de la demo — 29-oct-2026 (madrugada, sesión automática)
Las 28 suites en verde al empezar. Se revisó qué pasa en la demo **si la Rama Judicial está lenta** (el 28-oct se
vio que desde Vercel el primer intento a veces tarda más de 60 s).

| # | Hallazgo | Corrección |
|---|---|---|
| 1 | Ninguna consulta a la Rama tenía tope total: con la Rama lenta, un eslabón del robot podía pasar de 60 s, Vercel lo mataba y **la cadena se rompía: el robot se detenía ese día** (sin correos) | Tope de 52 s por eslabón; no empieza un proceso si quedan menos de 8 s y lo deja al siguiente eslabón |
| 2 | En la demo, **Registrar proceso** o **Consultar ahora** con la Rama lenta podían terminar en la pantalla de error | La consulta se corta a los 42 s: el proceso queda "No consultado — la Rama Judicial respondió muy lento" y el robot lo reintenta |
| 3 | La primera consulta en lote (Pegar radicados / Excel) podía pasar de 60 s con 3 procesos lentos y la barra se detenía con error | Cada llamada termina antes de 50 s; los que no alcanzan siguen en la próxima vuelta |
| 4 | "Ver documentos" podía pasar su tope de 30 s (15 s + reintento de 15 s) | Tope de la ruta a 40 s |

Prueba nueva: `npm run e2e:lenta` (16 verificaciones) + 4 unitarias en `tests/cpnu.test.ts`. 29 suites en verde.


## Repaso de la demo — 29-oct-2026 (mañana, sesión automática)
Recorrido completo de `docs/demo.md` como abogada nueva (registro, recorrido, registrar, pegar radicados, avisos, tablero,
semana, consultas, reportes, equipo, ajustes, planes) en celular (390 px) y computador (1280 px). Sin errores en la consola.

| # | Hallazgo | Corrección |
|---|---|---|
| 1 | En la demo, **Avisos** sale vacío: un bufete recién creado no tiene avisos (lo que ya tenían los procesos al registrarlos no genera avisos) y el paso 4 del guion no muestra nada | Si no hay ningún aviso, Avisos muestra **"Mientras tanto: lo más reciente en tus procesos"** (las 8 últimas actuaciones según la fuente, aclarando que no son avisos) y explica por qué aún no hay avisos. En Inicio, "Últimos cambios" vacío enlaza ahí |
| 2 | En Avisos, dos procesos del mismo juzgado sin alias se veían iguales | El radicado aparece junto a la fecha de la actuación |
| 3 | Ajustes decía "Recibir correo diario", pero esa casilla también apaga el resumen de los lunes | "Recibir correos de Walaw: el correo diario … y el resumen de los lunes" (también en Ayuda) |

Prueba nueva: `npm run e2e:avisos-recientes` (15 verificaciones: orden, máximo 8, sin archivados, sin datos de otro bufete,
respaldo con los procesos del bufete, desaparece cuando hay avisos). 30 suites en verde.

## Repaso de la demo — 29-oct-2026 (7:45 a. m., sesión automática)
Recorrido de `docs/demo.md` como abogada nueva en celular (390 px) y computador (1280 px), con capturas. Sin errores en la
consola ni desbordes. Las 30 suites en verde antes y después.

| # | Hallazgo | Corrección |
|---|---|---|
| 1 | La lista de **Procesos** y **Avisos** solo mostraban radicado y despacho: sin alias, un abogado no reconoce cuál es cuál (los reconoce por las partes) | Bajo el radicado aparece "DEMANDANTE contra DEMANDADO" (y "y N más"), en una línea, en celular y computador, y en cada aviso |
| 2 | En Avisos (celular) el radicado se partía en dos renglones | El radicado no se parte |

Pruebas: 3 verificaciones nuevas en `npm run e2e:procesos` (partes en celular y computador, nada inventado para un
radicado no encontrado) + 5 unitarias (`tests/formato.test.ts`).

## Revisión de seguridad del código nuevo — 29-oct-2026 (sesión de mejoras)
Se revisó lo agregado el 28 y 29 de octubre (pegar radicados e informe, documentos de actuaciones, monitor de
consultas, fuentes por proceso, bienvenida y "¿Te llamamos?", revisión de la tarde, acciones del dueño):
- Todas las rutas y acciones exigen sesión; las de datos usan la sesión del usuario (RLS del bufete).
- Tablas nuevas (`proceso_fuentes`, `solicitudes_llamada`) con RLS, permisos por columna y límite anti-spam.
- `consultas_por_dia` es SECURITY INVOKER (cuenta solo lo del bufete); las funciones del robot solo para el servidor.
- El robot de fuentes adicionales y los documentos no consultan bufetes con la prueba o suscripción vencida.
- Acciones del Panel del dueño (incluida "Marcar atendida") vuelven a comprobar `CORREOS_DUENOS`.
- El cierre anticipado de las 7:40 a. m. sigue funcionando tras separar la ruta del robot (`e2e/robot-tarde.mjs`).
Sin hallazgos.


## Repaso de la demo — 29-oct-2026 (mediodía, sesión automática)
Recorrido de `docs/demo.md` como abogada nueva (registro, recorrido, registrar, compartir, documentos, pegar radicados,
procesos, ¿cuáles me faltan?, avisos, inicio, semana, consultas, reportes, equipo, ajustes, ayuda, planes) en celular
(390 px) y computador (1024, 1280 y 1440 px). Sin errores en la consola ni desbordes. 32 suites en verde antes y después.

| # | Hallazgo | Corrección |
|---|---|---|
| 1 | En computador, la lista de **Procesos** cortaba las partes a ~200 px: se leía "DEMANDANTE contra…" sin el demandado | Las partes ocupan hasta 2 renglones con espacio suficiente; entre 1024 y 1279 px el despacho pasa debajo de las partes (sin columna propia) para que nada se aplaste |
| 2 | A 1024 px la caja de búsqueda de Procesos quedaba de ~50 px (no se veía lo que se escribía) | Búsqueda a todo el ancho y filtros en dos columnas hasta 1280 px |
| 3 | **Consultas → Revisión de hoy**: un radicado que la Rama no encuentra, consultado hoy, salía como "Sin consultar todavía hoy" (contradecía la gráfica) | Cuenta como consultado hoy y se aclara "N no aparece(n) en la fuente" |

Pruebas: +1 verificación en `npm run e2e:procesos` (ancho de las partes en computador) y +2 en `npm run e2e:consultas`.

## Repaso de la demo — 29-oct-2026 (tarde, sesión automática)
Recorrido de `docs/demo.md` como abogada nueva en celular (390 px) y computador (1280 px), con foco en lo agregado hoy
(informe PDF, compartir con el cliente, notificaciones, términos). PDF real del informe revisado página por página.
Sin errores en la consola ni desbordes. 34 suites en verde.

| # | Hallazgo | Corrección |
|---|---|---|
| 1 | Si la Rama no respondió en la última revisión, el **informe** decía "Revisado …" y "revisada por Walaw: …" como si estuviera al día, y el **mensaje al cliente** decía "revisada el …" | El informe muestra arriba "Atención: … las actuaciones pueden no estar al día" (también impreso), la fila pasa a "Último intento" y el pie ya no dice "revisada". El mensaje al cliente dice solo "Según la Consulta de Procesos". Igual para "no encontrado" y "pendiente" |
| 2 | Fechas del informe sin año ("29 de oct, 4:06 p. m."): es un documento que se guarda | Fechas con año en revisión, pie y notas |
| 3 | En el celular, la lista de **Procesos** cortaba el despacho ("Juzgado 001 Civil del Circuito …"): no se sabía la ciudad | Despacho y partes en hasta 2 renglones |
| 4 | Ayuda y guía de la demo no mencionaban Compartir, Informe ni Términos | Nueva pregunta en Ayuda; `docs/demo.md` actualizado |

Pruebas: +7 verificaciones en `npm run e2e:informe`, +1 en `npm run e2e:procesos`, +4 unitarias (`tests/compartir.test.ts`).
Nota: las unitarias fallaron una vez dentro de `probar-todo.sh` y pasaron 4 veces seguidas después; no se reprodujo.

## Repaso de la demo — 29-oct-2026 (noche, sesión automática)
Recorrido de `docs/demo.md` como abogada nueva en celular (390 px) y computador (1280 px), más páginas de error
(404 de una ruta y de un proceso inexistente). Sin errores en la consola ni desbordes. 35 suites en verde.

| # | Hallazgo | Corrección |
|---|---|---|
| 1 | Al tocar el menú o un proceso, la pantalla **no cambiaba** hasta que el servidor respondía. En Vercel (servidor en EE. UU., base de datos en Sudamérica) cada página hace varias consultas y puede tardar 1–2 s: en la demo parece que el toque no funcionó y el abogado vuelve a tocar | Mientras la página llega: **barra delgada arriba** y el **ícono del menú gira** (menú del celular y del computador, listas de Procesos, Avisos, Términos, No consultados y el botón Informe). Solo al navegar dentro de la app: abrir una página desde cero queda igual |

Se probó primero con `loading.tsx` (esqueleto de página), pero también cambiaba las páginas abiertas desde cero
(mostraban primero el esqueleto) y rompía 6 verificaciones de otras suites: se descartó por `useLinkStatus` de Next.

Prueba nueva: `npm run e2e:cargando` (simula un servidor que tarda 2,5 s; 36 verificaciones en celular y computador).

Para después de la demo (no se cambia hoy): poner las funciones de Vercel en São Paulo (`"regions": ["gru1"]` en
`vercel.json`) acercaría el servidor a Supabase y haría cada página más rápida, pero antes hay que confirmar que la
Rama Judicial responde desde esa región.

## Repaso de la demo — 30-oct-2026 (madrugada, sesión automática)
Recorrido de `docs/demo.md` como abogada nueva en celular (390 px) y computador (1280 px), y como **abogado invitado**
(invitación → aceptar → Inicio, Procesos, Avisos, Tu semana, Reportes, Equipo, Ajustes). Sin errores en la consola
ni desbordes. 35 suites en verde antes y después.

| # | Hallazgo | Corrección |
|---|---|---|
| 1 | En **Avisos**, la anotación de la actuación (lo que el abogado necesita leer: "se fija fecha para audiencia…") se cortaba en un renglón con "…" | La anotación se ve completa; el nombre de la actuación y las partes pueden ocupar 2 renglones. En "Mientras tanto" la anotación llega hasta 3 renglones |
| 2 | En **Inicio**, "Últimos cambios" y "Términos publicados" mostraban solo el juzgado: dos procesos del mismo despacho se veían iguales | Debajo aparece el radicado de cada proceso (si no tiene nombre interno) |
| 3 | Al terminar **Pegar radicados** decía "Desde mañana Walaw los revisa cada madrugada", distinto del detalle ("cada madrugada y cada tarde") | Mismo mensaje en los dos: "Desde ahora Walaw los revisa cada madrugada y cada tarde" |

Pruebas: +3 verificaciones en `npm run e2e:avisos`, +1 en `npm run e2e:dashboard`, +1 en `npm run e2e:terminos`.

## Repaso de la demo — 30-oct-2026 (mañana, sesión automática)
Recorrido de `docs/demo.md` como abogada nueva con un bufete de nombre largo, en celular (390 px) y computador (1280 px),
más los Excel de Reportes revisados celda por celda. Sin errores en la consola. 35 suites en verde antes y después.

| # | Hallazgo | Corrección |
|---|---|---|
| 1 | **Tu semana**: "Llevan más tiempo quietos" y "Tus procesos con movimiento" mostraban solo el juzgado (dos del mismo despacho se veían iguales) y no decían hace cuánto | Radicado debajo de cada proceso y "Última actuación hace N meses" en los quietos |
| 2 | **Pegar radicados**: el informe contaba "No encontrados" sin decir qué hacer, y en la lista ese proceso se llamaba solo "Proceso" | Aviso: revisar los 23 dígitos y eliminarlo si está mal; si es un proceso recién repartido, Walaw lo sigue buscando. En la lista y el detalle: "Radicado sin datos en la Rama". Mismo texto en el detalle y en Ayuda |
| 3 | **Carga masiva**: el botón del archivo salía en inglés ("Choose File · No file chosen") según el navegador | Botón propio "Elegir archivo" con el nombre del archivo elegido; "Cargar procesos" se activa al elegirlo |
| 4 | En computador, un **nombre de bufete largo** se salía del menú lateral por encima del borde | Se lee en hasta 2 renglones dentro del menú |

Pruebas: +5 verificaciones en `npm run e2e:procesos`, +1 en `npm run e2e:pegar`, +2 en `npm run e2e:semana`, +2 en `node e2e/movil.mjs`.

## Repaso de la demo — 30-oct-2026 (8 a. m., sesión automática)
Recorrido de `docs/demo.md` como abogada nueva (registro → recorrido de bienvenida → Pegar radicados → Inicio, Procesos,
Avisos, Tu semana, Consultas, Reportes, Equipo, Ajustes, Ayuda, Planes y detalle) en celular (390 px) y computador
(1280 px). También se revisó la app publicada (walaw-ten.vercel.app): todas las páginas públicas responden. 35 suites en verde antes y después.

| # | Hallazgo | Corrección |
|---|---|---|
| 1 | **Procesos en computador**: la fila se resaltaba al pasar el mouse, pero solo el radicado abría el proceso; un clic en las partes, el despacho o el responsable no hacía nada | Un clic en cualquier parte de la fila abre el proceso (con la misma barra de "cargando"). La casilla de selección sigue funcionando sin abrirlo |
| 2 | **Inicio → Actuaciones por semana**: la cifra encima de la barra se partía en dos renglones cuando tenía 2 dígitos ("12" se leía "1" y "2") | La cifra va en un solo renglón (y con punto de miles si llega a 1.000) |
| 3 | Escribir `walaw-ten.vercel.app/login` (lo que muchos escriben por costumbre) daba "página no encontrada" | `/login`, `/entrar`, `/iniciar-sesion` llevan a **Ingresar**; `/signup`, `/registrarse`, `/crear-cuenta` llevan a **Registro** |

Pruebas: +3 verificaciones en `npm run e2e:procesos`, +1 en `npm run e2e:dashboard`.

## Repaso de la demo — 30-oct-2026 (11:45 a. m., sesión automática)
Recorrido de `docs/demo.md` como abogada nueva (registro → bienvenida → Pegar radicados → Inicio, Procesos, Avisos,
Tu semana, Consultas, Reportes, Equipo, Ajustes, Ayuda, Planes, detalle con Compartir y Ver documentos) en celular (390 px)
y computador (1280 px), más la página pública. Sin errores en la consola ni desbordes. 35 suites en verde.

| # | Hallazgo | Corrección |
|---|---|---|
| 1 | El recorrido de bienvenida decía "Bienvenido a Walaw" también a las abogadas | "Te damos la bienvenida a Walaw" |
| 2 | **Inicio** vacío decía "Desde esa misma noche Walaw los revisa", pero Walaw los busca apenas se registran | "Walaw los busca de inmediato en la Rama Judicial, los revisa cada madrugada y cada tarde…" |
| 3 | **Planes**: "Hasta  100  procesos" con espacios de más alrededor del número; y decía "consulta diaria" (Walaw revisa dos veces al día) | Espaciado normal; "Revisión en la Rama Judicial cada madrugada y cada tarde" |
| 4 | **Ajustes → Eliminar bufete** en celular: "Para confirmar, escribe" y el nombre salían en dos columnas | Se lee como una sola frase |

Pruebas: +2 verificaciones en `npm run e2e:simulador`, +1 en `npm run e2e:bienvenida`, +1 en `node e2e/eliminar.mjs`.
Nota de entorno: las pruebas del robot (`e2e:robot`, `e2e:tarde`, `e2e:lenta`, `e2e:notificaciones`) necesitan la base local
recién reiniciada (`npx supabase db reset`) y `ROBOT_HORA_CORREOS=24:00` en `.env.local` si se corren después de las 8 a. m.;
`e2e:push` necesita llaves VAPID de prueba en `.env.local`.
