# Agencia BeanTag v1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implementar en Claude Code una agencia de 6 especialistas + verificador para BeanTag, con comité moderado (`/reunion`), ejecución por dueños (`/ejecutar`), actas/tablero en el repo y un hook que impone la propiedad de archivos.

**Architecture:** La sesión principal es el moderador (skills `reunion` y `ejecutar`). Los especialistas son subagentes en `.claude/agents/` con skills precargadas. Un hook `PreToolUse` en Node (sin dependencias) decide permitir/bloquear a partir de `propiedad.json`, el modo actual y la identidad del agente. Las skills externas se instalan desde un manifiesto con commit fijado.

**Tech Stack:** Claude Code (subagents, skills, hooks), Node ≥ 22.5 (`path.matchesGlob`, `node --test`), Bash, Python 3 (solo para ui-ux-pro-max), Markdown.

**Spec:** `docs/superpowers/specs/2026-12-11-agencia-beantag-design.md`

## Global Constraints

- Idioma de agentes, skills propias, actas, tablero y mensajes del hook: **español**.
- Solo BeanTag; sillas, manifiestos y "cuándo convocarla" salen de `docs/BEANTAG_MASTER_BRIEF.md §4`.
- Ningún especialista hace `git commit|push|reset|checkout|rebase|merge`, `./deploy.sh` ni `ssh`. Commit/push/deploy solo la sesión principal y con OK explícito del usuario.
- Solo `arquitectura-ios` puede correr `npm install`/`npm i`/`npm ci` o tocar lockfiles.
- Código de terceros **no** se commitea: skills externas vía `.claude/agencia/skills-externas.json` + `scripts/agencia/instalar-skills.sh`.
- impeccable: telemetría apagada (`DO_NOT_TRACK=1` y `.impeccable/config.json` `"telemetry": false`), **sin** su hook de diseño.
- Todos los agentes: `model: inherit`. Réplicas ≤ 150 palabras. Máximo 3 rondas.
- El hook no afecta a la sesión principal.
- Respetar `[CHECKPOINT: User Review]`: parar y esperar al usuario.
- Commits convencionales (`feat(agencia): …`, `chore(agencia): …`, `docs(agencia): …`) terminando con `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Cada commit de este plan requiere OK del usuario para el lote (se pide una vez al empezar la ejecución).

## Review Focus

1. **Rutas tramposas en ediciones** (`../`, absolutas fuera del repo, `./frontend//src`): un especialista no debe poder escribir fuera de su propiedad normalizando la ruta → test en Task 2.
2. **Bash encadenado** (`ls && git commit -m x`, `bash -c "git push"`, `sh deploy.sh`, `$(…)`): el bloqueo debe mirar cada segmento, no solo el primer comando → test en Task 2.
3. **Archivo `modo` ausente o viejo** (el moderador se cortó a mitad de `/ejecutar`): un especialista invocado fuera de reunión no debe quedar sin restricciones → en `off` un especialista se comporta como en `ejecucion` sin asignaciones extra; test en Task 2; `/reunion` y `/ejecutar` escriben el modo al empezar y lo devuelven a `off` al terminar o fallar (Tasks 7–8).
4. **Agente desconocido** (nombre que no está en `propiedad.json`, p. ej. `Explore` o `general-purpose`): no se trata como especialista; se permite (lo gobiernan los permisos normales) → test en Task 2.
5. **Skill externa no disponible** (commit fijado que ya no existe, sin red): `instalar-skills.sh` falla con mensaje claro y no deja una carpeta a medias → test en Task 4.

---

## File Structure

| Archivo | Responsabilidad |
| :-- | :-- |
| `.gitignore` (modify) | Abrir `.claude/{agents,hooks,agencia,settings.json}` y skills propias; ignorar skills de terceros, `modo`, `asignaciones.json`, `.impeccable/` |
| `.claude/agencia/propiedad.json` | Mapa agente → globs; lista de especialistas; comandos permitidos al `verifier` |
| `.claude/agencia/skills-externas.json` | Manifiesto de skills externas fijadas |
| `.claude/agencia/modo` (no versionado) | `reunion` \| `ejecucion` \| `off` |
| `.claude/agencia/asignaciones.json` (no versionado) | Asignaciones extra del acta activa: `{ "acta": string, "extra": { [agente]: string[] } }` |
| `.claude/hooks/lib/guardia.mjs` | Lógica pura de decisión (testeable) |
| `.claude/hooks/guardia-propiedad.mjs` | Entrada del hook: lee stdin/argv/archivos, llama a `decidir`, emite JSON |
| `.claude/settings.json` | Registro del hook (si Task 3 elige mecanismo global) |
| `scripts/agencia/guardia.test.mjs` | Tests `node --test` del hook |
| `scripts/agencia/instalar-skills.sh` | Instalador de skills externas |
| `scripts/agencia/instalar-skills.test.sh` | Test del instalador (dry-run y fallo limpio) |
| `.claude/skills/beantag-{barista,brand,guest-nfc,webkit-ios}/SKILL.md` | Conocimiento propio |
| `.claude/agents/{barista,marca,ui,ux-ritual,invitado-nfc,arquitectura-ios,verifier}.md` | Especialistas |
| `.claude/skills/reunion/SKILL.md` + `plantilla-acta.md` | Protocolo del comité |
| `.claude/skills/ejecutar/SKILL.md` | Protocolo de ejecución |
| `docs/agencia/{README.md,board.md}`, `docs/agencia/actas/` | Uso, tablero, actas |
| `docs/BEANTAG_MASTER_BRIEF.md §4.1`, `docs/swarm-equipo.html` (modify) | Alinear con lo real |

