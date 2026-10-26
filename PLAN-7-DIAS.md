# Plan de 7 días — Walaw MVP

Meta: el día 7 tener una plataforma funcionando en una URL pública, con datos reales, lista para hacer la
demo al bufete y venderle una suscripción mensual o anual.

**Cómo usar este plan:** cada bloque `PROMPT` se copia tal cual en Claude Code. Claude Code lee `CLAUDE.md`
automáticamente, así que ya conoce el stack y el flujo Git. Tú apruebas el plan que te proponga, pruebas
en el navegador y le dices qué ajustar.

En paralelo, durante la semana, seguimos documentando Monolegal con Claude en Chrome para afinar detalles.

---

## Día 0 — Preparación (tú, ~45 min, sin código)

1. Renombrar el repo: GitHub → `wala` → Settings → General → Repository name → `walaw` → Rename.
2. Crear cuentas gratis entrando con tu GitHub:
   - **Supabase** (supabase.com) → New project → nombre `walaw`, región más cercana (São Paulo o us-east).
     Guarda la contraseña de la base de datos en un lugar seguro.
   - **Vercel** (vercel.com) → Import project → elegir `walaw`.
   - **Resend** (resend.com) → crear API key.
3. Subir `CLAUDE.md` y este `PLAN-7-DIAS.md` a la raíz del repo.
4. Dar las llaves a Claude Code cuando las pida (van en `.env.local`, nunca en el código):
   `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`,
   `RESEND_API_KEY`, `CRON_SECRET`.

---

## Día 1 — Cimientos + prueba de fuego del robot

### feature/setup
```
PROMPT: Lee CLAUDE.md. Crea la rama develop desde main si no existe y súbela. Luego, desde develop, crea
feature/setup e inicializa el proyecto: Next.js (App Router, TypeScript), Tailwind, shadcn/ui, cliente de
Supabase (server y browser), estructura de carpetas, .env.example, configuración PWA básica (manifest e
íconos genéricos) y una página de inicio simple "Walaw". Primero muéstrame el plan.
```

### feature/spike-cpnu (lo más importante de la semana)
```
PROMPT: Crea feature/spike-cpnu. Necesito comprobar que podemos consultar la Consulta de Procesos Nacional
Unificada (CPNU). Haz una ruta API /api/spike/cpnu?radicado=XXXXXXXXXXXXXXXXXXXXXXX que consulte el radicado,
obtenga el detalle y la lista de actuaciones, y devuelva un JSON limpio. Pruébalo con un radicado real de la
jurisdicción ordinaria. Documenta en docs/fuentes/cpnu.md los endpoints exactos, los campos que devuelve y
cualquier limitación (bloqueos, tiempos de respuesta). Haz lo mismo investigando SAMAI en docs/fuentes/samai.md.
```

> ⚠️ **Riesgo a validar hoy:** que las fuentes respondan desde los servidores de Vercel (fuera de Colombia).
> Si bloquean, Claude Code propone un plan B antes de seguir. Todo lo demás depende de esto.

Al final del día: merge a develop y Vercel publica una URL de prueba.

---

## Día 2 — Usuarios, bufetes y base de datos

### feature/db-schema
```
PROMPT: Crea feature/db-schema. Implementa como migraciones de Supabase el modelo de datos de CLAUDE.md, con
RLS para que cada organización solo vea sus datos. Explícame en palabras simples qué hace cada tabla.
```

### feature/auth
```
PROMPT: Crea feature/auth. Registro e inicio de sesión con correo y contraseña (Supabase Auth). Al
registrarse se crea la organización (bufete) con 15 días de prueba y el usuario queda como admin. El admin
puede invitar abogados por correo. Protege todas las rutas /app/*. Layout de la app con menú lateral en
computador y menú inferior en celular.
```

---

## Día 3 — Registrar procesos y consultarlos

### feature/registro-procesos
```
PROMPT: Crea feature/registro-procesos. Pantalla "Procesos": listado con búsqueda por radicado, filtros
(fuente, responsable, estado) y orden por último cambio. Botón "Registrar proceso" (radicado de 23 dígitos
validado, fuente, alias, responsable). Carga masiva subiendo un Excel con plantilla descargable. Al
registrar, se hace la primera consulta inmediata a la fuente y se guardan las actuaciones.
```

### feature/conectores
```
PROMPT: Crea feature/conectores. Convierte el spike en un módulo src/lib/fuentes/ con una interfaz común
(consultarProceso(radicado) → { datos, actuaciones }) y una implementación para CPNU y otra para SAMAI.
Incluye reintentos con backoff, pausa entre consultas y registro en consultas_log.
```

