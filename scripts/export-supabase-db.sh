#!/usr/bin/env bash
set -euo pipefail

# Exporta el esquema completo y los datos actuales de Supabase a archivos SQL locales.
# Uso:
#   SUPABASE_DB_URL="postgresql://postgres.[PROJECT_REF]:[PASSWORD]@aws-0-[REGION].pooler.supabase.com:5432/postgres" \
#     ./scripts/export-supabase-db.sh [--schemas public] [--include-auth-storage] [--out-dir exports/mi-respaldo]

DB_URL="${SUPABASE_DB_URL:-}"
OUT_DIR=""
SCHEMAS="public"
INCLUDE_AUTH_STORAGE=false

while [[ $# -gt 0 ]]; do
  case "$1" in
    --db-url)
      DB_URL="${2:-}"
      shift 2
      ;;
    --out-dir)
      OUT_DIR="${2:-}"
      shift 2
      ;;
    --schemas)
      SCHEMAS="${2:-public}"
      shift 2
      ;;
    --include-auth-storage)
      INCLUDE_AUTH_STORAGE=true
      shift
      ;;
    -h|--help)
      sed -n '3,10p' "$0"
      exit 0
      ;;
    *)
      echo "Argumento desconocido: $1" >&2
      exit 1
      ;;
  esac
done

if [[ -z "$DB_URL" ]]; then
  cat >&2 <<'EOF'
Error: falta SUPABASE_DB_URL (o --db-url).
Ejemplo:
  export SUPABASE_DB_URL="postgresql://postgres.[PROJECT_REF]:[PASSWORD]@aws-0-[REGION].pooler.supabase.com:5432/postgres"
  ./scripts/export-supabase-db.sh
EOF
  exit 1
fi

if [[ "$INCLUDE_AUTH_STORAGE" == "true" ]]; then
  for extra in auth storage; do
    if [[ ",$SCHEMAS," != *",$extra,"* ]]; then
      SCHEMAS="$SCHEMAS,$extra"
    fi
  done
fi

TIMESTAMP="$(date +%Y%m%d-%H%M%S)"
OUT_DIR="${OUT_DIR:-exports/supabase-backup-${TIMESTAMP}}"
mkdir -p "$OUT_DIR"

SCHEMA_FILE="$OUT_DIR/01_schema.sql"
DATA_FILE="$OUT_DIR/02_data.sql"
FULL_FILE="$OUT_DIR/full_backup_schema_and_data.sql"

if command -v pg_dump >/dev/null 2>&1; then
  echo "Usando pg_dump: $(command -v pg_dump)"
  SCHEMA_FLAGS=()
  IFS=',' read -ra SCHEMA_ARR <<< "$SCHEMAS"
  for s in "${SCHEMA_ARR[@]}"; do
    s_trimmed="$(echo "$s" | xargs)"
    [[ -n "$s_trimmed" ]] && SCHEMA_FLAGS+=("--schema=$s_trimmed")
  done

  echo "Exportando esquema ($SCHEMAS) -> $SCHEMA_FILE"
  pg_dump "$DB_URL" "${SCHEMA_FLAGS[@]}" --schema-only --no-owner --no-privileges --file="$SCHEMA_FILE"

  echo "Exportando datos actuales ($SCHEMAS) -> $DATA_FILE"
  pg_dump "$DB_URL" "${SCHEMA_FLAGS[@]}" --data-only --column-inserts --no-owner --no-privileges --file="$DATA_FILE"
elif command -v supabase >/dev/null 2>&1; then
  echo "pg_dump no encontrado; usando Supabase CLI: $(command -v supabase)"
  echo "Exportando esquema ($SCHEMAS) -> $SCHEMA_FILE"
  supabase db dump --db-url "$DB_URL" -s "$SCHEMAS" -f "$SCHEMA_FILE"

  echo "Exportando datos actuales ($SCHEMAS) -> $DATA_FILE"
  supabase db dump --db-url "$DB_URL" -s "$SCHEMAS" --data-only -f "$DATA_FILE"
else
  echo "Error: instala 'pg_dump' (PostgreSQL client) o 'supabase' CLI." >&2
  exit 1
fi

{
  printf -- "-- Cronos Gym Supabase Full Backup (Schema + Data)\n"
  printf -- "-- Exported: %s\n" "$(date -u +%Y-%m-%dT%H:%M:%SZ)"
  printf -- "-- Schemas: %s\n\n" "$SCHEMAS"
  cat "$SCHEMA_FILE"
  printf "\n"
  cat "$DATA_FILE"
} > "$FULL_FILE"

echo "Exportación completada en: $OUT_DIR"
ls -lh "$SCHEMA_FILE" "$DATA_FILE" "$FULL_FILE"
echo "Restauración: psql \"<TARGET_POSTGRES_URL>\" -v ON_ERROR_STOP=1 -f \"$FULL_FILE\""
