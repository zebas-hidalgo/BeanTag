#!/usr/bin/env bash
# Test del instalador de skills externas.
set -u
RAIZ="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$RAIZ"
INST=scripts/agencia/instalar-skills.sh
fallos=0
ok() { echo "ok   $1"; }
ko() { echo "FAIL $1"; fallos=$((fallos+1)); }

# (a) --dry-run: una línea "instalaría" por entrada, exit 0
esperadas=$(node -e 'console.log(JSON.parse(require("fs").readFileSync(".claude/agencia/skills-externas.json","utf8")).skills.length)')
salida=$(bash "$INST" --dry-run 2>&1); rc=$?
lineas=$(printf '%s\n' "$salida" | grep -c '^instalaría ')
[ "$rc" -eq 0 ] && [ "$lineas" -eq "$esperadas" ] && [ "$esperadas" -gt 0 ] && ok "dry-run ($lineas/$esperadas)" || ko "dry-run rc=$rc lineas=$lineas esperadas=$esperadas"

# (b) commit inexistente: exit 1, ERROR, sin carpeta ni .tmp
TMP=$(mktemp -d)
cat > "$TMP/m.json" <<'J'
{"skills":[{"nombre":"zz-test-falso","repo":"pbakaus/impeccable","commit":"0000000","ruta":"skill","agentes":[],"licencia":"x","notas":"x"}]}
J
salida=$(MANIFIESTO="$TMP/m.json" bash "$INST" 2>&1); rc=$?
[ "$rc" -eq 1 ] && ok "exit 1" || ko "exit esperado 1, fue $rc"
printf '%s' "$salida" | grep -q 'ERROR' && ok "mensaje ERROR" || ko "sin ERROR"
[ ! -e .claude/skills/zz-test-falso ] && [ ! -e .claude/skills/zz-test-falso.tmp ] && ok "sin residuos" || ko "residuos"
rm -rf "$TMP"
[ "$fallos" -eq 0 ] && echo "PASS" || { echo "$fallos fallo(s)"; exit 1; }
