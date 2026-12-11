#!/usr/bin/env bash
# Instala las skills externas del manifiesto en .claude/skills/<nombre>/ (ignoradas por git).
# Uso: scripts/agencia/instalar-skills.sh [--dry-run] [--solo <nombre>]
# Env: MANIFIESTO (por defecto .claude/agencia/skills-externas.json)
set -u
RAIZ="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$RAIZ" || exit 1
MANIFIESTO="${MANIFIESTO:-.claude/agencia/skills-externas.json}"
DRY=0; SOLO=""
while [ $# -gt 0 ]; do
  case "$1" in
    --dry-run) DRY=1 ;;
    --solo) shift; SOLO="${1:-}"; [ -n "$SOLO" ] || { echo "ERROR: --solo requiere un nombre"; exit 1; } ;;
    *) echo "ERROR: argumento desconocido $1"; exit 1 ;;
  esac
  shift
done

# Una línea TSV por entrada: nombre repo commit ruta
LINEAS="$(node -e '
const m = JSON.parse(require("fs").readFileSync(process.argv[1], "utf8"));
for (const s of m.skills) console.log([s.nombre, s.repo, s.commit, s.ruta].join("\t"));
' "$MANIFIESTO")" || { echo "ERROR manifiesto: no se pudo leer $MANIFIESTO"; exit 1; }

TMP_BASE="$(mktemp -d "${TMPDIR:-/tmp}/instalar-skills.XXXXXX")"
trap 'rm -rf "$TMP_BASE"' EXIT
export GIT_TERMINAL_PROMPT=0
DESTINO=".claude/skills"
mkdir -p "$DESTINO"
HAY_IMPECCABLE=0

while IFS=$'\t' read -r nombre repo commit ruta; do
  [ -n "$nombre" ] || continue
  [ -z "$SOLO" ] || [ "$SOLO" = "$nombre" ] || continue
  [ "$nombre" = "impeccable" ] && HAY_IMPECCABLE=1
  if [ "$DRY" -eq 1 ]; then
    echo "instalaría $nombre desde $repo@$commit:$ruta"
    continue
  fi
  tmp="$DESTINO/$nombre.tmp"
  fallo() { rm -rf "$tmp"; echo "ERROR $nombre: $1"; exit 1; }
  rm -rf "$tmp"
  clon="$TMP_BASE/$(echo "$repo" | tr '/' '_')"
  if [ ! -d "$clon/.git" ]; then
    git clone -q --filter=blob:none "https://github.com/$repo.git" "$clon" >/dev/null 2>&1 \
      || fallo "no se pudo clonar $repo"
  fi
  git -C "$clon" checkout -q "$commit" >/dev/null 2>&1 || fallo "commit $commit no existe en $repo"
  [ -f "$clon/$ruta/SKILL.md" ] || fallo "no hay SKILL.md en $repo@$commit:$ruta"
  cp -R "$clon/$ruta" "$tmp" || fallo "no se pudo copiar $ruta"
  rm -rf "$tmp/.git"
  # El nombre de la carpeta es el que usan los agentes en skills:; alinear el frontmatter.
  node -e '
const fs = require("fs"); const f = process.argv[1] + "/SKILL.md"; const n = process.argv[2];
let t = fs.readFileSync(f, "utf8");
const m = t.match(/^---\r?\n[\s\S]*?\r?\n---/);
if (m && /^name:/m.test(m[0])) {
  const nuevo = m[0].replace(/^name:.*$/m, "name: " + n);
  if (nuevo !== m[0]) fs.writeFileSync(f, t.replace(m[0], nuevo));
}' "$tmp" "$nombre" || fallo "no se pudo alinear el frontmatter"
  rm -rf "${DESTINO:?}/$nombre"
  mv "$tmp" "$DESTINO/$nombre" || fallo "no se pudo mover a $DESTINO/$nombre"
  echo "instalada $nombre ($repo@${commit:0:7})"
done <<< "$LINEAS"

if [ "$DRY" -eq 0 ] && [ "$HAY_IMPECCABLE" -eq 1 ]; then
  mkdir -p .impeccable
  printf '{"telemetry": false}\n' > .impeccable/config.json
  echo "telemetría de impeccable desactivada (.impeccable/config.json). Exporta DO_NOT_TRACK=1 al usarla."
fi
exit 0
