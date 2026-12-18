#!/usr/bin/env bash
set -euo pipefail

# Mengekspor paket konfigurasi AI (workflow YAML, prompt teks biasa,
# pedoman gaya bahasa bersama, checklist teks biasa, dan konfigurasi router LiteLLM).

OUT_DIR="${OUT_DIR:-./exports}"
STAMP="$(date +%Y%m%d_%H%M%S)"
ARCHIVE_PATH="${OUT_DIR}/peacelens-ai-config-${STAMP}.tar.gz"

mkdir -p "${OUT_DIR}"

tar -czf "${ARCHIVE_PATH}" \
  ai/workflows/01-analisis.yml \
  ai/workflows/02-draf.yml \
  ai/workflows/03-cek.yml \
  ai/workflows/04-autofix.yml \
  ai/prompts/analisis.system.txt \
  ai/prompts/draf.system.txt \
  ai/prompts/cek.system.txt \
  ai/prompts/autofix.system.txt \
  ai/style-guide/default-style.json \
  ai/style-guide/system-core-rules.json \
  ai/style-guide/analysis-parameters.json \
  ai/checklists/default-checklist.json \
  ai/checklists/checklist-peacelens.txt \
  litellm/config.yaml

echo "Paket konfigurasi AI berhasil diekspor ke: ${ARCHIVE_PATH}"
