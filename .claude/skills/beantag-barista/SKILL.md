---
name: beantag-barista
description: Conocimiento de BeanTag sobre física de extracción, los 8 molinos (escala de dial → micras D50), capacidades de cámara y bypass (AeroPress Go 210 ml, AeroPress 250 ml, Pulsar Mini 400 ml), corrector sensorial, etapas del cronómetro, cascada de modelos IA y fallback offline. Úsala cuando toques recetas, molienda, aiEngine.js, grinders.js, sensoryTuner.js, brewStages.js o QuickBrewView, o cuando debas validar que una receta sea físicamente posible.
---

# BeanTag · Conocimiento barista

Todo lo de abajo fue extraído del código (formato `archivo:línea`). Donde el código y los docs difieren, **manda el código** (ver "Discrepancias").

## 1. Principio rector

> "La física manda: ninguna receta bonita sirve si desborda la cámara o sugiere una molienda imposible." (`docs/BEANTAG_MASTER_BRIEF.md` §4, Silla 1)

Archivos de propiedad (Silla 1 / `barista-ai`): `backend/aiEngine.js`, `backend/server.js`, `backend/database.js`, `frontend/src/utils/grinders.js`, `frontend/src/utils/sensoryTuner.js` (MASTER_BRIEF §4.1).

## 2. Los 8 molinos y su escala → D50 (µm)

Fuente: `frontend/src/utils/grinders.js` (`GRINDERS`, líneas 42-199). Todas las curvas son lineales por tramos con anclas D50 = 180 / 320 / 620 / 780 / 1150→1300 (techo `1300`). El backend replica la inversa (`micronsToJMax`, `micronsToKUltra`… `aiEngine.js:~395-610`) y debe mantenerse 1:1.

| id | Molino | Escala (tipo, rango, default) | Paso nominal | D50 = 320 | D50 = 620 | D50 = 780 | D50 ≈ 1150 | Líneas |
|---|---|---|---|---|---|---|---|---|
| `jmax` | 1Zpresso J-Max | `stepper_3` rot.num.clic; 90 clics/rot; default 2.2.5 | 8.8 µm | 135 clics | 185 | 222 | 285 | 44-63 |
| `k_ultra` | 1Zpresso K-Ultra | `number` 2.0-13.0 paso 0.1; default 8.0 | 20 µm | 4.2 | 6.2 | 8.2 | 11.2 | 66-83 |
| `ode_gen2` | Fellow Ode Gen 2 | `number` 1.0-11.0 paso 0.1 (tercios .0/.1/.2); default 4.2; solo filtro | 30 µm | (piso 450 µm en ≤2.6) | 2.6 | 4.6 | 8.6 | 85-103 |
| `comandante` | Comandante C40 | `clicks` 6-45; default 23 | 30 µm | 13 | 17 | 25 | 33 | 104-122 |
| `femobook` | Femobook A2 | `clicks` 4-120; 40 clics/rot; default 68 | 18 µm | 14 | 50 | 68 | 96 | 123-141 |
| `kingrinder` | Kingrinder K6 | `clicks` 12-180; 60 clics/rot; default 92 | 16 µm | 38 | 74 | 102 | 142 | 142-160 |
| `timemore` | Timemore C2/C3 | `clicks` 6-36; default 17 | (28 µm en escalado) | 9 | 14 | 19 | 26 | 161-179 |
| `baratza` | Baratza Encore / ESP | `steps` 1-40; default 15; ESP Micro 1-20 / Macro 21-40 | (35 µm en escalado) | 9 | 14 | 18 | 28 | 180-198 |

Notas verificadas:
- Ode Gen 2: `odeDialToContinuous` (`grinders.js:10-19`) convierte `4.0/4.1/4.2` → `4, 4+1/3, 4+2/3`; `.3-.9` es fallback monótono. Dial real = enteros con 3 sub-pasos.
- Baratza: `parseBaratzaSetting` (`grinders.js:24-40`) distingue `ESP Ajuste N` (micro, máx 20) y `(ESP: N)` (macro). El tope de paso es 20 si es micro, 40 si no (`:339`, `sensoryTuner.js:286`).
- `getGrinderConfig(id)` (`:201-205`) devuelve `GRINDERS[0]` (J-Max) si el id no existe. Cuidado: un id mal escrito se convierte silenciosamente en J-Max.
- `parseGrindToMicrons(texto)` (`:210-224`): "espresso/fino"→270, "aeropress/go"→580, "pulsar"→780, "v60/medio fino"→720, "kalita/chemex/medio"→800, "prensa/grueso/cupping"→1000, "cold brew"→1150; default 720. Ojo: `includes('medio')` captura antes que "medio grueso" (línea 219 vs 220), por lo que "medio grueso" nunca llega a 900.
- Dosis → molienda (`grinders.js:236-243`): Darcy, **5.0 µm/g espresso, 8.0 µm/g filtro/inmersión**; `scaleGrinderSettingForDose` (`:255-378`) convierte ese delta µm a clics con el *paso nominal* de cada molino (ver columna "Paso", más `timemore` 28 y `baratza` 35). Más dosis → más grueso.
- Clamps distintos para J-Max: `scaleGrinderSettingForDose` limita a 0-360 clics (`:293`), `sensoryTuner` a 0-450 (`sensoryTuner.js:135`). Si unificas, toca ambos.

