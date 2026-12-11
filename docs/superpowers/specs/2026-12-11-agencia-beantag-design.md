# Agencia BeanTag v1 — Diseño

- **Fecha:** 2026-12-11
- **Estado:** borrador para aprobación
- **Contexto previo:** `docs/AUDITORIA_SISTEMA_2026-12-11.md` (local), `docs/BEANTAG_MASTER_BRIEF.md §4`, `docs/WORKFLOW_BRIEF.md`

---

## 1. Intención (el porqué)

Hoy BeanTag se construye con un agente generalista. El comité de 6 sillas y el swarm de 7 roles existen solo en documentos (`MASTER_BRIEF §4`, `swarm-equipo.html`); ninguno está implementado y varias skills citadas no están instaladas.

**Lo que falta, en palabras del usuario:** *"tener elementos individuales que tengan áreas del conocimiento específicas"*. La agencia convierte cada silla en un **especialista real** —con su propio contexto, sus skills y su conocimiento del dominio— y les da una forma de **reunirse** para combinar miradas antes de decidir y luego ejecutar.

## 2. Objetivos, no-objetivos y anti-objetivos

**Objetivos**
1. 6 especialistas + 1 verificador definidos como subagentes de Claude Code, versionados en el repo.
2. Cada especialista carga conocimiento específico: skills externas seleccionadas + skills propias de BeanTag.
3. Un comando `/reunion` que corre un comité moderado (2 rondas), deja un **acta** y crea tareas en un **tablero**, todo en archivos del repo.
4. Un comando `/ejecutar` que lleva las tareas aprobadas de un acta a cambios de código por sus dueños, con verificación final.

**No-objetivos (v1)**
- Agent Teams experimental de Claude Code (posible v2; el protocolo se diseña para migrar).
- Claude Duet (app aparte, no lee `.claude/`); idea futura: "secretario" que avise de actas pendientes.
- Refactor de `server.js`, CI o fixes de seguridad de la auditoría (son tareas que la agencia puede tomar *después*).
- Agencia genérica para otros proyectos.

**Anti-objetivos (fracaso aunque "funcione")**
- Reuniones caras para cambios triviales (un typo no convoca comité).
- Especialistas que editan archivos fuera de su propiedad.
- Decisiones sin acta, o actas que nadie aprobó ejecutándose.
- Agentes que hacen commit, push o `./deploy.sh` por su cuenta.
- Especialistas genéricos que opinan de todo: cada uno habla desde su dominio o declara "fuera de mi área".

## 3. Restricciones

- **Plataforma:** Claude Code nativo (decidido por el usuario). Un subagente **no puede lanzar otros subagentes** → el moderador es la **sesión principal**, guiada por la skill `/reunion`.
- **Alcance:** solo BeanTag; reutiliza sillas, mandatos y "cuándo convocarla" del `MASTER_BRIEF §4`.
- **Actas y tablero:** archivos versionados en el repo (decidido por el usuario).
- **Formato de reunión:** comité con moderador (decidido por el usuario).
- `.claude/` hoy está en `.gitignore` → hay que abrir `agents/`, `skills/` (solo las propias), `hooks/`, `agencia/` y `settings.json`.
- **Paso 0 (decidido por el usuario):** antes de construir, commitear en un commit propio los cambios pendientes de `docs/BEANTAG_MASTER_BRIEF.md`, `docs/WORKFLOW_BRIEF.md` y el archivo nuevo `docs/swarm-equipo.html`.
- Las instrucciones globales del usuario exigen pausar en `[CHECKPOINT: User Review]`; el protocolo usa ese mismo marcador.
- Idioma de agentes, actas y tablero: **español**.

## 4. Enfoques considerados

| Enfoque | Trade-off | Decisión |
| :-- | :-- | :-- |
| **A. `/reunion` moderada desde la sesión principal** — especialistas como subagentes; rondas en paralelo; el moderador consolida | Predecible, auditable, contexto propio por experto, estable. Los agentes no se hablan directo (todo pasa por el moderador). | **Elegido por el usuario.** |
| B. Agent Teams experimental — compañeros que se escriben entre sí | Debate real par-a-par, pero flag experimental, más tokens y cierre poco claro. | Descartado para v1; migración futura. |
| C. Un solo agente que hace de todas las sillas | Barato, pero no hay conocimiento separado: contradice el porqué. | Descartado. |