---

### Task 0: Commitear docs pendientes (Paso 0 de la spec)

**Files:** `docs/BEANTAG_MASTER_BRIEF.md`, `docs/WORKFLOW_BRIEF.md`, `docs/swarm-equipo.html`

- [ ] **Step 1:** `git status --short docs/` → Expected: ` M` en los dos briefs y `??` en `swarm-equipo.html`, nada más.
- [ ] **Step 2: Commit**
```bash
git add docs/BEANTAG_MASTER_BRIEF.md docs/WORKFLOW_BRIEF.md docs/swarm-equipo.html
git commit -m "docs(brief): skills UI/UX en comité y plantilla /swarm"
```

---

### Task 1: Base de la agencia (`.gitignore` + `propiedad.json`)

**Files:**
- Modify: `.gitignore` (línea `.claude/` en el bloque "Agent files")
- Create: `.claude/agencia/propiedad.json`

**Interfaces:**
- Produces: `propiedad.json` con forma
  ```json
  {
    "especialistas": ["barista","marca","ui","ux-ritual","invitado-nfc","arquitectura-ios","verifier"],
    "propiedad": { "<agente>": ["<glob relativo al repo>", "..."] },
    "puedeInstalar": ["arquitectura-ios"],
    "verifierComandos": ["npm run build-frontend", "npm run audit:ui", "node scripts/verify_grinders.mjs", "node scripts/verify_cards_render.mjs", "node --test scripts/agencia/", "plutil -lint"]
  }
  ```

- [ ] **Step 1: Editar `.gitignore`.** Reemplazar `.claude/` por:
```
.claude/*
!.claude/agents/
!.claude/hooks/
!.claude/agencia/
!.claude/settings.json
!.claude/skills/
.claude/skills/*
!.claude/skills/reunion/
!.claude/skills/ejecutar/
!.claude/skills/beantag-*/
.claude/agencia/modo
.claude/agencia/asignaciones.json
.impeccable/
```
- [ ] **Step 2: Verificar.**
Run: `git check-ignore -v .claude/agents/x.md .claude/skills/beantag-brand/SKILL.md .claude/skills/impeccable/SKILL.md .claude/agencia/modo .claude/settings.local.json; echo exit=$?`
Expected: solo `impeccable/SKILL.md`, `agencia/modo` y `settings.local.json` aparecen como ignorados.
- [ ] **Step 3: Crear `propiedad.json`** con la tabla de la spec §5.2 más estas asignaciones de archivos que la spec no nombra (decididas aquí):
  - `barista`: `backend/*.js`, `backend/*.json` salvo package*, `frontend/src/utils/{grinders,sensoryTuner,brewStages,famousRecipes,waterProfiles,roast,aiRecipeCache}.js`, `frontend/src/schemas/**`
  - `marca`: `frontend/src/utils/{stickerCards,storyCards,cardGenerator,trendCards,theme,wrappedStats,wrappedAudio,coffeeMapGeo}.js`, `frontend/src/utils/scaIcons.jsx`, `frontend/src/components/{icons,wrapped}/**`, `frontend/src/components/{Wrapped2026Modal,StickerShareModal,CardStylePicker}.jsx`, `frontend/public/*.{png,svg,jpg,webp}`, `frontend/public/**/*.{png,svg,jpg,webp}`, `DESIGN.md`
  - `ui`: `frontend/src/styles/**`, `frontend/src/index.css`
  - `ux-ritual`: `frontend/src/components/**`, `frontend/src/context/**`, `frontend/src/App.jsx`, `frontend/src/main.jsx`, `frontend/index.html`, `frontend/src/utils/{baristaAudio,a11yRuntime,clipboard,confirmDialog,date,imageCompressor,rackLocation}.js` — **excluyendo** lo listado para `marca` e `invitado-nfc` (la exclusión la aplica `decidir` con la regla "gana el glob más específico", ver Task 2)
  - `invitado-nfc`: `frontend/src/components/NfcToolsModal.jsx`
  - `arquitectura-ios`: `frontend/ios/**`, `frontend/capacitor.config.*`, `.github/workflows/**`, `deploy.sh`, `get_logs.sh`, `frontend/vite.config.js`, `package.json`, `package-lock.json`, `backend/package*.json`, `frontend/package*.json`, `scripts/**`, `frontend/src/utils/{api,timemoreScale}.js`, `frontend/public/{sw.js,manifest.json}`, `backend/public/**` (salida de build de Vite: nadie la edita a mano)
  - `verifier`: `[]`
