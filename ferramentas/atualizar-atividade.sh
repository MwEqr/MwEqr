#!/usr/bin/env bash
# Faz no servidor o que a Action faria enquanto o GitHub Actions estiver bloqueado na conta:
# refaz a cobrinha do gráfico de contribuições e o cartão de atividade e publica os dois
# no ramo "output", de onde o README lê as imagens.
# Uso: ferramentas/atualizar-atividade.sh   (com o gh logado como MwEqr)
set -euo pipefail
export PATH="/usr/local/bin:/usr/bin:/bin:${PATH:-}"

RAIZ="$(cd "$(dirname "$0")/.." && pwd)"
USUARIO=MwEqr
TEMP="$(mktemp -d)"
trap 'rm -rf "$TEMP"' EXIT

cd "$RAIZ"
git pull -q --ff-only origin main || echo "aviso: o clone não avançou; sigo com a versão local"

GITHUB_TOKEN="$(gh auth token)"
export GITHUB_TOKEN

node ferramentas/node_modules/generate-snake-animation/cli.js --github_user="$USUARIO" >/dev/null \
  --output="$TEMP/cobrinha-claro.svg?palette=github-light&color_snake=#C11D17" \
  --output="$TEMP/cobrinha-escuro.svg?palette=github-dark&color_snake=#EA5852"
USUARIO="$USUARIO" node .github/scripts/atividade.mjs "$TEMP"

for nome in cobrinha-claro cobrinha-escuro atividade-claro atividade-escuro atividade-celular; do
  [ -s "$TEMP/$nome.svg" ] || { echo "erro: faltou $nome.svg"; exit 1; }
done

# o commit do ramo output usa a mesma identidade do clone, sem gravar o e-mail neste arquivo público
NOME_GIT="$(git -C "$RAIZ" config user.name)"
EMAIL_GIT="$(git -C "$RAIZ" config user.email)"

cd "$TEMP"
git init -q -b output
git add -A
git -c user.name="$NOME_GIT" -c user.email="$EMAIL_GIT" commit -q -m "Atualiza a cobrinha e o cartão de atividade"
git push -q -f https://github.com/MwEqr/MwEqr.git output
echo "$(date '+%d/%m/%Y %H:%M') publicado no ramo output"
