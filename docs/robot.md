# Robot diario

| Qué | Dónde |
|---|---|
| Programación | `vercel.json` → `0 9 * * *` (UTC) = **4:00 a. m. hora Colombia**. En el plan Hobby, Vercel lo lanza en algún momento entre las 4:00 y las 4:59. |
| Ruta | `GET /api/cron/robot` (protegida con `CRON_SECRET`; Vercel la envía sola) |
| Lógica | `src/lib/robot.ts` + `src/lib/vigilancia.ts` |
| Base de datos | `robot_tomar_procesos()`, `robot_ejecuciones` (migración `…003_robot.sql`) |

## Cómo trabaja
1. Vercel llama a la ruta. Esta responde de inmediato ("recibido") y trabaja en segundo plano.
2. Durante ~45 segundos toma procesos de a 5 (reservándolos 3 minutos para que nadie más los tome)
   y los consulta uno por uno: búsqueda + página 1 de actuaciones (+ detalle si hubo movimiento).
3. Si queda trabajo, se llama a sí misma (siguiente "eslabón"). Así nunca pasa del límite de 60 s de Vercel.
4. Orden: primero los nunca consultados, luego los consultados hace más tiempo.
5. **Si la Rama falla**, el proceso queda "No consultado" (conserva sus datos) y se reintenta hasta 4 veces,
   con 10 minutos entre intentos, **hasta las 7:15 a. m.** Después se cierra el día.
6. **Cierre del día** (una sola vez, garantizado por la base de datos): ahí se envían los correos diarios.

## Qué NO consulta
- Procesos archivados.
- Procesos de bufetes con la prueba vencida o la suscripción vencida/cancelada (no gasta consultas en quien no paga).

## Cuántas consultas hace
~2 llamadas por proceso al día (3 si hubo movimiento), con 300 ms de pausa entre llamadas.
Unos 40 procesos por eslabón → 500 procesos ≈ 13 eslabones ≈ 10 minutos.

## Pruebas
`node e2e/robot.mjs` (con Supabase local + CPNU falso), 17 pruebas:
cadena de eslabones, cada proceso una sola vez, archivados fuera, 401 sin secreto, cierre único,
Rama caída y recuperada (reintentos), Rama caída toda la madrugada (4 intentos y se rinde ordenadamente).

## Variables solo para pruebas (NO poner en Vercel)
`ROBOT_PRESUPUESTO_MS`, `ROBOT_ESPERA_MS`, `ROBOT_SEGUNDOS_REINTENTO`, `ROBOT_REINTENTAR_SIEMPRE`.
