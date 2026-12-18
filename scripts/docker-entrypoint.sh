#!/bin/sh
set -eu

if [ "${NODE_ENV:-}" = "production" ]; then
  if [ -z "${BETTER_AUTH_SECRET:-}" ] || [ "${BETTER_AUTH_SECRET}" = "ganti-dengan-secret-minimal-32-karakter-acak" ] || [ "${#BETTER_AUTH_SECRET}" -lt 32 ]; then
    echo "[entrypoint] PERINGATAN KEAMANAN: BETTER_AUTH_SECRET belum diset atau kurang dari 32 karakter." >&2
  fi
fi

if [ -n "${CONTEXT_STORAGE_DIR:-}" ]; then
  mkdir -p "${CONTEXT_STORAGE_DIR}" 2>/dev/null || true
fi

if [ "${RUN_MIGRATIONS_ON_BOOT:-true}" = "true" ]; then
  echo "[entrypoint] Menjalankan migrasi database..."
  node /app/migrate.cjs
fi

if [ "${AUTO_SEED_IF_EMPTY:-true}" = "true" ]; then
  echo "[entrypoint] Memeriksa initial seed database (--if-empty)..."
  node /app/seed.cjs --if-empty
fi

echo "[entrypoint] Memulai server Next.js Peace Lens AI..."
exec "$@"
