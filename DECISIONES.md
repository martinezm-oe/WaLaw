# DECISIONES — Walaw

Registro de decisiones técnicas, en lenguaje simple. La más reciente va al final.

## D1 · Next.js 15 (no 16) — 2026-10-26
Usamos Next.js 15.5, una versión estable y muy probada con Supabase y Vercel. Tiene todo lo que
necesitamos (App Router, rutas API, middleware). Subir de versión después es fácil.

## D2 · shadcn/ui configurado a mano — 2026-10-26
shadcn/ui no es una librería que se instala: son archivos de componentes que se copian al proyecto.
Normalmente se descargan con un comando, pero el entorno de nube donde trabajo no deja salir a esa
página. Por eso escribí `components.json` y los componentes (`button`, `card`) a mano. El resultado
es idéntico y en el futuro el comando `npx shadcn add ...` funcionará normal en un computador.

## D3 · Fuentes tipográficas del sistema — 2026-10-26
En vez de descargar fuentes de Google, usamos la fuente nativa de cada dispositivo (San Francisco en
iPhone, Roboto en Android, Segoe en Windows). Carga más rápido, se ve profesional y no depende de un
servicio externo.

## D4 · Modo demo mientras no haya Supabase — 2026-10-26
Si las llaves de Supabase no existen, la app no se rompe: detecta que falta la configuración
(`src/lib/supabase/env.ts`) y sigue funcionando. Así puedo avanzar sin esperar las cuentas.

## D5 · Service worker "primero la red" — 2026-10-26
La app es instalable en el celular (PWA). El service worker solo guarda en caché archivos estáticos
(íconos, estilos). Los datos de procesos SIEMPRE se piden frescos: un abogado nunca debe ver una
actuación vieja creyendo que es la actual. Sin internet se muestra una página "Sin conexión".

## D6 · Paleta azul marino sobria — 2026-10-26
Sector legal: colores sobrios (azul marino + blanco + grises), ícono propio con una "W" simple.
No se copia marca de ningún competidor.

## D7 · Probar las fuentes desde GitHub Actions — 2026-10-26
El entorno de nube donde programo no puede salir a internet libremente, y Vercel aún no está conectado.
Para saber si la Rama Judicial responde "desde fuera de Colombia" usé GitHub Actions (servidores de
Microsoft en EE. UU.), que es lo más parecido a Vercel. Quedó como una "sonda" reutilizable:
GitHub → Actions → "Sonda de fuentes judiciales" → Run workflow (se le puede pasar un radicado).

## D8 · Radicados reales sin inventarlos — 2026-10-26
Para probar no se inventó ningún radicado: se tomaron de documentos públicos del portal de la Rama
Judicial (estados en PDF y un escrito publicado). Si no aparecen en CPNU, se reporta "no encontrado".

## D9 · CPNU primero, SAMAI después — 2026-10-26
CPNU tiene API en JSON y no bloquea robots identificados. SAMAI bloquea robots identificados (403) y es
una página ASP.NET más frágil. Recomendación: la demo arranca solo con CPNU; SAMAI espera la decisión de
Oscar (ver `docs/fuentes/samai.md`).

## D10 · El robot asume que la fuente falla seguido — 2026-10-26
En 17 minutos de pruebas CPNU respondió bien, con 502, con 503 y sin responder (40 s). Por eso el
conector reintenta con espera creciente (1 s, 2 s), trata 404 como "no encontrado" y, si aun así falla,
deja el proceso como "no consultado" para el siguiente intento. Nunca se rellena con datos inventados.

## D11 · Seguridad en la base de datos, no solo en la pantalla — 2026-10-26
Cada tabla tiene RLS: Postgres mismo bloquea que un bufete vea datos de otro. Las funciones
`mi_organizacion()` y `soy_admin()` resuelven a qué bufete pertenece quien consulta. Las acciones
delicadas (activar suscripción, escribir actuaciones) solo las hace el servidor con la llave de servicio.

