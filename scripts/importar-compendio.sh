#!/usr/bin/env bash
# Traz o conteúdo do livro que estava no site antigo para o Compêndio do seu grupo.
# Rode no Cloud Shell, dentro da pasta do projeto, depois de publicar o site:
#
#   git pull && bash scripts/importar-compendio.sh
#
# Só as pessoas do grupo (até 10, você escolhe no site) conseguem ver o Compêndio.
# Se o site antigo já tiver saído do ar, use a cópia que este script guardou:
#   bash scripts/importar-compendio.sh --arquivo ~/compendio-cris.json
set -euo pipefail
cd "$(dirname "$0")/.."
if [ ! -d node_modules/acorn ]; then
  echo "Instalando dependências…"
  npm ci --no-audit --no-fund --loglevel=error
fi
node scripts/compendio/importar.mjs "$@"