### Rangos D50 seguros por método (`normalizeRecipe`, `aiEngine.js:1030-1040`; `computeOfflineRecipe` tiene sus propios clamps en `:1490-1500`: base 200-1250, espresso 180-360, Prensa 850-1250, Pulsar 740-880, AeroPress y Go 480-720, Switch 560-860, Kalita 620-900)

| Método | min-max µm | default |
|---|---|---|
| Espresso | 200-350 | 260 |
| Pulsar Mini | 740-860 | 780 |
| AeroPress Go | 480-720 | 580 |
| AeroPress | 500-760 | 620 |
| Switch | 560-860 | 700 |
| Kalita | 620-900 | 760 |
| Origami | 540-840 | 680 |
| Chemex | 760-1020 | 880 |
| otros (V60…) | 580-860 | 720 |

Rangos de dial por método J-Max etc. están documentados en los comentarios JSDoc de cada `micronsTo*` (`aiEngine.js:408-610`), p. ej. Pulsar Mini J-Max 2.3.5-2.5.5, Femobook 64-72 clics, Kingrinder 95-108.

## 3. Capacidad de cámara y bypass

`getChamberMaxForMethod` (`aiEngine.js:275-285`):

| Método | Máx. cámara |
|---|---|
| AeroPress Go (`/\baeropress\s*go\b/i`, `:273`) | **210 ml** |
| AeroPress (`aeropress` o `aero`) | **250 ml** |
| NextLevel Pulsar Mini (`pulsar`) | **400 ml** |
| Hario Switch (`switch`) | 350 ml (no documentado en docs) |
| otros | `null` (sin límite) |

Reglas (`aiEngine.js:1513-1525`, `:691-704`):
- `chamberWaterG = min(totalWaterG, chamberMax)`; `bypassWaterG = totalWaterG - chamberWaterG`.
- Si el usuario pide `bypass_water_g > 0` y no hay exceso, se fuerza ese bypass y se resta de la cámara.
- AeroPress Go sin agua explícita ni bypass pedido y `totalWater > 215` → se fija en **210** (`:1520-1522`; en `normalizeRecipe` `:692-693`).
- El bypass se emite como paso explícito `Bypass en taza` (`aiEngine.js:902-916`, `water_g = effectiveBypassG`) **después** del prensado/drenaje; los pasos con `bypass` en label se filtran y reinsertan (`:711-714`). No se genera bypass en modo `iced`.
- Pulsar Mini: válvula `closed → half → open`, "no-bypass" = percolación pura (sin relación con el agua de bypass); bloom = `dose*(60/18)` g (`:1531`).
- Invariante de verificación: la suma de `water_g` de pasos de cámara ≤ `chamberMax`, y cámara + bypass = agua total.

## 4. Corrector sensorial (`sensoryTuner.js`)

Regla de oro: **1 variable por vez** — primero molienda; solo si la molienda ya está en su límite se toca temperatura (±1 °C, acotada 70-100 °C) (`:318-352`).

### Diagnóstico (`evaluateDiagnosis`, `:36-90`)
Puntuación: `taste` sour −2 / bitter +2; `flow` fast −1 / slow +1; `body` thin −1 / astringent +1.

| Condición (orden de evaluación) | Diagnóstico | rating |
|---|---|---|
| (sour+slow) ó (bitter+fast) ó (sour+astringent) | `channeling` | 3 si ≥2 defectos, si no 4 |
| taste balanced + body thin | `under-concentrated` | 4 |
| score < 0 | `sub-extracted` | 3/4 |
| score > 0 | `over-extracted` | 3/4 |
| defects ≥ 2 con score 0 | `channeling` | 3 |
| nada | `balanced` | 5 |

### Síntoma → ajuste (`computeSensoryCorrection`, `:101-362`)
| Diagnóstico | Molienda | Temperatura | Mensaje |
|---|---|---|---|
| `sub-extracted` (ácido/flujo rápido/aguado) | **más fino** (−`stepMagnitude`) | 0; si ya en límite fino → **+1 °C** | cerrar molienda, temp estable |
| `over-extracted` (amargo/lento/astringente) | **más grueso** (+`stepMagnitude`) | 0; si en límite grueso → **−1 °C** | abrir molienda |
| `under-concentrated` | sin cambio | 0 | cerrar ratio (ej. 1:16 → 1:15) |
| `channeling` | sin cambio | 0 | WDT uniforme y vertido laminar |
| `balanced` | sin cambio | 0 | "Extracción impecable" |

