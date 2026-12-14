#!/usr/bin/env bash
set -euo pipefail

VPS_IP="${BEANTAG_VPS_IP:-5.189.152.68}"
VPS_USER="${BEANTAG_VPS_USER:-root}"
VPS_PATH="${BEANTAG_VPS_PATH:-/var/www/beantag}"

echo "🔍 Ejecutando puertas QA locales..."
npm run build-frontend
NODE_PATH=backend/node_modules node scripts/verify_grinders.mjs
NODE_PATH=backend/node_modules node scripts/verify_cards_render.mjs

echo "🚀 Desplegando en VPS (${VPS_IP})..."
ssh -o StrictHostKeyChecking=accept-new -o ServerAliveInterval=15 -o ServerAliveCountMax=3 -o ConnectTimeout=10 "${VPS_USER}@${VPS_IP}" "
  set -e
  cd '${VPS_PATH}' && \
  git fetch origin main && \
  git reset --hard origin/main && \
  npm install --prefix backend && \
  npm install --prefix frontend && \
  npm run build-frontend && \
  mkdir -p backend/backups && \
  if [ -f backend/database.sqlite ]; then \
    if command -v sqlite3 >/dev/null 2>&1; then \
      sqlite3 backend/database.sqlite \".backup 'backend/backups/beantag-\$(date +%Y%m%d-%H%M%S).sqlite'\"; \
    else \
      cp backend/database.sqlite \"backend/backups/beantag-\$(date +%Y%m%d-%H%M%S).sqlite\"; \
    fi; \
    ls -1t backend/backups/beantag-*.sqlite 2>/dev/null | tail -n +11 | xargs -r rm -f || true; \
  fi && \
  pm2 restart beantag
"

echo "✨ ¡Actualización desplegada con éxito en VPS!"