## 5. Diseño

### 5.1 Estructura de archivos

```
.claude/
  agents/
    barista.md            # Silla 1
    marca.md              # Silla 2
    ui.md                 # Silla 3
    ux-ritual.md          # Silla 4
    invitado-nfc.md       # Silla 5
    arquitectura-ios.md   # Silla 6
    verifier.md           # QA independiente
  skills/
    reunion/SKILL.md            # protocolo del comité (moderador)
    ejecutar/SKILL.md           # protocolo de ejecución de un acta
    beantag-barista/SKILL.md    # conocimiento propio
    beantag-brand/SKILL.md
    beantag-guest-nfc/SKILL.md
    beantag-webkit-ios/SKILL.md
    <skills externas: instaladas por script, NO versionadas, ver 5.3>
  agencia/
    propiedad.json        # mapa agente → globs de archivos (fuente única para hook y /ejecutar)
    skills-externas.json  # manifiesto: nombre, fuente, versión/commit, agentes que la usan
    modo                  # estado actual: reunion | ejecucion | off (lo escribe el moderador; no versionado)
  hooks/
    guardia-propiedad.*   # hook PreToolUse (ver 5.8)
  settings.json           # registra el hook (versionado)
scripts/agencia/
  instalar-skills.sh      # lee skills-externas.json e instala en .claude/skills/
docs/agencia/
  README.md               # cómo usar la agencia
  board.md                # tablero
  actas/YYYY-MM-DD-<slug>.md
```

`.gitignore`: reemplazar `.claude/` por `.claude/*` con excepciones `!.claude/agents/`, `!.claude/hooks/`, `!.claude/agencia/`, `!.claude/settings.json` y, dentro de skills, solo las propias (`!.claude/skills/reunion/`, `!.claude/skills/ejecutar/`, `!.claude/skills/beantag-*/`). Siguen ignorados `settings.local.json`, `.claude/agencia/modo` y las skills de terceros. Añadir `.impeccable/`.

### 5.2 Especialistas

Cada archivo de `.claude/agents/` lleva frontmatter (`name`, `description` con *cuándo convocarlo*, `tools`, `skills`, `model`) y un cuerpo con: manifiesto de la silla (del brief), dominio, archivos de su propiedad, conocimiento clave, cómo responder en reunión y cómo ejecutar.

| Agente | Silla / mandato | Propiedad exclusiva (ejecución) | Skills |
| :-- | :-- | :-- | :-- |
| `barista` | 1 · "La física manda" + backend IA | `backend/**` (excepto `public/`), `frontend/src/utils/{grinders,sensoryTuner,brewStages,famousRecipes,waterProfiles,roast}.js`, `frontend/src/schemas/**` | `beantag-barista`, `prompt-engineering-patterns` |
| `marca` | 2 · Dirección de Arte & Marca | `frontend/src/utils/{stickerCards,storyCards,cardGenerator,trendCards,theme,wrappedStats,wrappedAudio,coffeeMapGeo,scaIcons}.*`, `frontend/src/components/icons/**`, `frontend/src/components/wrapped/**`, `Wrapped2026Modal.jsx`, `StickerShareModal.jsx`, imágenes/logos de `frontend/public/`, `DESIGN.md` | `beantag-brand`, `writing-anti-ai` |
| `ui` | 3 · Elevación tonal, tipografía, tokens | `frontend/src/styles/**`, `frontend/src/index.css` | `impeccable`, `ui-ux-pro-max`, `emil-design-eng`, `animation-performance`, `review-animations` |
| `ux-ritual` | 4 · Fricción a las 7:30 con manos mojadas | `frontend/src/components/**` y `frontend/src/context/**` salvo lo asignado a otros, `frontend/src/App.jsx`, `frontend/src/main.jsx`, `frontend/index.html`, `frontend/src/utils/baristaAudio.js` | `impeccable`, `ui-ux-pro-max`, `mobile-native`, `wcag-audit-patterns` |
| `invitado-nfc` | 5 · Lectura pública sin muros | `NfcToolsModal.jsx`. Es sobre todo **voz en reuniones y revisor**: las tareas de la vista pública `/batch/:id` las ejecutan `ux-ritual`/`barista`, y el acta exige que `invitado-nfc` revise ese diff | `beantag-guest-nfc` |
| `arquitectura-ios` | 6 · Código mínimo, sin bugs WebKit | `frontend/ios/**`, `capacitor.config.*`, `.github/workflows/**`, `deploy.sh`, `get_logs.sh`, `frontend/vite.config.js`, todos los `package.json` y lockfiles, `scripts/**`, `frontend/src/utils/{api,timemoreScale}.js`, `frontend/public/{sw.js,manifest.json}` | `beantag-webkit-ios`, `react-best-practices`, `github-actions-templates`, `security-review` |
| `verifier` | QA cruzado, solo lectura | ninguno (corre comandos de verificación) | `webapp-testing`, `superpowers:requesting-code-review` |