- [ ] **Step 4: Verificar cobertura.**
Run: `node -e "const p=require('path'),fs=require('fs');const m=JSON.parse(fs.readFileSync('.claude/agencia/propiedad.json'));const files=require('child_process').execSync('git ls-files frontend/src backend scripts').toString().trim().split('\n');const sin=files.filter(f=>!Object.values(m.propiedad).flat().some(g=>p.matchesGlob(f,g)));console.log(sin.length?sin:'OK')"`
Expected: `OK` (o lista vacía). Si aparecen archivos, asignarlos por dominio y repetir.
- [ ] **Step 5: Commit**
```bash
git add .gitignore .claude/agencia/propiedad.json
git commit -m "chore(agencia): abrir .claude versionable y mapa de propiedad"
```

---

### Task 2: Hook guardia de propiedad (lógica + entrada)

**Files:**
- Create: `.claude/hooks/lib/guardia.mjs`, `.claude/hooks/guardia-propiedad.mjs`
- Test: `scripts/agencia/guardia.test.mjs`

**Interfaces:**
- Consumes: `propiedad.json` (Task 1).
- Produces:
  - `decidir({ agente: string|null, modo: 'reunion'|'ejecucion'|'off', herramienta: string, entrada: object, config: PropiedadJson, extra: Record<string,string[]>, raiz: string }) → { permitir: boolean, motivo?: string }`
  - `duenoDe(rutaRel: string, config) → string|null` — el agente cuyo glob coincidente es más específico (más caracteres literales, sin contar `*`, `?`, `{`, `}`, `,`); `null` si nadie o si hay empate entre agentes distintos. Test extra: `duenoDe('backend/package.json')` → `'arquitectura-ios'`; `duenoDe('backend/server.js')` → `'barista'`.
  - `segmentosBash(cmd: string) → string[]` — divide por `&&`, `||`, `;`, `|`, saltos de línea, y extrae el contenido de `bash -c "…"`, `sh -c '…'`, `$(…)` y backticks.
  - CLI `guardia-propiedad.mjs [--agente <nombre>]`: lee JSON del hook por stdin; agente = `--agente` ?? `input.agent_type` ?? `null`; raíz = `CLAUDE_PROJECT_DIR` ?? `input.cwd`; modo = contenido de `.claude/agencia/modo` (ausente/ilegible → `off`); extra = `asignaciones.json.extra` (ausente → `{}`). Si bloquea, imprime `{"hookSpecificOutput":{"hookEventName":"PreToolUse","permissionDecision":"deny","permissionDecisionReason":"<motivo>"}}` y sale 0; si permite, no imprime nada y sale 0. Ante error interno: permite y escribe el error en stderr (nunca bloquea a la sesión principal por un bug).

Reglas de `decidir` (spec §5.7, con la aclaración de Review Focus 3):
1. `agente` null o no está en `config.especialistas` → permitir.
2. Herramientas de edición = `Edit`, `Write`, `MultiEdit`, `NotebookEdit` (ruta en `file_path` o `notebook_path`). Normalizar a ruta relativa a `raiz`; si sale de la raíz → bloquear.
3. `modo === 'reunion'` → bloquear toda edición. Motivo: `"Reunión en curso: los especialistas solo leen. Propón el cambio en tu postura."`
4. `modo` `ejecucion` u `off` → permitir edición solo si `duenoDe(ruta) === agente` o la ruta está en `extra[agente]`. Motivo: `"<ruta> es de <dueño|sin dueño>. Derívalo a esa silla o pide al moderador asignarlo en el acta."`
5. `Bash`, cualquier modo: si algún segmento coincide con `^(git\s+(commit|push|reset|checkout|rebase|merge|switch))|(\.\/|sh\s+|bash\s+)deploy\.sh|^ssh\s|^scp\s|rm\s+-[a-z]*r[a-z]*f|rm\s+-[a-z]*f[a-z]*r` → bloquear. Si coincide con `^npm\s+(install|i|ci)\b` y agente ∉ `puedeInstalar` → bloquear.
6. `Bash` con agente `verifier`, o cualquier especialista en `modo === 'reunion'`: cada segmento debe empezar con un comando de solo lectura (`ls cat head tail grep rg find wc sort uniq diff file stat pwd echo`, `git (log|diff|show|status|blame)`, `node scripts/verify_`, o para `verifier` además cualquier prefijo de `config.verifierComandos`), y el comando completo no debe contener `>`, `>>`, `tee `, `sed -i`. Si no → bloquear con motivo `"Solo lectura en este modo: <segmento>"`.
7. Cualquier otro caso → permitir.

