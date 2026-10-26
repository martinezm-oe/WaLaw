#!/usr/bin/env bash
# Prueba las migraciones de Supabase en un Postgres local desechable.
# Uso: npm run db:test   (requiere Postgres 15+ instalado; no toca la base de datos real)
set -euo pipefail
cd "$(dirname "$0")/.."

PG_BIN="${PG_BIN:-$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | sort -V | tail -1)}"
DIR="$(mktemp -d)"
PORT="${PORT:-54329}"
COMO=""
[ "$(id -u)" = "0" ] && COMO="runuser -u postgres --"   # Postgres no corre como root
[ -n "$COMO" ] && chown postgres "$DIR"

limpiar() { $COMO "$PG_BIN/pg_ctl" -D "$DIR/datos" stop -m immediate >/dev/null 2>&1 || true; rm -rf "$DIR"; }
trap limpiar EXIT

$COMO "$PG_BIN/initdb" -D "$DIR/datos" -U postgres -A trust >/dev/null
$COMO "$PG_BIN/pg_ctl" -D "$DIR/datos" -o "-p $PORT -k $DIR -c listen_addresses=''" -l "$DIR/log" start >/dev/null

PSQL=(psql -h "$DIR" -p "$PORT" -U postgres -d postgres -v ON_ERROR_STOP=1 -q)
"${PSQL[@]}" -f supabase/tests/00_simular_supabase.sql
for f in supabase/migrations/*.sql; do
  echo "→ migración $(basename "$f")"
  "${PSQL[@]}" -f "$f"
done
for f in supabase/tests/[1-9]*.sql; do
  echo "→ pruebas $(basename "$f")"
  "${PSQL[@]}" -tA -f "$f" 2>&1 | sed "s/^psql:[^ ]* NOTICE:  /  /" | grep -v "^$"
done