**Regla por defecto:** todo archivo no listado en `propiedad.json` no tiene dueño; el moderador lo asigna explícitamente en el acta (y el hook lo permite solo para esa tarea) o propone actualizar `propiedad.json`. `docs/**` y `.claude/**` son del moderador (sesión principal). Solo `arquitectura-ios` puede correr `npm install` o tocar lockfiles. La tabla de arriba es el contenido inicial de `propiedad.json`; el constructor la valida contra el árbol real de `frontend/src/utils/` y asigna lo que falte siguiendo el criterio de dominio.

Reglas:
- En **reunión**, todos los especialistas tienen herramientas de **solo lectura** (Read, Grep, Glob, y Bash solo para comandos de lectura).
- En **ejecución**, un especialista edita **solo** su propiedad. Si una tarea cruza propiedades se parte en subtareas con dueños distintos.
- Archivos compartidos conflictivos (`ui` ↔ `ux-ritual` en un mismo componente): `ux-ritual` es dueño del `.jsx`, `ui` de los estilos; se ejecutan **en secuencia**, nunca en paralelo.
- Si un especialista detecta que algo está fuera de su dominio, lo dice y sugiere a qué silla corresponde.

### 5.3 Skills

**Externas** (aprobadas por el usuario; instalación a nivel proyecto en `.claude/skills/`):

| Skill | Fuente | Para |
| :-- | :-- | :-- |
| impeccable | `pbakaus/impeccable` (Apache-2.0) | ui, ux-ritual |
| ui-ux-pro-max | `nextlevelbuilder/ui-ux-pro-max-skill` (MIT, requiere Python 3) | ui, ux-ritual |
| emil-design-eng, animation-performance, review-animations, mobile-native | `emilkowalski/skills` | ui, ux-ritual |
| wcag-audit-patterns, prompt-engineering-patterns, github-actions-templates | `wshobson/agents` | ux-ritual, barista, arquitectura-ios |
| writing-anti-ai | `Galaxy-Dawn/claude-scholar` | marca |
| react-best-practices | `vercel-labs/agent-skills` | arquitectura-ios |
| webapp-testing | `anthropics/skills` | verifier |
| grilling | `mattpocock/skills` | moderador (Fase 1 del SOP, equivale a `/grill-me`) |

Distribución (decidido por el usuario): **manifiesto + script**. `.claude/agencia/skills-externas.json` lista cada skill con su fuente y commit/versión fijados; `scripts/agencia/instalar-skills.sh` las instala en `.claude/skills/`. El código de terceros **no se commitea**.

Condiciones de instalación:
- Antes de fijar cada una en el manifiesto: leer su `SKILL.md` y scripts.
- Comportamiento **conocido y esperado** se acepta y se configura: impeccable con **telemetría apagada** (`.impeccable/config.json` → `"telemetry": false`, o `DO_NOT_TRACK=1`) y **sin su hook de diseño** en v1; `npx impeccable detect` y los scripts Python de ui-ux-pro-max están permitidos.
- Comportamiento **no documentado** (red oculta, hooks inesperados, comandos destructivos) → la skill se descarta. Si la descartada es `impeccable` o `ui-ux-pro-max`, **parar y consultar al usuario** antes de seguir; para las demás, seguir sin ella y anotarlo.
- Ya disponibles sin instalar: `security-review`, `superpowers:requesting-code-review`.

**Propias** (se escriben a partir del repo, no de memoria):

