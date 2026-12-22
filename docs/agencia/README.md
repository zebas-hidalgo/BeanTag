# Agencia BeanTag

Equipo de agentes de Claude Code para BeanTag: 7 especialistas (las sillas del comité) más un `verifier` independiente. El moderador es **la sesión principal**: convoca, decide el acta, edita `docs/agencia/` y es el único que commitea. Los especialistas solo tocan los archivos que poseen.

Diseño completo: [`docs/superpowers/specs/2026-12-11-agencia-beantag-design.md`](../superpowers/specs/2026-12-11-agencia-beantag-design.md).

## Instalación en un clon limpio

```bash
bash scripts/agencia/instalar-skills.sh             # instala las skills externas
bash scripts/agencia/instalar-skills.sh --dry-run   # solo muestra qué haría
bash scripts/agencia/instalar-skills.sh --solo impeccable   # una sola skill
```

- El manifiesto está en `.claude/agencia/skills-externas.json`. El código de terceros **no** se commitea: se descarga con el script.
- La telemetría de `impeccable` está desactivada y no hay hook de `impeccable`.
- Agentes y skills se cargan al iniciar la sesión: tras clonar o cambiar un agente, **reinicia la sesión de Claude Code**.

## Uso

### `/reunion <tema> [sillas: barista,ui,...]`

Convoca al comité en rondas moderadas (mínimo 2 sillas, máximo 7; el `verifier` no opina). Nadie edita código. Produce un acta en `docs/agencia/actas/` (plantilla: `.claude/skills/reunion/plantilla-acta.md`), actualiza `docs/agencia/board.md` y se detiene en `[CHECKPOINT: User Review]` hasta que la apruebes.

### `/ejecutar <acta>`

Solo con actas en `Estado: aprobada`. Ordena las tareas por dependencias, despacha a cada dueño (en paralelo solo si sus propiedades no se solapan), pasa por el `verifier`, actualiza el tablero y te pregunta antes de commitear.

### Ejemplo: V60 Switch

```text
/reunion Añadir receta V60 Switch con fase de inmersión y válvula sillas: barista,ui,ux-ritual
  -> barista: física (capacidad, molienda en micras, tiempos de válvula)
  -> ui: componentes y tokens   -> ux-ritual: flujo a 390×844 con manos mojadas
  -> acta docs/agencia/actas/<fecha>-v60-switch.md (propuesta) -> tú apruebas

/ejecutar docs/agencia/actas/<fecha>-v60-switch.md
  -> barista edita backend/utils; ui y ux-ritual en paralelo si no se solapan
  -> verifier corre build y suites -> el moderador te pregunta por el commit
```

## Sillas, agentes y skills

| Silla | Agente | Skills |
| :-- | :-- | :-- |
| 1 · Barista Profesional | `barista` | `beantag-barista`, `prompt-engineering-patterns`, `nodejs-backend-patterns` |
| 2 · Director de Arte & Marca | `marca` | `beantag-brand`, `writing-anti-ai` |
| 3 · UI 2027/2028 | `ui` | `impeccable`, `ui-ux-pro-max`, `emil-design-eng`, `animation-performance`, `review-animations` |
| 4 · UX Ritual & Densidad | `ux-ritual` | `impeccable`, `ui-ux-pro-max`, `mobile-native`, `wcag-audit-patterns` |
| 5 · Invitado NFC | `invitado-nfc` | `beantag-guest-nfc` |
| 6 · Arquitectura, iOS & QA | `arquitectura-ios` | `beantag-webkit-ios`, `capacitor-best-practices`, `react-best-practices`, `github-actions-templates` |
| 7 · Animador de Mascotas | `mascotas` | `beantag-mascotas`, `svg-character-animation`, `svg-animation`, `design-motion-principles`, `animation-performance`, `review-animations` |
| Verificador (sin silla) | `verifier` | `webapp-testing` |

Skills propias: `reunion`, `ejecutar`, `beantag-barista`, `beantag-brand`, `beantag-guest-nfc`, `beantag-webkit-ios`, `beantag-mascotas` (en `.claude/skills/`). Definiciones de agentes: `.claude/agents/`.

## Hook de propiedad

`.claude/hooks/guardia-propiedad.mjs` impide que un agente edite archivos ajenos.

- **Registro:** `.claude/settings.json`, hook `PreToolUse` global con matcher `Edit|Write|MultiEdit|NotebookEdit|Bash`.
- **Identificación:** por `agent_type`. La sesión principal (moderador) no se ve afectada.
- **Propiedad:** `.claude/agencia/propiedad.json`. Asignaciones extra de un acta: `.claude/agencia/asignaciones.json` (las escribe `/ejecutar`).
- **Modo:** `.claude/agencia/modo` = `reunion` (nadie edita código), `ejecucion` o `off`. Los skills lo gestionan; si algo falla, déjalo en `off`.

### Desactivarlo

```bash
echo off > .claude/agencia/modo
```

Esto solo relaja las reuniones: en `off` los especialistas siguen limitados a sus propios archivos. Para desactivar el hook por completo, elimina su entrada de `.claude/settings.json`.

## Archivos

| Ruta | Contenido |
| :-- | :-- |
| `docs/agencia/actas/` | Actas de reuniones |
| `docs/agencia/board.md` | Tablero de tareas (`AG-NNN`) |
| `.claude/agencia/` | Modo, propiedad, asignaciones, manifiesto de skills externas |
| `scripts/agencia/` | Instalador de skills y tests del hook |

## Tests del hook

```bash
node --test 'scripts/agencia/**/*.test.mjs'
```

Usa la forma con glob: pasar un directorio a secas falla en Node 26.