`stepMagnitude` = `METHOD_STEP_TABLE[molino][categoría]` (`:16-25`), con categoría de `classifyBrewMethod` (`:9-14`: `espresso`; `prensa|french|aeropress|clever|switch|steep` → `immersion`; resto `filter`):

| Molino | espresso | filter | immersion |
|---|---|---|---|
| jmax (clics) | 2 | 6 | 9 |
| k_ultra (dial) | 0.1 | 0.2 | 0.3 |
| ode_gen2 (sub-pasos) | 1 | 1 | 2 |
| comandante | 1 | 2 | 3 |
| femobook | 1 | 2 | 3 |
| kingrinder | 1 | 3 | 4 |
| timemore | 1 | 2 | 3 |
| baratza | 1 | 1 | 2 |

El texto de dial se re-escribe preservando el prefijo original (`J-Max:`, `Comandante C40:`, `Ajuste`, etc.); si cambias formatos en `formatDial` (`grinders.js`) revisa los regex del tuner.

## 5. Etapas del cronómetro (`brewStages.js`)

`parseStages(recipe)` (`:42`) usa `recipe.pours` si coinciden con el método (`hasValidMethodPours`, `:54-72`); si no, genera curva por método (`:173-485`):

| Método | Líneas | Fases |
|---|---|---|
| Espresso | 173 | Pre-infusión (2-3 bar) → Extracción (9 bar) |
| Pulsar Mini | 201 | Bloom/inmersión (válvula **CERRADA**, 45 s) → 1º vertido (válvula **MEDIA 50%**, 60 s) → 2º vertido y caída (válvula **ABIERTA**) |
| Hario Switch | 249 | Bloom abierto → 1º vertido abierto → Inmersión (cerrada) → Liberación/drenado (abierta) |
| Kalita Wave | 302 | Bloom plano → 3 pulsos/drenado |
| Origami | 316 | Bloom → 1º vertido central → 2º suave → drenado |
| AeroPress / Go | 330 | Vertido rápido (15 s) → agitación (15 s) → inmersión + sello de vacío → prensado (30 s) |
| Prensa francesa | 381 | Vertido total → inmersión (210 s) → romper costra (60 s) → prensado/servido |
| V60 / Chemex | 432 | Bloom → 1º vertido → 2º vertido → caída final/drenaje |

`parseTimeToSeconds` acepta `"0:45"`, `"45s"`, `"3:30 min"`, número crudo (`:5-27`). La válvula solo aplica a Pulsar/Switch/Clever (`hasValveMethod`, `:51`, `:136`).

## 6. Cascada de modelos y fallback offline

Código (`backend/aiEngine.js`, `backend/server.js`):
- Modelos Gemini válidos: `gemini-2.5-flash-lite`, `gemini-2.5-flash`, `gemini-3-flash-preview` (`aiEngine.js:7-10`); **default `gemini-2.5-flash`**, fallback `gemini-2.5-flash-lite` (`:13-14`). `sanitizeModel` mapea nombres inválidos (`:224-236`).
- `callGeminiWithRetry` (`:2394-2412`): cascada `[modelo pedido, 2.5-flash, 2.5-flash-lite]` sin duplicados. `3-flash-preview` **solo entra si se pide explícitamente** y va primero. Timeout 6.5 s texto / 15 s multimodal (`:2437-2438`, `GEMINI_TIMEOUT_MS`). Último modelo permite 2 intentos, los demás 1 (`:2469`).
- `callGroqWithRetry` (`:2579-2681`): modelo por defecto `llama-3.3-70b-versatile` (visión: `qwen/qwen3.8-27b`); cascada texto `[modelo, openai/gpt-oss-20b]` (`:2678-2680`). `gpt-oss` usa `reasoning_effort: low`.
- Orquestador `callAiWithCascade` (`server.js:2314-2360`): orden `gemini→groq` (o `groq→gemini` si `provider==='groq'`), presupuesto 11 s, hedge a 3.2 s, **circuit breaker** por proveedor (2 fallos → 45 s, `server.js:2146-2160`), caché LRU de recetas 30 min / 300 entradas (`:2140-2145`).
- **Fallback offline**: `computeOfflineRecipe(batch)` (`aiEngine.js:1198`) es determinista y marca `_source: 'barista_fallback'`. Anónimos sin API key, o sin claves, reciben receta offline sin gastar claves del servidor (`server.js:2638-2661`, nota "Modo Barista Offline"). Todo resultado de IA pasa por `normalizeRecipe` (clamps D50, cámara, bypass).
- Funciones offline exportadas (`aiEngine.js:2814-2848`): `computeOfflineRecipe`, `computeOfflineTuning`, `computeOfflineSommelier`, `computeWaterProfile`.

