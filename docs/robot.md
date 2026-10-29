# Robot diario (dos revisiones al día)

| Qué | Dónde |
|---|---|
| Programación | `vercel.json` → madrugada `0 9 * * *` (UTC) = **4:00 a. m. hora Colombia**; tarde `0 20 * * *` (UTC) = **3:00 p. m.**. En el plan Hobby, Vercel lanza cada una en algún momento dentro de esa hora (4:00–4:59 y 3:00–3:59). |
| Rutas | `GET /api/cron/robot` (madrugada) y `GET /api/cron/robot-tarde` (tarde), protegidas con `CRON_SECRET` (Vercel lo envía solo) |
| Lógica | `src/lib/robot-ruta.ts` (la cadena de eslabones, igual para los dos turnos) + `src/lib/robot.ts` + `src/lib/vigilancia.ts` |
| Base de datos | `robot_tomar_procesos()`, `robot_ejecuciones` (migraciones `…003_robot.sql` y `…008_revision_tarde.sql`, que agrega la columna `turno`) |

## La revisión de la tarde (3:00 p. m.)
Funciona igual que la de la madrugada (eslabones, reservas, reintentos), con estas diferencias:
- **Qué consulta**: los procesos cuya última consulta fue **antes del mediodía** de hoy. Lo que alguien consultó a mano
  después del mediodía no se repite. (Si se lanza antes del mediodía —solo en pruebas o a mano— el corte es el momento
  en que arrancó, para no consultar en bucle.)
- **Reintentos**: hasta las **5:30 p. m.**
- **Sin correos**: al terminar solo anota `tarde_cerrada` (una vez por día). Lo nuevo queda en **Avisos** al instante y,
  como aún no se ha enviado por correo, sale en el **correo diario de la mañana siguiente**. Así se cuida el límite de
  100 correos/día del plan gratis de Resend.
- **Si Vercel la lanza dos veces**, la segunda no hace nada (ya está `tarde_cerrada`).
- **Carga para la Rama**: duplica las consultas diarias (~4 llamadas por proceso al día). Se mantienen las pausas de
  300 ms entre llamadas. Si la Rama se queja o se satura, basta con quitar el segundo cron de `vercel.json`.

## Cómo trabaja
1. Vercel llama a la ruta. Esta responde de inmediato ("recibido") y trabaja en segundo plano.
2. Durante ~45 segundos toma procesos de a 5 (reservándolos 3 minutos para que nadie más los tome)
   y los consulta uno por uno: búsqueda + página 1 de actuaciones (+ detalle si hubo movimiento).
3. Si queda trabajo, se llama a sí misma (siguiente "eslabón"). Así nunca pasa del límite de 60 s de Vercel.
   **Tope duro de 52 s por eslabón** (contado desde que llega la llamada, incluida la espera de reintentos):
   ninguna llamada a la Rama pasa de ahí y no se empieza un proceso si quedan menos de 8 s (se libera para el
   siguiente eslabón). Si Vercel matara un eslabón a mitad, la cadena se rompería y el robot se detendría ese día.
   Una consulta que no alcanza queda "No consultado" con el mensaje *"La Rama Judicial respondió muy lento…"* y se
   reintenta como cualquier falla. Lo mismo vale fuera del robot: registrar un proceso y "Consultar ahora" cortan la
   consulta a los 42 s, y la primera consulta en lote (`/api/procesos/consultar-pendientes`) a los 50 s.
   Prueba: `npm run e2e:lenta` (CPNU falso con 1,5 s y 5 s por respuesta; `ROBOT_LIMITE_MS=12000` acorta el tope).
4. Orden: primero los nunca consultados, luego los consultados hace más tiempo.
5. **Si la Rama falla**, el proceso queda "No consultado" (conserva sus datos) y se reintenta hasta 4 veces,
   con 10 minutos entre intentos, **hasta las 7:15 a. m.** Después se cierra el día.
6. **Cierre del día** (una sola vez, garantizado por la base de datos): ahí se envían los correos diarios
   (y los lunes, el resumen semanal).
7. **Si se hace tarde**: desde las **7:40 a. m.** el cierre sale en paralelo aunque queden procesos, para
   que el correo llegue antes de las 8:00. La cadena sigue; lo que encuentre después se ve en la app y va
   en el correo del día siguiente.
8. **Si la Rama cambia el formato** de sus respuestas, el conector no lo disimula: el proceso queda
   "No consultado" con el motivo "La Rama Judicial cambió el formato de su respuesta…". Además el flujo
   de GitHub **"Vigía de la Rama Judicial"** lo revisa cada día a las 8:23 a. m. y falla (avisando por correo).

## Cómo saber si corrió
En la app, **Panel del dueño → Robot**: por cada día de la última semana muestra si la madrugada
cerró, a qué hora, cuántas consultas, errores, actuaciones nuevas y correos, y si falló el envío; y en una
segunda línea, lo mismo de la revisión de la tarde (sin correos).

## Qué NO consulta
- Procesos archivados.
- Procesos de bufetes con la prueba vencida o la suscripción vencida/cancelada (no gasta consultas en quien no paga).

## Cuántas consultas hace
~2 llamadas por proceso al día (3 si hubo movimiento), con 300 ms de pausa entre llamadas.
Entre 20 y 40 procesos por eslabón según lo rápida que esté la Rama → 500 procesos ≈ 10–20 minutos.
**Capacidad**: entre ~6.000 y ~12.000 procesos entre las 4:00 y las 7:40 a. m. Si Walaw se acerca a esa
cifra, la siguiente mejora es consultar 2–3 procesos en paralelo (con cuidado de no saturar a la Rama).

**Publicaciones Procesales** (si el proceso la tiene activa): cuando ya no queda nada de la CPNU en el turno,
el mismo eslabón sigue con la cola `robot_tomar_fuentes` (una vez por proceso y por revisión, ordenada por
radicado para que los procesos del mismo juzgado compartan 1 búsqueda durante 10 minutos) + 1 llamada por
publicación de los últimos 5 días. Tope de 25 s por llamada y 55 s por eslabón. Si falla, el proceso no queda
"no consultado". Los eslabones que esperan reintentos de la CPNU no la tocan. Ver `docs/fuentes/publicaciones.md`.

## Pruebas
`npm run e2e:tarde` (`e2e/revision-tarde.mjs`), 17 pruebas: la tarde repite lo de la mañana una sola vez, en
varios eslabones; no repite lo consultado después del mediodía; crea avisos sin enviar correos; no se repite si
Vercel la lanza dos veces; y el correo de la mañana siguiente incluye lo que encontró.

`node e2e/robot.mjs` (con Supabase local + CPNU falso), 17 pruebas:
cadena de eslabones, cada proceso una sola vez, archivados fuera, 401 sin secreto, cierre único,
Rama caída y recuperada (reintentos), Rama caída toda la madrugada (4 intentos y se rinde ordenadamente).

## Variables solo para pruebas (NO poner en Vercel)
`ROBOT_PRESUPUESTO_MS`, `ROBOT_ESPERA_MS`, `ROBOT_SEGUNDOS_REINTENTO`, `ROBOT_REINTENTAR_SIEMPRE`,
`ROBOT_HORA_CORREOS` (en pruebas `24:00` = nunca; `e2e/robot-tarde.mjs` se corre con `00:00`).