| Skill | Fuentes en el repo |
| :-- | :-- |
| `beantag-barista` | `grinders.js` (8 molinos, D50), `sensoryTuner.js`, `brewStages.js`, capacidades/bypass en `aiEngine.js`, `scripts/verify_grinders.mjs`, `MASTER_BRIEF` Silla 1 |
| `beantag-brand` | `MASTER_BRIEF §1–3` (logo, tipografía, 17 temas, 8 tarjetas), `DESIGN.md`, `tokens.css` |
| `beantag-guest-nfc` | `MASTER_BRIEF` Silla 5, ruta `/batch/:id` en `server.js` y `App.jsx`, `NfcToolsModal.jsx`, `Info.plist`/`SceneDelegate.swift` |
| `beantag-webkit-ios` | `WORKFLOW_BRIEF` Fase 2 y 3 (portal, `<details>`, hooks, `parseFloat`), deep links, CI iOS, `deploy.sh` |

La ergonomía UX (≥44 px, 390×844, CTA al pulgar) va en el cuerpo de `ux-ritual.md`, no necesita skill aparte.

### 5.4 Protocolo `/reunion`

**Uso:** `/reunion <tema> [sillas: barista,ui,...]`

1. **Encuadre (moderador).** Reformula el tema en 1 frase y la pregunta a decidir. Si el tema es ambiguo, aplica `grilling` con el usuario antes de convocar. Si es trivial (un archivo, sin decisión de producto), lo dice y propone hacerlo directo, sin reunión.
2. **Convocatoria.** Elige sillas según la columna "Cuándo convocarla" del brief; el usuario puede forzar la lista. Mínimo 2, máximo 6. El `verifier` no opina en reuniones de decisión.
3. **Ronda 1 — Posturas (en paralelo).** Cada especialista recibe: tema, pregunta, contexto mínimo (archivos/rutas relevantes). Responde con este formato fijo:
   ```
   ## Postura — <silla>
   - Voto: A favor | En contra | Condicionado (condición)
   - Propuesta: …
   - Riesgos en mi dominio: …
   - Archivos que tocaría: …
   - Fuera de mi área (derivar a): …
   - Confianza: alta | media | baja
   ```
4. **Ronda 2 — Réplica.** El moderador envía a **cada mismo agente** (continuando su contexto, vía SendMessage) el resumen de las demás posturas. Si continuar el contexto no está disponible, se aceptan llamadas nuevas al mismo tipo de agente incluyendo su postura de ronda 1 + el resumen de las demás. Cada uno responde: qué cambia de su postura, objeciones **bloqueantes** (si las hay) y acuerdos. Límite: 150 palabras.
5. **Ronda 3 (solo si hay bloqueo).** Una única ronda extra entre las sillas en conflicto. Si sigue el bloqueo → se escala al usuario.
6. **Decisión.** El moderador escribe el acta con: decisión, alternativas descartadas, votos, objeciones y cómo se resolvieron, tareas con dueño.
7. **`[CHECKPOINT: User Review]`.** El acta queda en estado `propuesta`. El usuario la aprueba, la modifica o la rechaza. Sin aprobación no se ejecuta nada.

### 5.5 Acta y tablero

**Acta** `docs/agencia/actas/YYYY-MM-DD-<slug>.md`:
```
# Acta — <tema>
- Fecha · Estado: propuesta | aprobada | rechazada
- Pregunta · Sillas convocadas
## Posturas (resumen por silla, voto)
## Réplicas y objeciones
## Decisión
## Alternativas descartadas
## Tareas (ID, tarea, dueño, depende de)
## Aprobación del usuario
```

**Tablero** `docs/agencia/board.md`: una tabla `ID | Tarea | Dueño | Estado (pendiente/en curso/verificación/hecha/bloqueada) | Acta | Depende de`. IDs `AG-001…`. Lo edita solo el moderador.

### 5.6 Protocolo `/ejecutar`

**Uso:** `/ejecutar <acta>` (solo actas `aprobada`).

1. Ordena las tareas por dependencias. Tareas con propiedades disjuntas → en paralelo; si no → en secuencia.
2. Cada dueño recibe su tarea + acta y edita solo su propiedad.
3. El `verifier` corre las verificaciones del SOP según los archivos tocados (`npm run build-frontend`, `verify_grinders.mjs`, `verify_cards_render.mjs`, `plutil -lint`) y revisa el diff contra el acta.
4. El moderador actualiza el tablero y muestra un resumen.
5. **Commit, push y deploy: solo la sesión principal, y solo con OK explícito del usuario** (Fase 4 del SOP).

