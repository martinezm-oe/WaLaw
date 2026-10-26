# PROGRESO — Walaw

> Última actualización: 2026-10-26 (Día 1)

## PENDIENTES DE OSCAR

Nada de esto bloquea el trabajo de hoy, pero sí las features de los días 2 en adelante.

1. **Crear proyecto en Supabase** (≈10 min) — bloquea probar `feature/db-schema` y `feature/auth` con datos reales.
   1. Entra a https://supabase.com → *Sign in with GitHub*.
   2. *New project* → nombre `walaw`, región **São Paulo (sa-east-1)**, inventa una contraseña de base de datos y guárdala.
   3. Cuando termine de crear: *Project Settings → API*. Copia **Project URL**, **anon public** y **service_role**.
   4. sb_publishable_K9NKIqbWJFikQWK5FgMZJg_lfoQ1v5s - Publishable key
   5. sb_secret_ARP9UncRl1N3haLrLkgu3g_71I2u3U7 - Secret keys
   6. Pégalas en Vercel (paso 2.4), no en el chat ni en GitHub.
2. **Conectar el repo a Vercel** (≈5 min) — EN CURSO (26-oct): proyecto creado, rama de producción = `develop`, framework = Next.js. Falta la prueba del punto 2.5.
   1. Entra a https://vercel.com → *Sign in with GitHub*.
   2. *Add New → Project* → elige `WaLaw` → *Import* (no cambies nada) → *Deploy*.
   3. *Settings → Git → Production Branch*: escribe `develop` y guarda (así la URL pública muestra la última versión mientras construimos; `main` queda para versiones finales).
   4. *Settings → Environment Variables*: agrega `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` (del paso 1.3) y `CRON_SECRET` (cualquier frase larga inventada, p. ej. 40 letras al azar).
   5. Cuando termine, abre `https://<tu-proyecto>.vercel.app/api/spike/cpnu?radicado=05001310300820190045000` y dime si ves datos (`"ok": true`) o un error. **Esta es la prueba que decide si el robot puede vivir en Vercel** (ver `docs/fuentes/cpnu.md`).
3. **Darme 2–3 radicados reales de tus procesos** (opcional para hoy; los necesito para la demo del día 7) y uno de lo contencioso administrativo si decides incluir SAMAI.
4. **Resend** (≈5 min) — bloquea `feature/notificaciones` (día 5). https://resend.com → *API Keys → Create* → pégala en Vercel como `RESEND_API_KEY`.
5. **Decidir sobre SAMAI** (1 min, decisión de negocio) — SAMAI bloquea a los robots que se identifican como tales. Elige una:
   - a) Escribir al Consejo de Estado (`cetic@consejodeestado.gov.co`) pidiendo autorización para consultar con un robot. Lo más limpio.
   - b) Consultar SAMAI simulando un navegador. Funciona, pero es saltarse un filtro que pusieron a propósito.
   - c) **(Recomendado)** Hacer la demo solo con CPNU y decidir SAMAI después.
   Detalle en `docs/fuentes/samai.md`.

## Tabla de features

| Feature | Estado | Rama | Notas |
|---|---|---|---|
| Rama `develop` | hecha | `develop` | Creada desde `main`. |
| Setup del proyecto | hecha | `feature/setup` | Next.js 15 + TS + Tailwind 4 + shadcn/ui + Supabase (clientes listos, sin llaves) + PWA. Lint y build OK. |
| Spike CPNU / SAMAI | hecha | `feature/spike-cpnu` | CPNU funciona desde EE. UU.: proceso real completo (309 actuaciones, 7,7 s). Riesgo: la fuente se cae a ratos (502/503). SAMAI bloquea robots: decisión de Oscar (pendiente 5). Falta confirmar desde Vercel (pendiente 2.5). Ver `docs/fuentes/`. |
| Esquema BD (migraciones) | pendiente | `feature/db-schema` | Se puede escribir sin llaves; aplicarlo requiere Supabase. |
| Autenticación | pendiente | `feature/auth` | |
| Registro de procesos | pendiente | `feature/registro-procesos` | |
| Conectores | pendiente | `feature/conectores` | |
| Detalle de proceso | pendiente | `feature/detalle-proceso` | |
| Robot diario | pendiente | `feature/robot-diario` | |
| Notificaciones | pendiente | `feature/notificaciones` | Requiere Resend. |
| Resumen semanal | pendiente | `feature/resumen-semanal` | |
| Dashboard | pendiente | `feature/dashboard` | |
| Reportes | pendiente | `feature/reportes` | |
| Landing y planes | pendiente | `feature/landing-y-planes` | |
| QA final | pendiente | `feature/qa-final` | |
| Release v1.0.0 | pendiente | `release/v1.0.0` | Solo cuando Oscar lo pida. |