## D12 · Registro = crear bufete; invitación = unirse — 2026-10-26
Un disparador en la base de datos crea el bufete (15 días de prueba, usuario admin) apenas alguien se
registra. Si trae una invitación válida y el correo coincide, entra al bufete que lo invitó. Hacerlo en
la base de datos evita usuarios "huérfanos" si algo falla a mitad de camino.

## D13 · Migraciones automáticas con GitHub Actions — 2026-10-26
Oscar no programa: pegar SQL a mano es propenso a errores. Cada migración se prueba en un Postgres
desechable (28 pruebas de seguridad) y, si pasa, se aplica sola en Supabase con el secreto
`SUPABASE_DB_URL`. Una configuración de 5 minutos, una sola vez.

## D14 · Actuaciones con "huella" (hash) — 2026-10-26
Cada actuación se guarda con una huella única por proceso. Si el robot la vuelve a ver, la base de
datos la rechaza: así nunca hay duplicados ni avisos repetidos.

## D15 · Supabase local para probar de verdad — 2026-10-26
En el entorno de nube se puede correr Supabase completo con Docker (base de datos, login y un buzón de
correo falso). Así el registro, el ingreso y las invitaciones se prueban en un navegador real antes de
publicarlos (`e2e/auth.mjs`). Las llaves locales son las públicas de desarrollo de Supabase.

## D16 · Invitaciones que funcionan aunque no haya correo — 2026-10-26
Si Resend no está configurado, la invitación igual se crea y Walaw muestra el enlace con un botón
"Copiar" para mandarlo por WhatsApp. Cuando haya Resend, además se envía por correo.
Limitación conocida: un correo pertenece a un solo bufete.

## D17 · Confirmación de correo apagada para la demo — 2026-10-26
El correo incluido en Supabase gratis envía muy pocos correos por hora. Para que la demo no se trabe,
se recomienda apagar "Confirm email". La app soporta ambos casos (si está prendido, muestra
"revisa tu correo").

## D18 · Huella por contenido, no por id de la Rama — 2026-10-26
CPNU da un id a cada actuación, pero puede cambiar si el juzgado migra de sistema (vimos procesos
"MIGRADO"). Si usáramos el id, una migración haría que el robot avisara 300 actuaciones "nuevas" que no lo
son. Por eso la huella se calcula con el contenido (fecha, tipo, anotación, fecha de registro).

## D19 · Un radicado = un proceso en Walaw — 2026-10-26
CPNU puede devolver varias entradas para el mismo radicado (primera y segunda instancia). Walaw las une:
muestra los datos del despacho con la actuación más reciente y todas las actuaciones juntas.

## D20 · Pruebas sin depender de la Rama Judicial — 2026-10-26
Como la Rama se cae seguido, las pruebas usan un CPNU falso con la misma estructura de respuestas que
vimos en la real. Así una caída de la Rama nunca rompe el desarrollo.

## D21 · ExcelJS en vez de SheetJS (xlsx) — 2026-10-26 ⚠️ cambio al stack, Oscar puede vetarlo
CLAUDE.md pide `xlsx` (SheetJS). La versión de SheetJS en npm (0.18.5) está desactualizada y tiene una
falla de seguridad conocida al LEER archivos subidos por usuarios; la versión corregida solo se publica en
su propio servidor, que no está disponible desde el entorno donde programo (no podría probarla).
Se usó **ExcelJS** (npm, mantenida, sin esa falla). Todo el manejo de Excel está en `src/lib/excel.ts`:
volver a SheetJS sería cambiar un solo archivo.

## D22 · Carga masiva: primero guardar, luego consultar de a poco — 2026-10-26
Consultar 200 procesos de una vez superaría el tiempo máximo de Vercel (60 s). Los procesos se guardan
al instante como "pendientes" y la pantalla los consulta de 3 en 3 mostrando el avance. Si el abogado
cierra la página, el robot de la madrugada termina el trabajo.

## D23 · Radicados que Excel daña — 2026-10-26
Excel convierte los 23 dígitos en número y los redondea (1,10013E+22). Walaw lo detecta y explica cómo
arreglarlo, en vez de registrar un radicado equivocado. La plantilla ya trae la columna en formato Texto.