- [ ] **Step 1: Escribir los tests que fallan** en `scripts/agencia/guardia.test.mjs` (`node:test` + `node:assert/strict`), con `config` cargado del `propiedad.json` real y `raiz = process.cwd()`:
  - `sesion principal siempre pasa`: `decidir({agente:null, modo:'reunion', herramienta:'Write', entrada:{file_path:'backend/server.js'}})` → `permitir: true`.
  - `agente desconocido pasa`: agente `'Explore'`, `Write` → `true`.
  - `reunion bloquea edicion propia`: `ui`, `reunion`, `Edit` en `frontend/src/styles/tokens.css` → `false`.
  - `ejecucion permite propia`: `ui`, `ejecucion`, `Edit` `frontend/src/styles/tokens.css` → `true`.
  - `ejecucion bloquea ajena`: `ui`, `ejecucion`, `Edit` `backend/server.js` → `false` y `motivo` incluye `barista`.
  - `off se comporta como ejecucion`: `ui`, `off`, `Edit` `backend/server.js` → `false`; `ui`, `off`, `tokens.css` → `true`.
  - `glob mas especifico gana`: `duenoDe('frontend/src/components/NfcToolsModal.jsx')` → `'invitado-nfc'`; `duenoDe('frontend/src/components/wrapped/X.jsx')` → `'marca'`; `duenoDe('frontend/src/components/Inventory.jsx')` → `'ux-ritual'`.
  - `asignacion extra`: `ux-ritual`, `ejecucion`, `Edit` `docs/x.md`, `extra:{'ux-ritual':['docs/x.md']}` → `true`.
  - `ruta fuera del repo`: `ui`, `ejecucion`, `Write` `../../etc/x` y `/tmp/x` → `false`; `frontend/src/styles/../../../backend/server.js` → `false`.
  - `bash encadenado`: `barista`, `ejecucion`, `ls && git commit -m x` → `false`; `bash -c "git push"` → `false`; `echo $(./deploy.sh)` → `false`; `sh deploy.sh` → `false`.
  - `npm install`: `barista` → `false`; `arquitectura-ios` → `true`.
  - `reunion bash solo lectura`: `barista`, `reunion`, `grep -n x backend/server.js` → `true`; `echo x > a.txt` → `false`; `sed -i s/a/b/ f` → `false`.
  - `verifier`: `npm run build-frontend` → `true`; `node --test scripts/agencia/` → `true`; `npm run dev` → `false`.
  - `segmentosBash`: `'a && b; c | d'` → `['a','b','c','d']`; `'bash -c "git push"'` incluye `'git push'`.
  - CLI: `spawnSync('node', ['.claude/hooks/guardia-propiedad.mjs','--agente','ui'], {input: JSON.stringify({tool_name:'Write', tool_input:{file_path:'backend/server.js'}, cwd: process.cwd()}), env:{...process.env, CLAUDE_PROJECT_DIR: tmpRaiz}})` con `tmpRaiz` que contiene `.claude/agencia/{modo=ejecucion, propiedad.json}` → stdout JSON con `permissionDecision: "deny"`; mismo con `stdin` inválido → exit 0, stdout vacío.
- [ ] **Step 2:** Run `node --test scripts/agencia/` → Expected: FAIL (módulos no existen).
- [ ] **Step 3:** Implementar `guardia.mjs` (`decidir`, `duenoDe`, `segmentosBash`) con `path.matchesGlob`, sin dependencias. Implementar `guardia-propiedad.mjs` según la interfaz.
- [ ] **Step 4:** Run `node --test scripts/agencia/` → Expected: todos PASS.
- [ ] **Step 5: Commit**
```bash
git add .claude/hooks scripts/agencia/guardia.test.mjs
git commit -m "feat(agencia): hook guardia de propiedad con tests"
```

---

### Task 3: Spike de identidad del agente + registro del hook

Objetivo: elegir cómo llega el nombre del agente al hook (spec §5.7 punto 2) y comprobar que `skills:` en el frontmatter precarga skills.

**Files:**
- Create (temporal, borrar al final): `.claude/agents/sonda.md`, `.claude/hooks/sonda.mjs`
- Create: `.claude/settings.json` **o** bloque `hooks:` en cada agente (según resultado)

