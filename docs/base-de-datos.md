# Base de datos de Walaw (explicada simple)

La base de datos vive en Supabase (Postgres). La estructura está en `supabase/migrations/`.

## Las tablas

| Tabla | Qué guarda | Ejemplo |
|---|---|---|
| `organizaciones` | Cada bufete cliente: nombre, plan, si está en prueba, cuándo vence la prueba (15 días) | "Bufete Pérez & Asociados", prueba hasta el 10-nov |
| `usuarios` | Las personas que entran a Walaw. Cada una pertenece a un bufete y es **admin** o **abogado** | Ana (admin), Carla (abogada) |
| `invitaciones` | Las invitaciones que el admin envía por correo para sumar abogados. Vencen en 7 días | "carla@bufete.co, pendiente" |
| `procesos` | Los procesos que el bufete vigila: radicado (23 dígitos), fuente, alias, responsable, datos del juzgado y el estado de la última consulta | 05001310300820190045000 · Juzgado 8 Civil Medellín |
| `actuaciones` | Cada movimiento del proceso que publica el juzgado (auto, estado, memorial…). Una "huella" (hash) evita guardar la misma dos veces | 22-jul-2026 · Fijación Estado |
| `notificaciones` | Avisos para cada abogado: "hay una actuación nueva en tu proceso". Si ya la leyó y si ya se le envió el correo | |
| `notas` | Comentarios internos del bufete sobre un proceso | "Llamar al cliente el lunes" |
| `consultas_log` | Bitácora de cada consulta del robot a la Rama Judicial: si salió bien, si falló y por qué, cuánto tardó | |
| `solicitudes_demo` | Contactos que piden una demo desde la página pública | |
| `proceso_fuentes` | Fuentes complementarias activadas en cada proceso (p. ej. Publicaciones procesales) | |
| `solicitudes_llamada` | "¿Te llamamos?": abogados que piden que Walaw los llame. Las ve su bufete y el dueño de Walaw (Panel del dueño); máx. 3 al día por persona | "300 123 4567, en la tarde" |

`usuarios.bienvenida_vista_en`: cuándo vio (o saltó) la persona el recorrido de bienvenida; vacío = se le muestra al entrar.

## La seguridad (lo más importante)
Cada tabla con datos de clientes tiene **seguridad por filas (RLS)**: la base de datos misma
—no solo la pantalla— impide que un bufete vea o cambie datos de otro. Aunque alguien intentara
"hackear" la app, Postgres le respondería que no.

Reglas que quedaron y que se prueban automáticamente (`npm run db:test`, 28 pruebas):
- Un bufete solo ve sus procesos, actuaciones, usuarios y notas.
- Cada abogado ve **solo sus** notificaciones.
- Solo el admin invita abogados y cambia roles. Un abogado no puede volverse admin.
- Nadie puede activarse la suscripción desde la app (eso lo hace Walaw por detrás).
- El responsable de un proceso tiene que ser del mismo bufete.
- Un visitante sin cuenta solo puede dejar una solicitud de demo.
- Las actuaciones solo las escribe el robot (con la llave de servicio).

## Qué pasa al registrarse
1. Alguien se registra con correo y contraseña.
2. Si llegó con una invitación válida (y el mismo correo invitado) → entra al bufete que lo invitó.
3. Si no → se crea su bufete con **15 días de prueba** y queda como **admin**.

## Cómo llegan los cambios a Supabase
Cada vez que se sube una migración a `develop`, GitHub Actions:
1. La prueba en un Postgres desechable (con las 28 pruebas de seguridad).
2. Si todo pasa, la aplica en Supabase usando el secreto `SUPABASE_DB_URL`.
Así nadie tiene que pegar SQL a mano.