## D24 · El robot siempre lee la primera página de actuaciones — 2026-10-26
Antes el robot se saltaba un proceso si la "fecha de la última actuación" no había cambiado (1 llamada).
Al probar descubrí que así se perderían actuaciones registradas hoy con fecha de días atrás (pasa en los
juzgados). Ahora siempre lee la página 1 (2 llamadas por proceso al día). Vale la pena: perder un auto es
justo lo que el abogado nos paga para que no pase.

## D25 · Al abrir un proceso, sus avisos quedan leídos — 2026-10-26
Si el abogado ya vio el proceso, no tiene sentido que el aviso siga "sin leer". Las actuaciones nuevas
siguen resaltadas 7 días para que se distingan en la línea de tiempo.

## D26 · Robot en "eslabones" encadenados — 2026-10-26
Vercel Hobby permite 1 cron al día y 60 s por función. El robot trabaja 45 s, se llama a sí mismo y sigue.
Cada eslabón responde "recibido" de inmediato y trabaja en segundo plano: probé que si quien llama corta
la conexión, la cadena se rompe; con este diseño nunca hay que cortarla.

## D27 · Reserva de procesos en la base de datos — 2026-10-26
Si por error Vercel lanzara el cron dos veces, o dos eslabones coincidieran, cada proceso se reserva por
3 minutos con `FOR UPDATE SKIP LOCKED`: nunca se consulta dos veces el mismo proceso (respeto a la Rama).
El cierre del día (correos) tiene un índice único: imposible enviar dos veces el correo del día.

## D28 · Reintentos con hora límite — 2026-10-26
Si la Rama falla, se reintenta hasta 4 veces cada 10 minutos, pero solo hasta las 7:15 a. m.: los correos
deben salir antes de las 8:00. Lo que no se pudo consultar queda "No consultado" con su motivo.

## D29 · No consultar bufetes vencidos — 2026-10-26
Si la prueba de 15 días venció y no hay suscripción activa, el robot no consulta sus procesos. Ahorra
consultas a la Rama y es un incentivo natural para pagar.

## D30 · Un solo correo al día por abogado — 2026-10-26
El correo agrupa todas las actuaciones nuevas por proceso, con enlace directo. Sale al "cerrar el día"
del robot (antes de las 8:00) en una llamada propia de 60 s, usando el envío por lotes de Resend
(100 correos por llamada). Si no hubo cambios, no se envía nada. Un aviso enviado queda marcado y nunca
se reenvía.

## D31 · La primera consulta nunca genera avisos — 2026-10-26
Un proceso subido por Excel se consulta por primera vez en la madrugada. Su historial completo no son
"novedades": se carga sin avisos. Lo encontré escribiendo la prueba del correo (antes, 50 procesos
subidos = cientos de avisos falsos a las 8 a. m.).

## D32 · Resumen semanal en el mismo cron — 2026-10-26
Vercel Hobby solo permite un cron al día, así que el lunes el cierre del robot envía también el resumen
semanal. Los abogados solo lo reciben si tuvieron movimiento (nada de correos vacíos); los admin
siempre, porque les sirve para supervisar (procesos quietos, no consultados, sin responsable).

## D33 · Gráficas sin librería — 2026-10-26
Las gráficas del tablero son HTML simple (una sola serie, un solo color de la marca): cargan rápido en
celular, se ven bien en modo oscuro, tienen tooltip con mouse y teclado y una vista de tabla para
accesibilidad. Una librería de gráficas habría agregado ~100 KB por dos gráficas sencillas.

## D34 · Precios en un solo archivo — 2026-10-26
Los precios son decisión de Oscar. Quedaron en `src/lib/planes.ts` como sugerencia (3 planes según
número de procesos; anual = 10 meses). Cambiar un precio no requiere tocar ninguna pantalla.