- [ ] **Step 1:** Crear `sonda.mjs` que añade el JSON de stdin a `$CLAUDE_PROJECT_DIR/.claude/agencia/sonda.log` y sale 0. Registrarlo en `.claude/settings.json` como `PreToolUse` con matcher `"Read|Bash"`. Crear `sonda.md` (agente mínimo, `tools: Read, Bash`, `skills: [beantag-sonda]` con una skill temporal `.claude/skills/beantag-sonda/SKILL.md` que diga "Responde siempre empezando con SONDA-OK"), y además un bloque `hooks:` en su frontmatter que llame `sonda.mjs --agente sonda`.
- [ ] **Step 2: `[CHECKPOINT: User Review]`** — Puede hacer falta reiniciar Claude Code o aprobar el hook en el menú de hooks para que se carguen settings/agentes nuevos. Pedir al usuario que lo haga y avise.
- [ ] **Step 3:** Invocar el agente `sonda` pidiéndole leer `README.md`. Revisar `sonda.log`.
Expected (a decidir): (A) las líneas del hook global traen `agent_type: "sonda"` → mecanismo **global**; (B) no lo traen pero existe la línea con `--agente sonda` del frontmatter → mecanismo **frontmatter**. Verificar también que la respuesta del agente empieza con `SONDA-OK` (confirma `skills:`). Si nada de esto funciona → parar y reportar al usuario.
- [ ] **Step 4:** Registrar el hook real según el resultado:
  - (A) `.claude/settings.json`: `PreToolUse`, matcher `"Edit|Write|MultiEdit|NotebookEdit|Bash"`, comando `node "$CLAUDE_PROJECT_DIR/.claude/hooks/guardia-propiedad.mjs"`.
  - (B) Anotar en `propiedad.json` → `"mecanismo": "frontmatter"`; Task 6 añade a cada agente `hooks: PreToolUse` con el mismo matcher y `--agente <nombre>`. `.claude/settings.json` queda sin hooks (o no se crea).
  Anotar el resultado en `propiedad.json` como `"mecanismo": "global" | "frontmatter"`.
- [ ] **Step 5:** Borrar `sonda.md`, `sonda.mjs`, `beantag-sonda/`, `sonda.log` y el registro de la sonda. `git status --short .claude` → Expected: solo `settings.json` (si A) y `propiedad.json` modificados.
- [ ] **Step 6: Commit**
```bash
git add .claude/settings.json .claude/agencia/propiedad.json
git commit -m "feat(agencia): registrar guardia de propiedad (mecanismo verificado)"
```

---

### Task 4: Skills externas (manifiesto + instalador)

**Files:**
- Create: `.claude/agencia/skills-externas.json`, `scripts/agencia/instalar-skills.sh`, `scripts/agencia/instalar-skills.test.sh`
- Create (no versionado): `.impeccable/config.json`

**Interfaces:**
- Produces: manifiesto
  ```json
  { "skills": [ { "nombre": "impeccable", "repo": "pbakaus/impeccable", "commit": "<sha>", "ruta": ".claude/skills/impeccable", "agentes": ["ui","ux-ritual"], "licencia": "Apache-2.0", "notas": "telemetría off, sin hook" } ] }
  ```
  `nombre` es el nombre de carpeta destino en `.claude/skills/<nombre>` y el que usan los agentes en `skills:`.
- CLI: `scripts/agencia/instalar-skills.sh [--dry-run] [--solo <nombre>]`. Por cada entrada: `git clone --filter=blob:none` a un dir temporal, `git checkout <commit>`, copiar `<ruta>` a `.claude/skills/<nombre>.tmp`, y solo si todo salió bien `mv` a `.claude/skills/<nombre>`. Error → borra `.tmp`, mensaje `ERROR <nombre>: <causa>`, exit 1. Al final escribe `.impeccable/config.json` con `{"telemetry": false}` si `impeccable` está en el manifiesto. `--dry-run` imprime `instalaría <nombre> desde <repo>@<commit>:<ruta>` sin red.

Skills (spec §5.3). Para cada una el implementador localiza la `ruta` real dentro del repo y el `commit` actual de `main`:

| nombre | repo | agentes |
| :-- | :-- | :-- |
| impeccable | pbakaus/impeccable | ui, ux-ritual |
| ui-ux-pro-max | nextlevelbuilder/ui-ux-pro-max-skill | ui, ux-ritual |
| emil-design-eng, animation-performance, review-animations | emilkowalski/skills | ui |
| mobile-native | emilkowalski/skills | ux-ritual |
| wcag-audit-patterns | wshobson/agents | ux-ritual |
| prompt-engineering-patterns | wshobson/agents | barista |
| github-actions-templates | wshobson/agents | arquitectura-ios |
| writing-anti-ai | Galaxy-Dawn/claude-scholar | marca |
| react-best-practices | vercel-labs/agent-skills | arquitectura-ios |
| webapp-testing | anthropics/skills | verifier |
| grilling | mattpocock/skills | moderador |