### 5.7 Guardia de propiedad (hook) — decidido por el usuario

Todos los especialistas tienen en `tools` las herramientas de edición y Bash; las reglas las impone un hook `PreToolUse` versionado (`.claude/hooks/guardia-propiedad.*`, registrado en `.claude/settings.json`). El hook:

1. Lee el modo en `.claude/agencia/modo` (`reunion` | `ejecucion` | `off`). El moderador lo escribe al empezar y terminar cada `/reunion` y `/ejecutar`. Si el archivo no existe → `off` (la sesión principal trabaja normal; un especialista invocado en `off` se comporta como en `ejecucion` sin asignaciones extra, para que nunca quede sin restricciones).
2. Identifica qué agente hace la llamada (campo de agente en el input del hook; si la versión de Claude Code no lo expone, usar `hooks:` en el frontmatter de cada agente pasando su nombre). **El constructor verifica cuál de los dos mecanismos funciona** antes de escribir el resto.
3. En modo `reunion`: bloquea Edit/Write/NotebookEdit de cualquier especialista.
4. En modo `ejecucion`: permite Edit/Write solo si la ruta cae en los globs del agente en `propiedad.json` (o en una asignación explícita del acta activa).
5. Siempre, para especialistas: bloquea en Bash `git commit|push|reset|checkout|rebase|merge`, `./deploy.sh`, `ssh`, `rm -rf`, y `npm install`/`npm i` salvo `arquitectura-ios`. El `verifier` solo puede correr los comandos de verificación del SOP.
6. Al bloquear, devuelve un mensaje claro en español (qué se bloqueó y a qué silla derivar).
7. **No afecta a la sesión principal** (moderador), que sigue bajo los permisos normales del usuario.

Debe tener tests (un script que simula inputs del hook y comprueba permitir/bloquear) en `scripts/agencia/`.

### 5.8 Documentación

- `docs/agencia/README.md`: qué hay, cómo usar `/reunion` y `/ejecutar`, ejemplo.
- `MASTER_BRIEF §4.1` y `swarm-equipo.html`: actualizar nombres de agentes y skills a los reales (quitar `native_swarm`, `monitor`, `zerker`, etc.).

## 6. Criterios de éxito

1. `/reunion ¿agregamos el método V60 Switch?` convoca al menos barista, ux-ritual y arquitectura-ios; cada postura usa su dominio (p. ej. barista cita capacidad/bypass, ux-ritual cita fricción en QuickBrew) y se produce un acta `propuesta` con tareas en el tablero.
2. Un tema trivial ("cambia un texto en Settings") no abre comité.
3. Tras aprobar un acta, `/ejecutar` produce cambios solo en archivos de los dueños, y el `verifier` reporta las verificaciones del SOP.
4. El hook bloquea: una edición durante `/reunion`, una edición fuera de la propiedad durante `/ejecutar`, y `git commit`/`./deploy.sh` de un especialista (probado con su script de tests).
5. En un clon limpio: agentes, skills propias, hook y manifiesto vienen versionados; `scripts/agencia/instalar-skills.sh` instala las externas y la agencia queda operativa.

## 7. Decisiones tomadas por el diseñador (revisables)

- 6 especialistas separados (no se fusionan UI y UX como en el swarm del brief), porque el porqué es conocimiento específico por área.
- `monitor` y `coordinator` como subagentes se eliminan: el moderador es la sesión principal.
- `model: inherit` para todos los agentes en v1; ajustar costos después.
- Respuestas de réplica limitadas a 150 palabras y máximo 3 rondas, para contener tokens.
- impeccable sin hook y sin telemetría.
- Propiedad completa de archivos y regla por defecto (5.2); `invitado-nfc` actúa sobre todo como voz y revisor.
- Si una skill clave de UI no pasa la revisión, se para y se consulta; las demás se omiten con nota.
- Ronda 2 con continuidad de contexto, con alternativa de llamada nueva si no está disponible.

## 8. Lo que queda al constructor

- Redacción exacta de cada agente y skill propia (respetando 5.2–5.3 y extrayendo de las fuentes indicadas).
- Método de instalación de cada skill externa (CLI del proyecto, `npx`, o copia manual), siempre a nivel proyecto.
- Selección de "contexto mínimo" que el moderador pasa a cada silla.
- Ejemplo de acta para el README.
