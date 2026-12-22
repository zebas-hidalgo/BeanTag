#!/usr/bin/env bash
set -euo pipefail

VPS_IP="${BEANTAG_VPS_IP:-5.189.152.68}"
VPS_USER="${BEANTAG_VPS_USER:-root}"
VPS_PATH="${BEANTAG_VPS_PATH:-/var/www/beantag}"

echo "🔍 Ejecutando puertas QA locales..."
npm run build-frontend
NODE_PATH=backend/node_modules node scripts/verify_grinders.mjs
NODE_PATH=backend/node_modules node scripts/verify_cards_render.mjs
node scripts/test_server_resilience.mjs
node scripts/test_publish_blockers.mjs

echo "🚀 Desplegando en VPS (${VPS_IP})..."
# Primero la copia: si falla, no se toca nada. Al final, abajo, se comprueba que la app responde.
ssh -o StrictHostKeyChecking=accept-new -o ServerAliveInterval=15 -o ServerAliveCountMax=3 -o ConnectTimeout=10 "${VPS_USER}@${VPS_IP}" "VPS_PATH='${VPS_PATH}' bash -s" <<'REMOTE'
set -euo pipefail
# En una función y sin stdin: si no, npm podría leerse el resto de este guion
main() {
cd "$VPS_PATH"
previous=$(git rev-parse --short HEAD)

if [ -f backend/database.sqlite ]; then
  mkdir -p backend/backups
  copy="backend/backups/beantag-$(date +%Y%m%d-%H%M%S).sqlite"
  if command -v sqlite3 >/dev/null 2>&1; then
    sqlite3 backend/database.sqlite ".backup '$copy'"
  else
    # Sin sqlite3 en el sistema, copiar el archivo a mano perdería los cambios aún en el WAL
    (cd backend && node -e '
      const { Database } = require("sqlite3");
      const db = new Database("database.sqlite");
      db.run("VACUUM INTO ?", [process.argv[1]], (err) => { if (err) { console.error(err.message); process.exit(1); } });
    ' "${copy#backend/}")
  fi
  test -s "$copy"
  echo "💾 Copia creada: $copy"
  { ls -1t backend/backups/beantag-*.sqlite | tail -n +11 | xargs -r rm -f; } || true
fi

git fetch origin main
git reset --hard origin/main
npm install --prefix backend
npm install --prefix frontend
npm run build-frontend
pm2 restart beantag

echo "↩️  Versión anterior: $previous"
}
main </dev/null
REMOTE

HEALTH_URL="${BEANTAG_HEALTH_URL:-https://${VPS_IP}.nip.io/beantag/api/health}"
if ! curl -fsS -m 5 --retry 10 --retry-delay 2 --retry-all-errors "$HEALTH_URL"; then
  echo "❌ La app no responde en ${HEALTH_URL}. Revisa en el servidor: pm2 logs beantag" >&2
  exit 1
fi
echo

echo "✨ ¡Actualización desplegada con éxito en VPS!"