---

## Día 4 — El corazón: detalle del proceso y robot diario

### feature/detalle-proceso
```
PROMPT: Crea feature/detalle-proceso. Vista de un proceso: datos generales (despacho, partes, clase), línea
de tiempo de actuaciones (las nuevas resaltadas), botón "consultar ahora", notas internas del bufete y
responsable asignado.
```

### feature/robot-diario
```
PROMPT: Crea feature/robot-diario. Un Vercel Cron diario a las 4:00 a. m. hora Colombia que recorra todos
los procesos activos, consulte su fuente, compare actuaciones por hash, guarde las nuevas y genere
notificaciones. Protegido con CRON_SECRET. Debe procesar por lotes para no pasar el tiempo límite de la
función. Los que fallen quedan como "no consultado" y se reintentan. Pantalla "Procesos no consultados".
```

---

## Día 5 — Notificaciones

### feature/notificaciones
```
PROMPT: Crea feature/notificaciones. 1) Bandeja de notificaciones en la app con contador de no leídas.
2) Correo diario con Resend (antes de las 8 a. m.) a cada abogado, con SOLO sus procesos que cambiaron,
agrupados, con enlace a cada proceso. Si no hubo cambios, no se envía. 3) Preferencias: activar o
desactivar correos.
```

### feature/resumen-semanal
```
PROMPT: Crea feature/resumen-semanal. Correo semanal (lunes) con el resumen de movimientos de la semana por
abogado y un resumen general para el admin del bufete. Reutiliza el cron diario: el lunes también envía el
resumen, para no gastar un segundo cron.
```

---

## Día 6 — Lo que vende: estadísticas, reportes y planes

### feature/dashboard
```
PROMPT: Crea feature/dashboard. Página de inicio de la app con: total de procesos, cambios de hoy y de la
semana, procesos sin movimiento en +30 días, procesos por responsable y por fuente, gráfica de actuaciones
por semana. Debe verse muy bien en celular.
```

### feature/reportes
```
PROMPT: Crea feature/reportes. Exportar a Excel: todos los procesos, actuaciones por rango de fechas, y el
informe de registro (qué procesos tiene cada abogado). Acciones masivas: asignar responsable, archivar y
eliminar varios procesos a la vez.
```

### feature/landing-y-planes
```
PROMPT: Crea feature/landing-y-planes. Landing pública profesional para Walaw (propuesta de valor, cómo
funciona, preguntas frecuentes) y página de planes: mensual y anual (con descuento anual), según número de
procesos. Botón "Solicitar demo" que guarde el contacto. Sin pasarela de pago todavía. En la app, banner
con los días de prueba restantes.
```

---

## Día 7 — Pulir y lanzar v1.0.0

```
PROMPT: Crea feature/qa-final. Revisa toda la app en tamaño celular y computador: errores, textos,
estados vacíos, cargas lentas. Verifica que la PWA se pueda instalar. Crea un bufete demo con 10-15
procesos reales y usuarios de prueba. Lista lo que encontraste y corrígelo.
```
```
PROMPT: Prepara la versión v1.0.0: crea release/v1.0.0 desde develop, actualiza README y CHANGELOG,
haz merge --no-ff a main, crea el tag v1.0.0 y haz merge de vuelta a develop.
```

Luego, tú: ensayar la demo de 10 minutos (registro → cargar procesos → ver actuaciones → notificación →
dashboard → exportar Excel → planes).

---

## Costos

| Etapa | Servicios | Costo |
|---|---|---|
| Construcción y demo | Vercel Hobby + Supabase Free + Resend Free + URL `walaw.vercel.app` | **$0** |
| Cuando el bufete pague | Vercel Pro (~US$20/mes) + Supabase Pro (~US$25/mes) + dominio | ~US$45-50/mes |

- **Vercel Hobby no permite uso comercial.** Sirve para construir y hacer la demo, pero en cuanto cobres hay que pasar a Pro.
- **Supabase Free pausa el proyecto tras 1 semana sin actividad.** El robot diario lo mantiene activo, pero para clientes que pagan conviene Pro: tiene backups diarios y no se pausa.
- **Resend Free permite 100 correos al día.** Alcanza para un bufete pequeño.

Esos ~US$50/mes los cubre la suscripción del primer cliente. Cóbralos dentro del precio.
