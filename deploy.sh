#!/usr/bin/env bash
set -euo pipefail

VPS_IP="${BEANTAG_VPS_IP:-5.189.152.68}"
VPS_USER="${BEANTAG_VPS_USER:-root}"
VPS_PATH="${BEANTAG_VPS_PATH:-/var/www/beantag}"

echo "🔍 Ejecutando puertas QA locales..."
npm run build-frontend
node scripts/verify_grinders.mjs
node scripts/verify_cards_render.mjs

echo "🚀 Desplegando en VPS (${VPS_IP})..."
ssh -o StrictHostKeyChecking=accept-new -o ServerAliveInterval=15 -o ServerAliveCountMax=3 -o ConnectTimeout=10 "${VPS_USER}@${VPS_IP}" "
  set -e
  cd '${VPS_PATH}' && \
  git fetch origin main && \
  git reset --hard origin/main && \
  npm install --prefix backend && \
  npm install --prefix frontend && \
  npm run build-frontend && \
  pm2 restart beantag
"

echo "✨ ¡Actualización desplegada con éxito en VPS!"
