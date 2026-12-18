# CLAUDE.md — Walaw

Plataforma web (PWA) de **vigilancia de procesos judiciales** para bufetes de abogados en Colombia.
El abogado registra sus radicados (23 dígitos), un robot consulta diariamente las fuentes oficiales
(CPNU de la Rama Judicial, SAMAI), detecta actuaciones nuevas y notifica antes de las 8:00 a. m.

El dueño del producto (Oscar) NO programa: tú escribes todo el código. Explica en español y en lenguaje
simple qué hiciste y por qué al final de cada tarea.

## Stack (no cambiar sin preguntar)

- **Next.js 15 (App Router) + TypeScript + Tailwind 4 + shadcn/ui**
- **Supabase**: Postgres, Auth, Row Level Security
- **Vercel**: hosting + Cron Jobs (Hobby: máximo 1 ejecución diaria por cron)
- **Resend**: correos transaccionales vía API HTTP, sin SDK (free: 100/día)
- **PWA**: manifest + service worker, instalable en celular
- Exportes a Excel: `exceljs`
- Idioma de la UI: español (Colombia). Zona horaria: America/Bogota.

## Comandos

- Instalar: `npm ci` · Desarrollo: `npm run dev`
- Lint: `npm run lint` · Tipos: `npx tsc --noEmit`
- Pruebas unitarias: `npm test` (Vitest) · Build: `npm run build`
- Migraciones y RLS en un Postgres desechable: `npm run db:test`
- Pruebas de punta a punta: `npm run e2e:<nombre>` (necesitan la app y Supabase local; en CI corren solas)
- El CI (`.github/workflows/ci.yml`, Node 22) corre lint, tipos, pruebas y build en cada push.

## Flujo Git (OBLIGATORIO)

```
main      ← solo versiones finales (releases con tag vX.Y.Z). NUNCA commits directos.
develop   ← rama de integración. Todo lo terminado llega aquí.
feature/* ← una rama por funcionalidad, creada desde develop.
release/* ← preparación de una versión antes de pasar a main.
fix/*     ← corrección de un error, creada desde develop.
chore/*   ← mantenimiento y configuración (sin cambios de funcionalidad), desde develop.
docs/*    ← solo documentación, desde develop.
hotfix/*  ← corrección urgente sobre main; se mezcla a main y de vuelta a develop (solo si Oscar lo pide).
```

Reglas:
1. Antes de empezar cualquier tarea: `git checkout develop && git pull`, luego crea la rama con el prefijo
   que corresponda al tipo de trabajo: `git checkout -b <prefijo>/<nombre-en-kebab-case>`, donde el prefijo es
   `feature/` (funcionalidad), `fix/` (error), `chore/` (mantenimiento/configuración) o `docs/` (documentación).
   Excepción: `hotfix/` sale de `main` y solo si Oscar lo pide (ver tabla de ramas).
2. Commits pequeños y frecuentes con **Gitmoji oficial** (gitmoji.dev):
   - ✨ `:sparkles:` nueva funcionalidad · 🐛 `:bug:` corrección · 📝 `:memo:` docs
   - 💄 `:lipstick:` UI/estilos · ♻️ `:recycle:` refactor · ✅ `:white_check_mark:` tests
   - 🗃️ `:card_file_box:` base de datos/migraciones · 🔧 `:wrench:` configuración
   - 🎉 `:tada:` inicio de proyecto · 🔖 `:bookmark:` release · 🔒️ `:lock:` seguridad
   - Formato: `✨ feat(procesos): registrar proceso por radicado`
3. Al terminar la feature: correr `npm run lint` y `npm run build`. Si pasan, merge a develop:
   `git checkout develop && git merge --no-ff feature/<nombre> -m "🔀 merge feature/<nombre> into develop" && git push`
4. **Nunca** tocar `main` sin que Oscar lo pida explícitamente. Para una versión:
   `release/vX.Y.Z` desde develop → ajustes finales (CHANGELOG, versión en package.json) → merge `--no-ff` a main
   → merge de vuelta a develop. En sesiones en la nube no se pueden subir tags: al terminar, pídele a Oscar
   que cree el Release `vX.Y.Z` sobre `main` desde GitHub (Releases → Draft a new release).
5. Nunca subir secretos. Variables en `.env.local` (ignorado) y `.env.example` (sin valores) versionado.
6. En la nube, `gh pr` no funciona (usa GraphQL). Los merges se hacen con git y push a la rama destino.

## Equipo de subagentes

Los roles viven en `.claude/agents/` (product-owner, backend, frontend, qa-reviewer, security, devops).
Antes de cada tarea leen `CLAUDE.md` y `.claude/learnings/<rol>.md`. Las lecciones aprendidas
(Regla 4B) solo las escribe el `product-owner`. Ningún subagente edita `.claude/agents/*.md` sin aprobación humana.

## Forma de trabajar

- Antes de codificar una feature, presenta un plan corto (archivos, tablas, pasos) y espera aprobación.
- Una feature por sesión. No mezclar cambios no relacionados.
- Al terminar: resumen en español de qué hiciste, cómo probarlo en el navegador y qué sigue.
- Si algo falla con una fuente judicial (bloqueo, cambio de formato), no inventes datos: registra el error
  y marca el proceso como "no consultado".
- Diseño: limpio, profesional, sobrio (sector legal). Mobile-first. No copiar logos, textos ni marca de
  ningún competidor; la funcionalidad se diseña desde cero.

## Modelo de datos base

- `organizaciones` (bufete): nombre, plan, estado_suscripcion, fecha_fin_prueba
- `usuarios` (perfil ligado a auth.users): organizacion_id, nombre, rol (`admin` | `abogado`)
- `procesos`: organizacion_id, radicado (23 díg.), fuente (`cpnu` | `samai`), despacho, partes, alias,
  responsable_id, ultima_consulta, ultimo_cambio, estado_consulta (`ok` | `error` | `pendiente`)
- `actuaciones`: proceso_id, fecha, actuacion, anotacion, hash (para detectar duplicados), creada_en
- `notificaciones`: usuario_id, proceso_id, actuacion_id, leida, enviada_email
- `consultas_log`: proceso_id, fuente, resultado, error, duracion_ms

Toda tabla con datos de clientes lleva `organizacion_id` y políticas RLS: un bufete solo ve lo suyo.

## Fuentes judiciales

- **CPNU (Rama Judicial)**: API JSON en `https://consultaprocesos.ramajudicial.gov.co:448/api/v2/`
  - `Procesos/Consulta/NumeroRadicacion?numero=<23>&SoloActivos=false&pagina=1`
  - Luego detalle y actuaciones por id de proceso. Validar endpoints exactos en el spike del día 1.
- **SAMAI (Consejo de Estado / jurisdicción contenciosa)**: investigar forma de consulta en el spike.
- Ser respetuosos: pausas entre consultas, reintentos con backoff, User-Agent identificable, una consulta
  por proceso por día.
