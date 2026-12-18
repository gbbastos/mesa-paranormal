#!/usr/bin/env bash
# Copia para o seu banco as imagens que ainda estão no site antigo.
# Rode no Cloud Shell, dentro da pasta do projeto, DEPOIS que o grupo importou os backups:
#
#   git pull && bash scripts/copiar-imagens-cris.sh
#
# Para só ver o que seria feito:  bash scripts/copiar-imagens-cris.sh --simular
set -euo pipefail
cd "$(dirname "$0")/.."
if [ ! -d node_modules/sharp ]; then
  echo "Instalando dependências…"
  npm ci --no-audit --no-fund --loglevel=error
fi
node scripts/copiar-imagens-cris.mjs "$@"