### Discrepancias código vs docs
| Tema | Docs dicen (`WORKFLOW_BRIEF` §2, `PRODUCT` §2.3, `MASTER_BRIEF` §4) | Código real |
|---|---|---|
| Cascada Gemini | `2.5-flash → 3-flash-preview → 2.5-flash-lite` | `2.5-flash → 2.5-flash-lite`; `3-flash-preview` solo si se selecciona a mano |
| Cascada Groq | `openai/gpt-oss-120b → 20b` | `llama-3.3-70b-versatile → openai/gpt-oss-20b` (no hay 120b en el código) |
| Pulsar rango D50 | — | 740-860 en `normalizeRecipe` vs 740-880 en `computeOfflineRecipe` |

## 7. Agua (`waterProfiles.js` frontend / `WATER_PROFILES` backend `aiEngine.js:~290`)
4 perfiles: `soft_purified` (<35 ppm), `sca_balanced` (60-90), `filtered_medium` (100-160), `hard_tap` (>180). Llave de storage `beantag-water-profile`. Cada perfil en backend aplica `tempDelta` y `micronDelta`.

## 8. Recetas famosas (`famousRecipes.js`)
12 recetas: `tetsu-4-6`, `turbo-shot`, `aeropress-champion`, `aeropress-go-travel`, `scott-rao-pulsar-mini` (18 g, bloom 60 g válvula closed), `hoffmann-v60-1cup`, `lance-hedrick-121-v60`, `tetsu-devil-switch`, `coffee-chronicler-switch`, `george-howell-kalita`, `origami-cone-clarity`, `hoffmann-french-press`. Métodos con nombre exacto: `V60 (Filtrado)`, `Espresso`, `AeroPress`, `AeroPress Go`, `NextLevel Pulsar Mini`, `Hario Switch`, `Kalita Wave`, `Origami`, `Prensa Francesa`.

## 9. Cómo verificar (qué script cubre qué)

| Script | Qué garantiza |
|---|---|
| `node scripts/verify_grinders.mjs` | Los 8 molinos son monótonos, finitos, sin NaN en 5 puntos de su rango (J-Max 6 muestras). **Puerta obligatoria** (WORKFLOW Fase 3 y `deploy.sh`) si tocas molinos, tuner o IA. No cubre bypass. |
| `node scripts/test_grinders_unification.mjs` | Exactamente 8 molinos con ids esperados, nombre/burrs, `getGrinderConfig`, `parseGrindToMicrons`, formatters. |
| `node scripts/test_sensory_tuner.mjs` | 5 tests: sub-extracción, sobre-extracción, perfecta, 8 molinos filtro vs espresso, límites de temp / bitter+fast=channeling / balanced+thin. |
| `node scripts/test_dose_grind_scaling.mjs` | Delta µm por dosis (Darcy) y `scaleGrinderSettingForDose` + `computeOfflineRecipe`. |
| `node scripts/test_pulsar_mini.mjs` | Receta Scott Rao (18 g, `valve:'closed'`, bloom 60 g) y propiedades de válvula vía `computeOfflineRecipe`. |
| `node scripts/test_pulsar_mini_recipes.mjs` | Existen recetas `NextLevel Pulsar Mini` en `FAMOUS_RECIPES`. |
| `node scripts/test_recipe_accuracy_v4.mjs` | Precisión de `micronsTo*` del backend y recetas famosas. |
| `node scripts/test_dialin_timeline.mjs` | Linaje/cronología de ajustes (dial-in). |

Para cambios de bypass/cámara no hay script dedicado: añade un caso a `test_pulsar_mini.mjs` o `test_dose_grind_scaling.mjs` (ambos llaman a `computeOfflineRecipe`) y comprueba `chamberWaterG ≤ chamberMax`.

## 10. Errores frecuentes
- Cambiar la curva de un molino en `grinders.js` sin actualizar su `micronsTo*` en `aiEngine.js` (pierden la alineación 1:1).
- Tocar molienda **y** temperatura a la vez en el tuner (viola la regla de 1 variable).
- Asumir que `3-flash-preview` está en la cascada por defecto (no lo está).
- Olvidar que AeroPress Go se detecta con regex `\baeropress\s*go\b`; "AeroPress" a secas es 250 ml.
- Usar `getGrinderConfig` con ids desconocidos esperando error (devuelve J-Max).
- Poner más de `chamberMax` ml en pasos de cámara en vez de pasar el exceso a `Bypass en taza`.