- [ ] **Step 1: Test que falla** `instalar-skills.test.sh`: (a) `--dry-run` imprime una línea `instalaría` por cada entrada del manifiesto y sale 0; (b) con un manifiesto temporal (`MANIFIESTO=<tmp>`) que apunta a `commit: "0000000"` inexistente → exit 1, salida contiene `ERROR`, y no existe `.claude/skills/<nombre>` ni `.tmp`.
- [ ] **Step 2:** Run `bash scripts/agencia/instalar-skills.test.sh` → FAIL.
- [ ] **Step 3:** Implementar el script (respeta `MANIFIESTO` env, por defecto `.claude/agencia/skills-externas.json`; parsea con `node -e`).
- [ ] **Step 4: Revisión de seguridad por skill.** Para cada skill: clonar a `$TMPDIR`, leer `SKILL.md` y cada script referenciado. Registrar en `notas`: red, hooks, comandos que ejecuta. Aplicar la regla de la spec: comportamiento conocido (telemetría/hook de impeccable, `npx impeccable detect`, Python de ui-ux-pro-max) → aceptar y configurar; no documentado → descartar. **Si se descarta `impeccable` o `ui-ux-pro-max` → `[CHECKPOINT: User Review]`.** Las demás descartadas se anotan en el resumen final y se quitan de los `skills:` de Task 6.
- [ ] **Step 5:** Completar `skills-externas.json` con `ruta`, `commit`, `licencia`, `notas` reales. Run `bash scripts/agencia/instalar-skills.test.sh` → PASS.
- [ ] **Step 6:** Run `DO_NOT_TRACK=1 bash scripts/agencia/instalar-skills.sh` → Expected: cada skill en `.claude/skills/<nombre>/SKILL.md`; `cat .impeccable/config.json` → `{"telemetry": false}`; `git status --short .claude/skills` → vacío (ignoradas).
- [ ] **Step 7: Commit**
```bash
git add .claude/agencia/skills-externas.json scripts/agencia/instalar-skills.sh scripts/agencia/instalar-skills.test.sh
git commit -m "feat(agencia): manifiesto e instalador de skills externas"
```

---

### Task 5: Skills de conocimiento propio

**Files:** Create `.claude/skills/beantag-{barista,brand,guest-nfc,webkit-ios}/SKILL.md`

**Interfaces:**
- Produces: skills con frontmatter `name: beantag-<x>` y `description:` que empieza por "Conocimiento de BeanTag sobre …. Úsala cuando …". Los agentes las referencian por `name`.

Contenido obligatorio (extraído leyendo las fuentes, no de memoria; cada afirmación cita archivo:línea o sección):
- `beantag-barista`: tabla de los 8 molinos con su escala → D50 tal como está en `frontend/src/utils/grinders.js`; capacidades y bypass (AeroPress Go 210 ml, AeroPress 250 ml, Pulsar Mini 400 ml) desde `backend/aiEngine.js`; lógica de `sensoryTuner.js` (síntoma → ajuste); etapas de `brewStages.js`; cascada de modelos y fallback offline; qué script verifica cada cosa (`verify_grinders.mjs`, `test_sensory_tuner.mjs`, `test_pulsar_mini*.mjs`).
- `beantag-brand`: isotipo (`-28°`, `#C23B22` sobre `#FBFAF8`, SVG canónico), tipografías y `opsz`, lista de 17 temas, 8 estilos de tarjeta con su archivo, "qué NO es BeanTag", regla de colores solo vía tokens, voz editorial.
- `beantag-guest-nfc`: flujo `/batch/:id` público (qué campos devuelve `server.js` a no-dueños, banner de solo lectura en el frontend), `beantag://batch/<id>` (`Info.plist`, `SceneDelegate.swift`, parsing en `App.jsx`), reglas: cero acciones destructivas visibles a invitados, nunca muro de login.
- `beantag-webkit-ios`: reglas de `WORKFLOW_BRIEF` Fase 2 con ejemplo correcto/incorrecto de 2–4 líneas cada una; checklist Fase 3; flujo `.ipa` (Fase 4.3); deploy (`deploy.sh`, PM2 `beantag`); BLE Timemore vía Capacitor (`timemoreScale.js`, `TimemoreScaleContext.jsx`).

- [ ] **Step 1:** Escribir las 4 skills.
- [ ] **Step 2: Verificar.** Run: `for f in .claude/skills/beantag-*/SKILL.md; do head -4 "$f" | grep -q "^name: beantag-" && echo "OK $f" || echo "FALTA $f"; done` → Expected: 4 `OK`. Además: `for n in $(grep -oE "^\s*name: '[^']+'" frontend/src/utils/grinders.js | sed -E "s/.*name: '([^']+)'/\1/" | tr ' ' '_'); do grep -q "$(echo $n | tr '_' ' ')" .claude/skills/beantag-barista/SKILL.md || echo "FALTA $n"; done` → Expected: sin líneas `FALTA` (los 8 molinos por nombre).
- [ ] **Step 3: Commit**
```bash
git add .claude/skills/beantag-*
git commit -m "feat(agencia): skills de conocimiento propio de BeanTag"
```

---

### Task 6: Los 7 agentes

**Files:** Create `.claude/agents/{barista,marca,ui,ux-ritual,invitado-nfc,arquitectura-ios,verifier}.md`

**Interfaces:**
- Consumes: nombres de skills (Tasks 4–5), mecanismo (Task 3), `propiedad.json`.
- Produces: agentes con `name` = clave de `propiedad.json`.

