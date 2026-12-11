---
name: ejecutar
description: "Ejecuta un acta aprobada de BeanTag. Usar con /ejecutar <acta> solo cuando el acta está en Estado aprobada: ordena las tareas por dependencias, despacha a cada dueño (en paralelo solo si sus propiedades no se solapan), pasa por el verifier, actualiza el tablero y pregunta al usuario por el commit."
---

# /ejecutar — Ejecución de un acta aprobada

**Uso:** `/ejecutar <acta>` (ruta en `docs/agencia/actas/`, o el slug).

**El moderador eres tú, la sesión principal.** Los especialistas editan solo su propiedad; tú orquestas, editas el tablero `docs/agencia/board.md` y eres el único que puede commitear.

## 0. Si algo falla o el usuario aborta (PRIMERO)

**Ante cualquier error, abandono o corte del usuario, antes de informar:**

```bash
echo off > .claude/agencia/modo
rm -f .claude/agencia/asignaciones.json
```

Nunca dejes el modo en `ejecucion` ni `asignaciones.json` huérfano. Marca en el tablero las tareas afectadas (`bloqueada` o su estado real) e informa.

## 1. Validar el acta

1. Lee el acta. Si **no** dice `Estado: aprobada` (es `propuesta` o `rechazada`) → **rechaza**: explica que hace falta aprobación (`/reunion` → `[CHECKPOINT: User Review]`) y **no cambies el modo**.
2. Extrae la sección `## Tareas` (ID `AG-NNN`, tarea, dueño, depende de). Comprueba que cada ID existe en el tablero; si no, informa y detente.
3. Ignora tareas ya `hecha`. Ordena el resto por dependencias (una tarea no empieza hasta que sus dependencias estén `hecha`). Ciclo o dependencia inexistente → detente (sección 0).

## 2. Preparar (justo antes del primer despacho)

1. Escribe `.claude/agencia/asignaciones.json` con la forma exacta:
   ```json
   { "acta": "<ruta del acta>", "extra": { "<agente>": ["<ruta relativa>", "..."] } }
   ```
   `extra` contiene **solo** las asignaciones explícitas del acta para archivos **sin dueño** en `.claude/agencia/propiedad.json` (si no hay, `"extra": {}`).
2. `echo ejecucion > .claude/agencia/modo`
3. Tablero: pasa las tareas a despachar a `en curso`.

## 3. Paralelo o secuencia

Compara, por tarea, los globs de su dueño en `propiedad.json` (`propiedad.<agente>`; gana el glob más específico) **y** los archivos concretos que cita la tarea.

- **Paralelo:** solo si los conjuntos no se solapan. Un solo mensaje con varias llamadas `Agent`.
- **Secuencia:** si se solapan o hay dependencia. Caso fijo: `ui` + `ux-ritual` sobre el mismo componente → **`ux-ritual` primero**, luego `ui`.
- En la duda, secuencia.

## 4. Despachar a los dueños

Llamada `Agent` con `subagent_type: <dueño>` (barista, marca, ui, ux-ritual, invitado-nfc, arquitectura-ios). El prompt incluye: la ruta del acta (que lea decisión y tarea), el ID y texto de **su** tarea, los archivos concretos, "edita solo tu propiedad; no commitees, no push, no deploy" y que responda con la lista de archivos tocados y un resumen.

Si el hook bloquea una edición ("fuera de tu propiedad"), **no lo esquives**: sigue la derivación que indica el mensaje (otra tarea/dueño o asignación explícita en el acta; si hace falta, pide al usuario ampliar el acta). Si un dueño falla → sección 0.

## 5. Revisión de invitado (condicional)

Si alguna tarea toca `/batch/:id`, deep links, etiquetas NFC/QR o el modo invitado → `Agent` con `subagent_type: invitado-nfc` para que **revise el diff** (`git diff`, solo lectura) **antes** del `verifier`. Sus objeciones vuelven al dueño igual que un `CAMBIOS` (sección 6).

## 6. Verificación

Al terminar las ediciones, pasa las tareas a `verificación` en el tablero y lanza `Agent` con `subagent_type: verifier`: dale el acta, las tareas y la lista de archivos tocados. El verifier corre **solo** los comandos del SOP que correspondan a esos archivos y revisa el diff contra el acta:

`npm run build-frontend` · `npm run audit:ui` · `node scripts/verify_grinders.mjs` · `node scripts/verify_cards_render.mjs` · `node --test 'scripts/agencia/**/*.test.mjs'` · `plutil -lint …`

Responde `APROBADO` o `CAMBIOS: <lista>`.

- **`APROBADO`** → tareas a `hecha`.
- **`CAMBIOS`** → devuelve la lista al dueño correspondiente **una vez** (tarea de vuelta a `en curso`), y repite la verificación.
- **Si persiste** tras esa vuelta → **`[CHECKPOINT: User Review]`**: detente, muestra al usuario lo que falla y deja la tarea en `verificación` o `bloqueada`; sección 0 si se abandona.

## 7. Cierre

1. Restaura: `echo off > .claude/agencia/modo` y `rm -f .claude/agencia/asignaciones.json`.
2. Comprueba el tablero (cada tarea en su estado real; el moderador es el único que lo edita).
3. Muestra el **resumen**: tareas por estado, archivos tocados por dueño, resultado del verifier, y `git diff --stat`.
4. **Pregunta** al usuario si quiere commitear (propón mensaje). Solo tú commiteas, y solo tras su OK; los especialistas no pueden.
5. **Nunca** `git push` ni `./deploy.sh` salvo petición explícita del usuario (Fase 4 del SOP).