## D35 · Tuteo en toda la app — 2026-10-26
La app ya hablaba de "tú" (formularios, avisos). La página pública mezclaba "usted" y "tú"; se dejó todo en
"tú": cercano pero profesional. Si Oscar prefiere "usted" para el sector legal, es un cambio de textos.

## D36 · Formulario de demo sin cuenta y sin lectura pública — 2026-10-26
Cualquiera puede dejar sus datos (política de inserción para visitantes), pero nadie puede leerlos desde la
app: se ven en Supabase. Un campo trampa invisible frena a los robots de spam sin molestar con captchas.

## D37 · Sin pantalla de carga global en la app — 2026-10-26
Agregué un esqueleto de carga (`loading.tsx`) para toda la app y la prueba completa de regresión
descubrió que rompía "Registrar proceso": el servidor guardaba el proceso pero el navegador se quedaba
en "Registrando…" (interacción de Next.js 15 entre la pantalla de carga y las redirecciones de
formularios). Se quitó. Las pantallas cargan rápido igual; los botones muestran su propio "…cargando".

## D38 · Prueba vencida: decirlo claro y no consultar la Rama — 2026-10-27
Al vencer la prueba el robot ya dejaba de vigilar, pero la app solo decía "tu prueba terminó" y seguía
dejando consultar a mano. Riesgo: un abogado podía creer que lo seguíamos vigilando. Ahora un aviso rojo
dice "Walaw dejó de vigilar tus procesos y no enviará avisos"; no se pueden registrar ni consultar
procesos (los datos guardados se siguen viendo y exportando). Además, "Consultar ahora" ignora clics a
menos de 1 minuto de la consulta anterior del mismo proceso: varios clics no son varias consultas a la Rama.

## D39 · La base de datos aplica los mismos permisos que la app — 2026-10-27
Revisando el código encontré que la regla de seguridad de `procesos` dejaba que cualquier miembro del
bufete, llamando a Supabase directamente (sin la app), eliminara procesos o cambiara datos que trae la
Rama (estado, despacho). Ahora la base de datos solo deja eliminar al admin, y desde la app solo se
pueden escribir alias, responsable y archivado; lo demás lo escribe únicamente el robot.

## D40 · Leer en bloques de 1000 (límite de Supabase) — 2026-10-27
Supabase entrega máximo 1000 filas por consulta aunque se pidan más. Con una prueba de un bufete de
1.100 procesos y 1.500 actuaciones confirmé que los Excel y el tablero se cortaban en 1000 sin avisar, y
que el resumen semanal (que lee todos los bufetes juntos) dejaría bufetes por fuera al crecer Walaw.
Ahora esas lecturas se hacen en bloques de 1000 (`src/lib/supabase/paginar.ts`) hasta traer todo.

## D41 · Política de datos y términos, con aceptación guardada — 2026-10-27
La Ley 1581 de 2012 exige informar cómo se tratan los datos y poder probar la autorización. Se crearon
`/privacidad` y `/terminos` y una casilla obligatoria al registrarse (también al aceptar invitaciones);
la cuenta guarda qué versión aceptó y cuándo. Los datos del responsable (nombre, cédula/NIT, dirección,
correo) se muestran como "pendiente de completar" hasta que Oscar los dé: no se inventan. Los textos
son una base sólida, pero conviene que un abogado los revise antes de cobrar al primer bufete.

## D42 · Panel del dueño y suscripción con fecha de vencimiento — 2026-10-27
Mientras no haya pagos automáticos (Wompi), Oscar cobra por transferencia/Nequi y activa cada bufete desde
`/app/dueno`: plan y meses pagados (1, 3, 6 o 12), renovar (suma desde el vencimiento), +15 días de
prueba, suspender o "activo sin vencimiento" (para su propio bufete). La suscripción guarda su último
día pagado (`suscripcion_hasta`) y vence sola: nadie tiene que acordarse de suspender. El bufete ve un
aviso 7 días antes. Solo ven el panel los correos de la variable `CORREOS_DUENOS` en Vercel; para
cualquier otra persona la página no existe, y cada acción vuelve a comprobarlo en el servidor.