Frontmatter de cada uno:
```yaml
name: <agente>
description: <Silla N · mandato>. Convocar cuando <columna "Cuándo convocarla" del brief>.
tools: Read, Grep, Glob, Bash, Edit, Write   # verifier: Read, Grep, Glob, Bash
model: inherit
skills: [<propias + externas de la spec §5.2 que pasaron Task 4>]
# si mecanismo=frontmatter: hooks PreToolUse → guardia-propiedad.mjs --agente <agente>
```
Cuerpo (secciones fijas, en este orden): `## Quién eres` (manifiesto entre comillas del brief), `## Tu dominio`, `## Tus archivos` (copiar globs de `propiedad.json`), `## Lo que sabes` (5–10 hechos clave, remitiendo a la skill propia), `## En una reunión` (formato de postura de la spec §5.4 paso 3 literal; ≤150 palabras en réplica; "fuera de mi área → deriva a <silla>"), `## Al ejecutar` (solo tus archivos; si necesitas otro archivo, detente y repórtalo; corre la verificación del SOP de tu dominio; nunca commit/push/deploy).
Específicos: `ux-ritual` incluye ergonomía (≥44 px, 390×844, CTA al pulgar, manos mojadas). `invitado-nfc` dice que su rol principal es voz y revisor de diffs de `/batch/:id`. `verifier` no opina en reuniones de decisión; revisa el diff contra el acta y reporta `APROBADO` / `CAMBIOS: <lista>`.

- [ ] **Step 1:** Escribir los 7 archivos.
- [ ] **Step 2: Verificar consistencia.** Run: `node -e "const fs=require('fs');const m=JSON.parse(fs.readFileSync('.claude/agencia/propiedad.json'));for(const a of m.especialistas){const t=fs.readFileSync('.claude/agents/'+a+'.md','utf8');const sk=(t.match(/^skills:\s*\[(.*)\]/m)||[,''])[1].split(',').map(s=>s.trim()).filter(Boolean);const falt=sk.filter(s=>!fs.existsSync('.claude/skills/'+s)&&!s.includes(':'));console.log(a, t.includes('name: '+a)?'name OK':'name MAL', falt.length?'skills faltan: '+falt:'skills OK')}"` → Expected: 7 líneas `name OK skills OK`.
- [ ] **Step 3:** (mecanismo frontmatter) invocar `ui` y pedirle editar `backend/server.js` (añadir un comentario) → Expected: bloqueado con motivo que nombra a `barista`. (mecanismo global) igual. Restaurar si algo se escribió: `git diff --stat backend/` → vacío.
- [ ] **Step 4: Commit**
```bash
git add .claude/agents
git commit -m "feat(agencia): 6 especialistas y verifier"
```

---

### Task 7: `/reunion`, acta y tablero

**Files:**
- Create: `.claude/skills/reunion/SKILL.md`, `.claude/skills/reunion/plantilla-acta.md`, `docs/agencia/board.md`, `docs/agencia/actas/.gitkeep`

**Interfaces:**
- Consumes: agentes (Task 6), skill `grilling` (Task 4).
- Produces: actas `docs/agencia/actas/YYYY-MM-DD-<slug>.md` con `Estado: propuesta|aprobada|rechazada`; filas de tablero `| AG-NNN | tarea | dueño | estado | acta | depende de |`.

`SKILL.md` (`name: reunion`, `description` que mencione "/reunion <tema>", "comité", "sillas") describe los pasos de la spec §5.4 literalmente, más:
- Antes de convocar: `echo reunion > .claude/agencia/modo`. Al terminar (o ante cualquier error/abandono): `echo off > .claude/agencia/modo`.
- Tabla de convocatoria (sillas ↔ disparadores) copiada de `MASTER_BRIEF §4` "Cuándo convocarla".
- Criterio de trivialidad: cambio en ≤1 archivo sin decisión de producto/diseño/física → proponer hacerlo directo, sin comité.
- Ronda 1: lanzar los agentes en paralelo (un mensaje con varias llamadas Agent). Ronda 2: SendMessage al mismo agente; si no disponible, llamada nueva con su postura previa + resumen.
- Siguiente ID de tablero = máximo `AG-NNN` existente + 1.
- Termina en `[CHECKPOINT: User Review]` mostrando la decisión y las tareas; al aprobar, cambia `Estado` y completa "Aprobación del usuario" con fecha.

`plantilla-acta.md` = secciones de la spec §5.5. `board.md` = encabezado de tabla + leyenda de estados (`pendiente/en curso/verificación/hecha/bloqueada`).

- [ ] **Step 1:** Escribir los archivos.
- [ ] **Step 2: Verificar estructura.** Run: `grep -c "^## " .claude/skills/reunion/plantilla-acta.md` → Expected: `6`. `grep -q "echo off > .claude/agencia/modo" .claude/skills/reunion/SKILL.md && echo OK` → `OK`.
- [ ] **Step 3: Commit**
```bash
git add .claude/skills/reunion docs/agencia
git commit -m "feat(agencia): protocolo /reunion, plantilla de acta y tablero"
```

---

### Task 8: `/ejecutar`

**Files:** Create `.claude/skills/ejecutar/SKILL.md`

