#!/usr/bin/env bash
# Publica o Mesa Paranormal no seu projeto Firebase (plano gratuito Spark).
# Feito para rodar no Cloud Shell do Google (já vem com Node, git e login da sua conta):
#
#   git clone https://github.com/gbbastos/mesa-paranormal && cd mesa-paranormal && bash scripts/publicar.sh
#
# Pode rodar de novo quantas vezes quiser (por exemplo, para publicar uma atualização).
set -euo pipefail
cd "$(dirname "$0")/.."

PROJECT="${1:-$(node -e "process.stdout.write(JSON.parse(require('fs').readFileSync('.firebaserc','utf8')).projects.default)")}"
REGION="southamerica-east1"
say() { printf '\n\033[1;35m==> %s\033[0m\n' "$*"; }
fb() { npx --no-install firebase "$@" --project "$PROJECT"; }
# Lê o campo "result" da saída --json do Firebase.
json() { node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{let v;try{const r=JSON.parse(s.slice(s.indexOf("{"))).result;v=new Function("r","return "+process.argv[1])(r)}catch{v=""}process.stdout.write(v==null?"":String(v))})' "$1"; }

say "Projeto: $PROJECT"

say "Instalando dependências (leva 1 a 2 minutos)"
npm ci --no-audit --no-fund --loglevel=error

say "Conferindo o login no Firebase"
if ! fb projects:list --json >/dev/null 2>&1; then
  echo "Você precisa entrar na sua conta Google no Firebase. Siga as instruções abaixo:"
  npx --no-install firebase login --no-localhost
fi

say "App Web"
APP_ID="$(fb apps:list WEB --json | json 'r[0] && r[0].appId')"
if [ -z "$APP_ID" ]; then
  echo "Criando o app Web…"
  APP_ID="$(fb apps:create WEB "Mesa Paranormal" --json | json 'r.appId')"
fi
echo "App: $APP_ID"

say "Baixando a configuração do app"
fb apps:sdkconfig WEB "$APP_ID" --json | json 'Object.entries({
  VITE_FIREBASE_API_KEY: r.sdkConfig.apiKey,
  VITE_FIREBASE_AUTH_DOMAIN: r.sdkConfig.authDomain,
  VITE_FIREBASE_PROJECT_ID: r.sdkConfig.projectId,
  VITE_FIREBASE_STORAGE_BUCKET: r.sdkConfig.storageBucket || "",
  VITE_FIREBASE_MESSAGING_SENDER_ID: r.sdkConfig.messagingSenderId || "",
  VITE_FIREBASE_APP_ID: r.sdkConfig.appId,
}).map(([k, v]) => k + "=" + v).join("\n") + "\n"' > .env.production.local
grep -q "VITE_FIREBASE_API_KEY=." .env.production.local || { echo "Não consegui ler a configuração do app."; exit 1; }
echo "Configuração salva em .env.production.local"

say "Banco de dados (Firestore)"
if fb firestore:databases:list --json 2>/dev/null | json 'r.some(d => d.name.endsWith("/(default)"))' | grep -q true; then
  echo "Já existe."
else
  echo "Criando em $REGION (São Paulo)…"
  gcloud services enable firestore.googleapis.com --project "$PROJECT" --quiet 2>/dev/null || true
  fb firestore:databases:create "(default)" --location "$REGION"
fi

say "Hospedagem"
if [ -z "$(fb hosting:sites:list --json 2>/dev/null | json 'r.sites && r.sites.length ? r.sites[0].name : (Array.isArray(r) && r.length ? r[0].name : "")')" ]; then
  fb hosting:sites:create "$PROJECT" --non-interactive || true
fi

say "Gerando o site"
npm run build

say "Publicando o site e as regras de segurança"
fb deploy --only hosting,firestore --non-interactive

cat <<EOF

$(printf '\033[1;32m')Pronto! O site está em: https://$PROJECT.web.app$(printf '\033[0m')

Se ainda não fez: ative o login com Google em
https://console.firebase.google.com/project/$PROJECT/authentication/providers
(Google → Ativar → escolha o e-mail de suporte → Salvar).
EOF