## D43 · Límites de cada plan — 2026-10-27
La página de planes promete "hasta X procesos / Y personas"; ahora la app lo cumple: al registrar, al
subir Excel (entran los que caben y el resto queda como "No cabe en tu plan"), al reactivar archivados
y al invitar. Los archivados no cuentan (no se vigilan) y las invitaciones pendientes sí apartan cupo.
Durante la prueba gratis aplican los límites del Profesional. Los números salen de `src/lib/planes.ts`:
si Oscar cambia los planes, los límites cambian solos. El control está en el servidor de la app (no en
la base de datos): el peor caso de saltárselo es que un bufete vigile más procesos de los que paga.

## D44 · Versiones corregidas de dos sub-librerías — 2026-10-27
`npm audit` marcaba fallas conocidas en `postcss` (dentro de Next.js, solo se usa al publicar con
nuestros propios estilos) y en `uuid` (dentro de ExcelJS). El riesgo real era bajo, pero se forzaron las
versiones corregidas con `overrides` en package.json, sin cambiar de versión mayor de Next.js (eso sí
cambiaría el stack). Resultado: 0 vulnerabilidades en producción y las 16 pruebas pasan.

## D45 · El admin puede eliminar el bufete — 2026-10-27
Derecho de supresión (Ley 1581): en Ajustes, el administrador puede borrar el bufete con todos sus datos y
las cuentas de su equipo. Para evitar accidentes hay que escribir el nombre exacto del bufete y se
recomienda descargar antes los reportes. De paso, la pantalla de ingreso ahora explica cuando un enlace
del correo (recuperar contraseña) ya venció, en vez de no decir nada.

## D46 · Si la Rama cambia su formato, el robot lo dice (y GitHub avisa) — 2026-10-28
Revisando el conector encontré que si la Rama Judicial renombraba campos de su respuesta, el robot no
fallaba: dejaba el proceso "Al día" sin actuaciones nuevas. Un abogado creería que no pasó nada. Ahora
el conector valida la forma de cada respuesta; si cambió, el proceso queda "No consultado" con el motivo
"La Rama Judicial cambió el formato de su respuesta…". Además, un vigía en GitHub Actions consulta cada
día (8:23 a. m.) un radicado público con el mismo conector: si el formato cambió, el flujo falla y GitHub
le envía un correo a Oscar; si la Rama solo está caída, deja una advertencia (pasa seguido). El horario
diario empieza a funcionar cuando el código llegue a `main` (release).

## D47 · Los correos salen a las 7:40 aunque el robot no haya terminado — 2026-10-28
El robot revisa ~20 procesos por eslabón de 45 s (con pausas para no saturar a la Rama): unos 6.000
procesos antes de las 8:00. Si algún día no alcanza (muchos procesos o la Rama muy lenta), antes el
correo esperaba a que terminara y podía llegar tarde. Ahora, desde las 7:40 a. m., el cierre del día
(correos) sale en paralelo y el robot sigue: lo que encuentre después aparece en la app de inmediato y va
en el correo del día siguiente. Sigue habiendo un solo cierre por día. Probado con `e2e/robot-tarde.mjs`.

## D48 · El correo diario avisa los procesos que no se pudieron consultar — 2026-10-28
Si la Rama Judicial no respondía para un proceso, el abogado no recibía nada y podía creer que no hubo
movimiento. Ahora el correo diario incluye "Estos procesos no se pudieron consultar hoy — revísalos
directamente", y sale aunque no haya actuaciones nuevas. Lo recibe el responsable del proceso (o los
administradores si no tiene) y solo de bufetes activos. Respeta a quien desactivó los correos.

## D49 · Freno contra spam en solicitudes de demo — 2026-10-28
El formulario de demo es público y la tabla acepta inserciones con la llave pública de Supabase. Además
del campo trampa del formulario, la base de datos ahora rechaza más de 3 solicitudes por correo por hora y
más de 30 por hora en total. El formulario muestra el motivo.