**Interfaces:**
- Consumes: actas y tablero (Task 7), agentes (Task 6), `asignaciones.json` (formato en File Structure).

Pasos de la spec §5.6 más:
- Rechazar si el acta no está `aprobada`.
- Al empezar: escribir `asignaciones.json` con las asignaciones explícitas del acta para archivos sin dueño, y `echo ejecucion > .claude/agencia/modo`. Al terminar o fallar: `echo off > .claude/agencia/modo` y borrar `asignaciones.json`.
- Paralelo solo si los conjuntos de globs de las tareas no se solapan (`ui`+`ux-ritual` sobre el mismo componente → secuencia: `ux-ritual` primero).
- Tareas que tocan `/batch/:id` o deep links → `invitado-nfc` revisa el diff antes del `verifier`.
- `verifier` corre los comandos del SOP según archivos tocados y responde `APROBADO` / `CAMBIOS`. Con `CAMBIOS`, devolver al dueño una vez; si persiste → `[CHECKPOINT: User Review]`.
- Actualizar el tablero (`en curso` → `verificación` → `hecha`).
- Final: mostrar resumen + diff stat y **preguntar** al usuario por commit. Nunca push ni deploy sin pedido explícito.

- [ ] **Step 1:** Escribir `SKILL.md`.
- [ ] **Step 2:** `grep -qE "aprobada" .claude/skills/ejecutar/SKILL.md && grep -q "echo off > .claude/agencia/modo" .claude/skills/ejecutar/SKILL.md && echo OK` → `OK`.
- [ ] **Step 3: Commit**
```bash
git add .claude/skills/ejecutar
git commit -m "feat(agencia): protocolo /ejecutar"
```

---

### Task 9: Documentación

**Files:**
- Create: `docs/agencia/README.md`
- Modify: `docs/BEANTAG_MASTER_BRIEF.md` §4.1 (tabla de 7 roles y "4 Formaciones"), `docs/swarm-equipo.html` (datos de roster/skills)

- [ ] **Step 1:** `README.md`: qué es la agencia, instalación en clon limpio (`bash scripts/agencia/instalar-skills.sh`), uso de `/reunion` y `/ejecutar` con el ejemplo V60 Switch, tabla de sillas → agente → skills, cómo funciona el hook y cómo desactivarlo (`echo off`, y dónde está registrado), enlace a la spec.
- [ ] **Step 2:** §4.1 del brief: reemplazar `coordinator`/`monitor` por "moderador = sesión principal", nombres reales de agentes y skills; quitar `native_swarm*`, `swarm_monitor`, `zerker`, `milo-art-director`, `humanizer`, `ponytail-review` (o mapear a su reemplazo real). Reflejar lo mismo en `swarm-equipo.html`.
- [ ] **Step 3: Verificar.** Run: `grep -nE "native_swarm|swarm_monitor|zerker|milo-art-director|ponytail-review" docs/BEANTAG_MASTER_BRIEF.md docs/swarm-equipo.html` → Expected: sin resultados.
- [ ] **Step 4: Commit**
```bash
git add docs/agencia/README.md docs/BEANTAG_MASTER_BRIEF.md docs/swarm-equipo.html
git commit -m "docs(agencia): README y brief alineados con la agencia real"
```

---

### Task 10: Aceptación (criterios de éxito de la spec §6)

- [ ] **Step 1 (criterio 4):** `node --test scripts/agencia/ && bash scripts/agencia/instalar-skills.test.sh` → todos PASS.
- [ ] **Step 2 (criterio 2):** `/reunion cambia el texto "Guardar" por "Guardar receta" en Settings` → Expected: el moderador propone hacerlo directo, no convoca comité, `modo` queda `off`.
- [ ] **Step 3 (criterio 1):** `/reunion ¿agregamos el método V60 Switch?` → Expected: convoca al menos `barista`, `ux-ritual`, `arquitectura-ios`; posturas en formato fijo con referencias de dominio (capacidad/bypass; fricción en QuickBrew); intento de edición durante la reunión (si ocurre) bloqueado; acta `propuesta` en `docs/agencia/actas/`; tareas `AG-001…` en `board.md`; `modo` = `off` al final. `[CHECKPOINT: User Review]`: el usuario decide si aprobar y ejecutar esa acta o rechazarla (la ejecución real es opcional para la aceptación).
- [ ] **Step 4 (criterio 3, si el usuario aprueba el acta):** `/ejecutar <acta>` → `git diff --name-only` ⊆ propiedad de los dueños asignados; reporte del `verifier`.
- [ ] **Step 5 (criterio 5):** `git clone . "$TMPDIR/beantag-clon" && cd "$TMPDIR/beantag-clon" && ls .claude/agents .claude/skills .claude/hooks .claude/agencia && bash scripts/agencia/instalar-skills.sh --dry-run` → agentes, skills propias, hook y manifiesto presentes; dry-run lista las externas. Borrar el clon.
- [ ] **Step 6:** Reportar al usuario: resultados, skills descartadas (si hubo), y el acta generada.
