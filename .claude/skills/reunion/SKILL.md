---
name: reunion
description: "Convoca al comité de BeanTag (las sillas/especialistas) con moderación estricta de rondas. Usar con /reunion <tema> [sillas: barista,ui,...] cuando hay que decidir algo de producto, diseño, física del café, UX, NFC o arquitectura antes de ejecutar. Produce un acta en docs/agencia/actas/ y tareas en el tablero."
---

# /reunion — Comité moderado de BeanTag

**Uso:** `/reunion <tema> [sillas: barista,ui,...]`

**El moderador eres tú, la sesión principal de Claude Code** (los subagentes no pueden lanzar subagentes). Los especialistas solo opinan; tú encuadras, moderas, decides el acta y editas `docs/agencia/`. En reunión nadie edita código.

## 0. Modo y seguridad (obligatorio)

- Antes de convocar: `echo reunion > .claude/agencia/modo`
- Al terminar la reunión: `echo off > .claude/agencia/modo`
- **Si algo falla o el usuario corta/abandona, primero `echo off > .claude/agencia/modo`** y luego informa. Nunca dejes el modo en `reunion` tras terminar.
- El hook de propiedad lee ese archivo (`reunion|ejecucion|off`).

## 1. Encuadre (moderador)

1. Reformula el tema en **1 frase** y la **pregunta a decidir**.
2. Si el tema es **ambiguo**, aplica la skill `grilling` (`.claude/skills/grilling`) con el usuario **antes** de convocar.
3. **Criterio de trivialidad:** cambio en ≤1 archivo sin decisión de producto, diseño ni física del café → dilo, propón hacerlo directo y **no convoques** (no cambies el modo).

## 2. Convocatoria

Elige sillas según esta tabla (de `docs/BEANTAG_MASTER_BRIEF.md §4`, "Cuándo convocarla"). El usuario puede forzar la lista con `sillas:`. **Mínimo 2, máximo 7.** El `verifier` **no** opina en reuniones de decisión.

| Agente (`subagent_type`) | Silla | Cuándo convocarla |
| :-- | :-- | :-- |
| `barista` | 1 · Barista Profesional | Cambios en `aiEngine.js`, `grinders.js`, `sensoryTuner.js`, `QuickBrewView` o nuevos métodos de extracción. |
| `marca` | 2 · Director de Arte & Marca | Nuevos temas, tarjetas exportables, iconos, assets de App Store/iOS o cambios de identidad. |
| `ui` | 3 · Agente UI 2027/2028 | Rediseños de componentes, ajustes de CSS/tokens, revisión de contraste en los temas. |
| `ux-ritual` | 4 · UX Ritual & Densidad | Nuevos flujos, navegación, formularios, ergonomía móvil `390×844` o integración de hardware BLE; audita fricción y legibilidad con `impeccable`. |
| `invitado-nfc` | 5 · Cliente de Cafetería / Invitado NFC | Cambios en rutas `/batch/:id`, modo invitado, etiquetas NFC, QR o flujos de compartir. |
| `arquitectura-ios` | 6 · Arquitectura, iOS & QA | Cambios de backend, APIs IA, Capacitor/iOS, despliegue VPS o bugs de rendimiento/WebKit. |
| `mascotas` | 7 · Animador de Mascotas | Cambios en `TagoCompanion`, `CompanionSvg`, `companions.js`, sprites de `public/mascot` o animación de personajes. |

Dile al usuario qué sillas convocas y por qué (una línea).

## 3. Ronda 1 — Posturas (en paralelo)

Lanza **todos los agentes en un solo mensaje con varias llamadas `Agent`** (`subagent_type: <agente>`). Guarda el **ID de agente** que devuelve cada llamada. Cada prompt incluye: tema, pregunta a decidir, contexto mínimo (archivos/rutas relevantes), "estás en reunión: solo lectura, no edites" y exige este formato fijo:

```
## Postura — <silla>
- Voto: A favor | En contra | Condicionado (condición)
- Propuesta: …
- Riesgos en mi dominio: …
- Archivos que tocaría: …
- Fuera de mi área (derivar a): …
- Confianza: alta | media | baja
```

## 4. Ronda 2 — Réplica

Envía a **cada mismo agente** (continuando su contexto) con `SendMessage` al ID guardado un resumen de las **demás** posturas (no la suya). Cada uno responde en **máximo 150 palabras**: qué cambia de su postura, objeciones **bloqueantes** (si las hay) y acuerdos.

**Fallback** si `SendMessage` no está disponible: nueva llamada `Agent` al mismo `subagent_type`, incluyendo su postura de ronda 1 + el resumen de las demás, con el mismo límite de 150 palabras.

## 5. Ronda 3 — Solo si hay bloqueo

Si queda una objeción bloqueante, haz **una única ronda extra** solo entre las sillas en conflicto. Si el bloqueo sigue → **escala al usuario** con las posiciones enfrentadas y tu recomendación. Sin bloqueo, no hay ronda 3.

## 6. Decisión y acta

1. Copia `.claude/skills/reunion/plantilla-acta.md` a `docs/agencia/actas/YYYY-MM-DD-<slug>.md` (fecha de hoy, slug corto en minúsculas con guiones) y rellénala: decisión, alternativas descartadas, votos, objeciones y cómo se resolvieron, tareas con dueño.
2. **Tablero** `docs/agencia/board.md` (solo tú lo editas): añade una fila por tarea
   `| AG-NNN | tarea | dueño | pendiente | <ruta del acta> | depende de |`.
   **Siguiente ID = máximo `AG-NNN` existente + 1** (empieza en `AG-001`; comprueba con `grep -o 'AG-[0-9]*' docs/agencia/board.md | sort | tail -1`).
3. Las tareas con dueño usan los nombres de agente; si una tarea cruza propiedades, pártela en subtareas con dueños distintos. Archivos sin dueño: asígnalos explícitamente en el acta. Si la vista pública `/batch/:id` cambia, el acta exige que `invitado-nfc` revise el diff.
4. Deja `Estado: propuesta`.
5. Restaura el modo: `echo off > .claude/agencia/modo`.

## 7. `[CHECKPOINT: User Review]`

**Detente aquí.** Muestra al usuario la decisión, los votos, las objeciones resueltas y las tareas (IDs). Sin aprobación no se ejecuta nada.

- **Aprueba:** `Estado: aprobada` y completa "Aprobación del usuario" con la fecha. Siguiente paso: `/ejecutar`.
- **Modifica:** edita el acta, vuelve a mostrarla.
- **Rechaza:** `Estado: rechazada`, anota el motivo y marca sus tareas del tablero como `bloqueada` (o retíralas).