## D50 · Aviso cuando el historial de un proceso no se cargó completo — 2026-10-28
Al registrar un proceso, Walaw trae hasta 600 actuaciones (15 páginas) para no pasar el tiempo máximo de
Vercel. En procesos larguísimos las más antiguas quedaban por fuera sin que el abogado lo supiera. Ahora
se marca `historial_incompleto` y el detalle lo explica. Las actuaciones nuevas siempre se detectan.

## D51 · Correo automático de fin de la prueba gratis — 2026-10-28
Para que los bufetes no se enteren tarde (y para convertir pruebas en clientes), el cierre del día avisa a
los administradores 3 días antes, el día en que termina y el día siguiente (ya sin vigilancia). El correo
resume lo que Walaw hizo en la prueba (procesos vigilados, actuaciones detectadas) y sugiere el plan más
pequeño donde caben sus procesos. Si existe `CORREO_AVISOS_WALAW`, las respuestas llegan a ese correo.

## D52 · Términos publicados en el Inicio — 2026-10-29
La CPNU trae, en algunas actuaciones, la fecha en que inicia y finaliza un término (traslados, etc.).
Walaw ya las guardaba; ahora el Inicio muestra los que aún no vencen, del más próximo al más lejano. Son
las fechas que publicó el despacho: Walaw no calcula términos (no conoce suspensiones, días hábiles del
despacho ni notificaciones por fuera de la consulta) y lo recuerda en la tarjeta.


## D53 · El correo de la mañana recuerda los términos que vencen hoy o mañana — 2026-10-29
Con las fechas que publica el despacho (no calculadas por Walaw), el correo diario incluye "Términos que
vencen hoy o mañana" para el responsable del proceso (o los admins). Si no hay actuaciones nuevas, el
correo sale igual cuando hay un término por vencer. Recuerda verificarlos en el expediente.

## D54 · Términos al calendario (.ics) — 2026-10-29
Los abogados viven en su calendario. "Agregar a mi calendario" (Inicio) descarga todos los términos en curso
y "Agregar al calendario" (detalle) uno solo, como archivo .ics estándar (Google Calendar, Outlook, iPhone):
evento de día completo el día del vencimiento, recordatorio el día anterior y enlace al proceso. Es una
descarga con sesión (no un enlace público suscribible): así nadie fuera del bufete puede verlos.

## D55 · "Compartir con el cliente" — 2026-10-29
Los abogados le cuentan a su cliente cómo va el proceso, casi siempre por WhatsApp. En el detalle, "Compartir con
el cliente" arma un mensaje editable (partes, radicado, despacho y las 3 últimas actuaciones, con la fecha de la
revisión) y lo envía por WhatsApp o lo copia. No incluye el nombre interno ni las notas del bufete, que pueden
tener cosas que el cliente no debe ver. Nada se envía solo: el abogado decide.

## D56 · Informe del proceso para imprimir o guardar en PDF — 2026-10-29
Detalle → "Informe (imprimir o PDF)": página limpia con partes, radicado, datos del despacho, términos en curso y
todas las actuaciones, pensada para papel (márgenes, sin menús ni avisos de la app). Se guarda como PDF desde el
diálogo de impresión del navegador: sin librerías nuevas. Por defecto es para el cliente (sin nombre interno ni
notas); un enlace los incluye para uso interno.

## D57 · Notificaciones en el celular (Web Push) — 2026-10-29
Walaw es una PWA: con Web Push el abogado recibe en el celular "3 actuaciones nuevas en 2 de tus procesos" aunque
no tenga la app abierta (en iPhone, con la app agregada a la pantalla de inicio). Va también en la revisión de la
tarde, que no manda correo. Una sola notificación por persona y por revisión; cada aviso se notifica una vez
(`notificaciones.enviada_push`). Se usa la librería `web-push` (código abierto, sin servicio pago). Las llaves VAPID
las genera el dueño en su navegador desde el Panel del dueño, para que la privada nunca pase por un chat. Sin
llaves, la opción no aparece y no se envía nada.


