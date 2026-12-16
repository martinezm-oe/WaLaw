#!/usr/bin/env bash
# Corre TODAS las pruebas de Walaw. Requiere:
#   - Postgres local (pruebas de base de datos)
#   - Supabase local (npx supabase start) + .env.local apuntando a él
#   - CPNU, Resend y Publicaciones falsos (npm run cpnu:falso) y la app corriendo (npm run build && npm start)
set -uo pipefail
cd "$(dirname "$0")/.."
fallas=()
correr() {
  local nombre="$1"; shift
  printf "▶ %-28s" "$nombre"
  if salida=$("$@" 2>&1); then echo "✅"; else echo "❌"; echo "$salida" | grep -A2 "FALLÓ" | head -20; echo "$salida" | tail -5; fallas+=("$nombre"); fi
}
correr "Base de datos (SQL)"   bash scripts/probar-db.sh
correr "Unitarias (vitest)"    npx vitest run
correr "Acceso e invitaciones" node e2e/auth.mjs
correr "Registro de procesos"  node e2e/procesos.mjs
correr "Pegar radicados"       node e2e/pegar.mjs
correr "¿Cuáles me faltan?"     node e2e/verificar.mjs
correr "Detalle del proceso"   node e2e/detalle.mjs
correr "Varias fuentes"        node e2e/fuentes.mjs
correr "Documentos"            node e2e/documentos.mjs
correr "Robot diario"          node e2e/robot.mjs
correr "Revisión de la tarde"  node e2e/revision-tarde.mjs
correr "Rama lenta (tope 60 s)" node e2e/rama-lenta.mjs
correr "Avisos y correo"       node e2e/notificaciones.mjs
correr "Buscador de avisos"    node e2e/avisos-buscar.mjs
correr "Avisos: lo más reciente" node e2e/avisos-recientes.mjs
correr "Resumen semanal"       node e2e/resumen.mjs
correr "Tu semana (en la app)" node e2e/semana.mjs
correr "Tablero"               node e2e/dashboard.mjs
correr "Reportes"              node e2e/reportes.mjs
correr "Monitor de consultas"  node e2e/consultas.mjs
correr "Términos publicados"   node e2e/terminos.mjs
correr "Compartir con el cliente" node e2e/compartir.mjs
correr "Clientes"              node e2e/clientes.mjs
correr "Agenda"                node e2e/agenda.mjs
correr "Informe del proceso (PDF)" node e2e/informe.mjs
correr "Notificaciones celular" node e2e/push.mjs
correr "Cargando (servidor lento)" node e2e/cargando.mjs
correr "Prueba vencida"        node e2e/suscripcion.mjs
correr "Bufete grande (+1000)" node e2e/volumen.mjs
correr "Panel del dueño"       node e2e/dueno.mjs
correr "Bienvenida y llamadas" node e2e/bienvenida.mjs
correr "Límites del plan"      node e2e/limites.mjs
correr "Eliminar bufete"       node e2e/eliminar.mjs
correr "Celular (nombres largos)" node e2e/movil.mjs
correr "Página pública"        node e2e/landing.mjs
correr "Simulador de precios"  node e2e/simulador.mjs
correr "Auditoría (a11y, PWA)" node e2e/auditoria.mjs
echo
if [ ${#fallas[@]} -eq 0 ]; then echo "TODO PASÓ"; else echo "Fallaron: ${fallas[*]}"; exit 1; fi
