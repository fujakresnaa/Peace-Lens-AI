#!/usr/bin/env bash
set -euo pipefail

# Backup database aplikasi (PostgreSQL + pgvector) dan volume berkas pustaka lokal.
# Mendukung COMPOSE_FILE=docker-compose.prod.yml untuk lingkungan produksi Dokploy.
# Jalankan dari root repo: ./scripts/backup-db.sh

BACKUP_DIR="${BACKUP_DIR:-./backups}"
COMPOSE_FILE="${COMPOSE_FILE:-}"
TIMESTAMP="$(date +%Y%m%d_%H%M%S)"
TARGET_DIR="${BACKUP_DIR}/${TIMESTAMP}"

mkdir -p "${TARGET_DIR}"

if [ -f .env ]; then
  set -a
  # shellcheck disable=SC1091
  source .env
  set +a
fi

compose_cmd() {
  if [ -n "${COMPOSE_FILE}" ]; then
    docker compose -f "${COMPOSE_FILE}" "$@"
  elif [ -f docker-compose.prod.yml ] && ! docker compose ps --status running --services 2>/dev/null | grep -qx "app-db"; then
    docker compose -f docker-compose.prod.yml "$@"
  else
    docker compose "$@"
  fi
}

echo "[1/2] Mencadangkan PostgreSQL + pgvector (app-db)..."
compose_cmd exec -T app-db pg_dump -U "${POSTGRES_USER:-peacelens_owner}" -Fc "${POSTGRES_DB:-peacelens}" > "${TARGET_DIR}/app-db.dump"

echo "[2/2] Mencadangkan volume berkas pustaka konteks..."
if compose_cmd ps --status running --services | grep -qx "app"; then
  compose_cmd exec -T app tar -czf - -C /var/lib/peacelens context-docs > "${TARGET_DIR}/context-docs.tar.gz"
elif [ -d "${CONTEXT_STORAGE_DIR:-./uploads/context-docs}" ]; then
  tar -czf "${TARGET_DIR}/context-docs.tar.gz" -C "$(dirname "${CONTEXT_STORAGE_DIR:-./uploads/context-docs}")" "$(basename "${CONTEXT_STORAGE_DIR:-./uploads/context-docs}")"
fi

echo "Backup selesai di: ${TARGET_DIR}"