## D58 · Proceso nuevo sin actuaciones no es un error; SAMAI "próximamente" — 2026-12-16
Oscar registró un proceso nuevo (2026) y Walaw lo mostraba "No consultado: la fuente respondió HTTP 404". Verificado
desde Vercel con la Rama real: el radicado existe, pero al pedir sus actuaciones la CPNU responde 404 con "No se
encontraron Actuaciones para el Proceso". Ahora eso cuenta como proceso consultado con 0 actuaciones (sigue vigilado y
avisará la primera actuación); cualquier otro 404 sigue siendo error. Además, como la consulta en SAMAI aún no existe
(pendiente 5), la opción aparece deshabilitada como "próximamente" y el servidor no registra procesos con esa fuente:
era fácil elegirla por error para un radicado de la Rama.

## D59 · Funciones de Insolvencia OS: se reconstruyen, no se fusiona el código — 2026-12-16
Oscar pidió incorporar lo más útil del repositorio "Insolvencia OS" (Python/Streamlit/Google Sheets). Fusionar los
códigos dejaría dos apps a medias, sin la seguridad por bufete (RLS) ni las pruebas de Walaw. Se reconstruyen las
funciones en Walaw por fases (ver `docs/analisis/integracion-insolvencia-os.md`). Para poder probarlas de punta a
punta aunque el entorno de programación no pueda levantar Docker, las pruebas completas corren también en GitHub
Actions (`.github/workflows/e2e.yml`).

## D60 · Clientes: ficha propia, un cliente por proceso — 2026-12-16
Fase 1 de D59. Cada proceso tiene como máximo un cliente (`procesos.cliente_id`); la mayoría de bufetes piensa "este
proceso es de este cliente" y así la ficha y los mensajes quedan simples. Si se necesitan varios clientes por proceso
(litisconsortes) se cambia a una tabla intermedia más adelante. Los datos del cliente son datos personales (Ley 1581):
quedan aislados por bufete con RLS, solo el admin puede borrar, y al borrar un cliente sus procesos no se pierden.
Los portales oficiales (RUES, Procuraduría, SIMIT, consulta por nombre de la Rama) se dejan como enlaces: piden
captcha y no se automatizan. Los mensajes al cliente nunca incluyen el alias ni las notas internas.

## D61 · Agenda compartida del bufete, horas en Colombia — 2026-12-16
Fase 2 de D59. La agenda es del bufete (todos la ven y la editan, como un tablero de audiencias); cada compromiso
tiene un responsable y el filtro "Solo los míos". Las horas se escriben y se muestran en hora de Colombia (UTC-5,
sin horario de verano) y se guardan en UTC. No se sincroniza en vivo con Google Calendar (requeriría permisos de
OAuth sobre la cuenta de cada abogado): se exporta un .ics, igual que los términos. Los términos que publican los
despachos no se copian a la agenda (siguen saliendo de las actuaciones, D-términos) para no duplicar ni inventar
fechas; se muestran al lado. Borrar un proceso borra sus compromisos; borrar un cliente o un usuario solo los desliga.

## D62 · Cobros en el panel del dueño; los pagos son datos del dueño, no del bufete — 2026-12-16
Fase 3 de D59. En vez de fusionar el panel "Superadministrador" de Insolvencia (Streamlit + Google Sheets), se
reconstruyó lo útil sobre el panel del dueño que Walaw ya tenía: indicadores con ingreso mensual (MRR), registrar
pago (que además renueva la vigencia, para no hacer dos pasos), historial y respaldo CSV. La tabla `pagos` tiene RLS
activo y SIN políticas, y se le revocan todos los permisos a los usuarios: solo la llave de servicio del panel del
dueño la lee y escribe (son datos de la plataforma, no del bufete). No se maneja "valor mensual por firma" ni "días de
gracia" como Insolvencia: Walaw usa los precios fijos de los planes (`planes.ts`) y el estado de suscripción que ya
existía. Las credenciales de administrador no se fabrican: cada quien entra con su propia cuenta; ser "dueño" se
decide por el correo en `CORREOS_DUENOS`, y ser administrador del bufete por el rol del usuario.
