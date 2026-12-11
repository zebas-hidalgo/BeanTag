---
name: beantag-webkit-ios
description: Conocimiento de BeanTag sobre reglas anti-bugs de iOS Safari/WebKit, checklist de verificación pre-push, smoke test en iPhone, flujo .ipa con Capacitor/Sideloadly, despliegue al VPS con deploy.sh y PM2 (proceso beantag) y BLE de la balanza Timemore vía Capacitor. Úsala cuando implementes o revises UI móvil (position fixed, modales, acordeones en formularios, steppers, hooks), toques frontend/ios, capacitor.config, deploy, CI de iOS o la integración Bluetooth.
---

# BeanTag · WebKit/iOS, verificación, `.ipa`, deploy y BLE

Fuentes: `docs/WORKFLOW_BRIEF.md` (§2 stack, §3 Fases 2-5), `docs/BEANTAG_MASTER_BRIEF.md` §4-5, `DESIGN.md` §5, `deploy.sh`, `.github/workflows/build-ios.yml`, `frontend/capacitor.config.json`, `frontend/ios/App/App/Info.plist`, `frontend/src/utils/timemoreScale.js`, `frontend/src/context/TimemoreScaleContext.jsx`.

Manifiesto (Silla 6): *"El código más pequeño que resuelve el problema real, verificado con scripts y libre de bugs en iOS WebKit."* Viewport de referencia: iPhone **390×844**, operación a una mano, manos mojadas.

## 1. Reglas de implementación (WORKFLOW Fase 2)

### R1 · `position: fixed` → `createPortal` a `document.body`
Cualquier ancestro con `transform` o animación (p. ej. `.animate-entrance`) crea un contexto de contención en WebKit y el `fixed` deja de anclar al viewport. Renderiza barras sticky/modales en el portal y **ocúltalas cuando haya otro modal abierto**.
```jsx
// ✗ incorrecto: el CTA queda dentro de un contenedor animado
<div className="animate-entrance"><div className="bt-sticky-cta">…</div></div>
// ✓ correcto (real: BatchDetail.jsx:2785)
{typeof document !== 'undefined' && !isBrewGuideOpen && !shareImage &&
  createPortal(<div className="bt-sticky-cta">…</div>, document.body)}
```
Clase `.bt-sticky-cta` en `barista-ui.css:971`; capas `--z-sticky-cta: 1100`, `--z-sheet: 10000`, `--z-modal: 11000` (`tokens.css`).

### R2 · Acordeones dentro de `<form>`: estado React, no `<details>`
`<details>` nativo provoca glitches de repaint y envíos accidentales en Safari iOS.
```jsx
// ✗ incorrecto
<form><details><summary>Registro manual</summary>…</details></form>
// ✓ correcto (real: BatchDetail.jsx:2579-2584, 2666)
const [open, setOpen] = useState(false);
<button type="button" aria-expanded={open} onClick={() => setOpen(v => !v)}>Registro manual</button>
{open && <div>…</div>}
```
`type="button"` es obligatorio: el default es `submit`. (Nota: `Settings.jsx:920` usa `<details>` pero no dentro de un `<form>`; la regla aplica a formularios.)

### R3 · Ergonomía de barra: controles críticos ≥ 44 px; steppers `[ − | + ]`
Controles del cronómetro con `min-height: 44px`; steppers numéricos como píldora compacta `.bt-stepper-pill` (`barista-ui.css:126-170`, variante `.is-inline` con `min-height: 44px`), sin aplastar las cifras.
```jsx
// ✗ incorrecto: botón de 28 px y dos botones sueltos que empujan el número
<button style={{height:28}}>−</button><span>{dose}</span><button style={{height:28}}>+</button>
// ✓ correcto
<div className="bt-stepper-pill"><button type="button" aria-label="Menos">−</button><button type="button" aria-label="Más">+</button></div>
```
Cifras en `JetBrains Mono` con `tabular-nums` (ver `beantag-brand`). Los botones de invitado/owner en `BatchDetail` usan `minHeight: '44px'` inline.

### R4 · Cálculo seguro antes de `.toFixed()` o dividir
```js
// ✗ incorrecto: NaN.toFixed explota o muestra "NaN"; dividir entre 0 da Infinity
const ratio = (water / dose).toFixed(1);
// ✓ correcto
const d = parseFloat(dose) || 1;
const ratio = ((parseFloat(water) || 0) / d).toFixed(1);
```
Patrón ya presente en `grinders.js` (`Number.isFinite(parseFloat(x)) ? … : default`).

### R5 · Hooks de React antes de cualquier `return null` temprano
```jsx
// ✗ incorrecto: cambia el número de hooks entre renders ("Rendered fewer hooks than expected")
if (!batch) return null;
const [open, setOpen] = useState(false);
// ✓ correcto
const [open, setOpen] = useState(false);
if (!batch) return null;
```

### Reglas adicionales útiles (del código/docs)
- Safari iOS: sin emojis en UI interactiva; solo tokens de color (`beantag-brand`).
- `capacitor.config.json` fija `overrideUserAgent` con un UA de Safari iOS 17.5 y `contentInset: "never"`; los flujos que detectan iOS usan `navigator.userAgent` **y** `window.Capacitor.isNativePlatform()` para distinguir Safari de la app (`BatchDetail.jsx:104-107`).
- Acciones de dueño vs invitado: ver `beantag-guest-nfc`.

## 2. Verificación obligatoria pre-push (WORKFLOW Fase 3)

| Si tocaste… | Comando | Qué valida |
|---|---|---|
| Siempre (frontend) | `npm run build-frontend` | `vite build` del frontend (salida a `backend/public`) |
| Molinos, `sensoryTuner`, motor IA | `node scripts/verify_grinders.mjs` | 8 molinos monótonos, finitos |
| Tarjetas, stickers, `cardGenerator` | `node scripts/verify_cards_render.mjs` (requiere build previo; `npm run test:cards` encadena ambos) | render de todas las variantes sobre el bundle de producción `backend/public/assets/index-*.js` |
| Configuración iOS | `plutil -lint frontend/ios/App/App/Info.plist` | plist válido (solo macOS) |
| UI general | `node scripts/ui_audit.mjs` (`npm run audit:ui`, app en marcha + Playwright) | contraste WCAG AA, controles sin nombre, touch targets, texto de stickers |

`deploy.sh` ejecuta como puertas locales: `npm run build-frontend`, `verify_grinders.mjs` y `verify_cards_render.mjs` **antes** de tocar el VPS (`deploy.sh:8-11`). Un fallo aborta (`set -euo pipefail`).

## 3. Smoke test en iPhone, 60 s (Fase 5)
- [ ] **Cava:** carga de lotes, cambio *Lotes / Portatubos*, toggle *Buscar y filtrar*, notas de cata y stock (MASTER_BRIEF: *Siguiente taza*, contraste y auras de tueste).
- [ ] **Ficha de Café:** stock + acciones en 1 fila, steppers `[ − | + ]`, *Empezar* sticky **sin tapar** *Registrar sin cronómetro* ni *Enlace NFC*.
- [ ] **Preparación Rápida:** foto/OCR, modo *Por tazas / Manual*, ajuste rápido post-taza, guardar en *Mis Cafés*.
- [ ] **Cronómetro:** inicio, toggle *Modo Barra OLED*, conexión/tara BLE (si aplica).
- [ ] **Temas:** ≥ 1 claro (`Crema`/`Matcha`) y ≥ 1 oscuro (`Espresso`/`Kissaten`); MASTER_BRIEF añade exportar una tarjeta *Kissa* o *Cerámica*.

## 4. Commit, push y despliegue (Fase 4)

1. Commit convencional: `feat(scope): …`, `fix(scope): …`, `refactor(scope): …`, `docs(…)`, `chore(ci): …`.
2. Producción web + API: `git push origin main && ./deploy.sh`. Confirmar en la salida que el build en VPS terminó sin errores y que `pm2` muestra `beantag` en estado **`online`**.
3. **Qué hace `deploy.sh`** (`deploy.sh:1-34`): variables `BEANTAG_VPS_IP`, `BEANTAG_VPS_USER`, `BEANTAG_VPS_PATH` (valores por defecto dentro del script: **ver `deploy.sh`, no se copian aquí**); puertas QA locales; por SSH: `git fetch origin main` → `git reset --hard origin/main` → `npm install` backend y frontend → `npm run build-frontend` → copia de seguridad de `backend/database.sqlite` en `backend/backups/beantag-<fecha>.sqlite` (usa `sqlite3 .backup` si existe, si no `cp`; conserva las 10 más recientes) → **`pm2 restart beantag`**.
4. Infra (WORKFLOW §2): app en `/var/www/beantag`, proceso PM2 **`beantag`**, puerto **5000**, `.env` en `backend/.env` del VPS. **Nunca** copies IPs, claves ni `.env` a docs/skills. El `reset --hard` descarta cualquier cambio local en el VPS; el deploy sale de `origin/main`, así que primero hay que hacer push.
5. Solo el agente `coordinator`/`ios-ops` ejecuta `./deploy.sh` (MASTER_BRIEF §4.1).

## 5. Flujo `.ipa` (Fase 4.3) — Capacitor + Sideloadly

**Idea clave:** la app iOS es un contenedor Capacitor que carga la web de producción en vivo (`capacitor.config.json` → `server.url` apunta al VPS bajo `/beantag/`, `cleartext: false`, `allowNavigation` incluye el host del VPS, `*.googleusercontent.com` y `accounts.google.com` para el login; `appId: app.beantag.barista`; `webDir: ../backend/public`).

| Cambio | ¿Reinstalar `.ipa`? |
|---|---|
| Solo web (`frontend/src`) o backend | **No.** Se ve al recargar tras `./deploy.sh` |
| `frontend/ios/**` (Info.plist, SceneDelegate, assets) | **Sí** |
| Plugins Capacitor / `frontend/package.json` / `capacitor.config.*` | **Sí** |

Cómo se genera (`.github/workflows/build-ios.yml`):
- Disparadores: `push` a `main` con cambios en `frontend/ios/**`, `frontend/capacitor.config.*`, `frontend/package.json`, `frontend/package-lock.json` o el propio workflow; también `workflow_dispatch`.
- Runner `macos-latest`, Node 22: `npm install --prefix frontend` → `npm run build-frontend` → `npx cap sync ios` → `xcodebuild … -configuration Release -sdk iphoneos CODE_SIGN_IDENTITY="" CODE_SIGNING_REQUIRED=NO CODE_SIGNING_ALLOWED=NO clean build` (**sin firma**) → empaqueta `Payload/App.app` en `BeanTag.ipa`.
- Publica artefacto `BeanTag-iOS-IPA` (30 días) y la **GitHub Release `ios-latest`** con `BeanTag.ipa`.
- Instalación: descargar `BeanTag.ipa` de `ios-latest` e instalar con **Sideloadly** (o AltStore). La firma la pone Sideloadly con el Apple ID del usuario (expira; reinstalar renueva).
- Local: `npm run ios:sync` y `npm run ios:open` en `frontend/`.

Requisitos nativos (`Info.plist`): `NSBluetoothAlwaysUsageDescription`, `NSBluetoothPeripheralUsageDescription`, `NSCameraUsageDescription`, `CFBundleURLTypes` (`beantag`). Icono `AppIcon-512@2x.png` 1024×1024 **RGB sin alfa**. Deep link: ver `beantag-guest-nfc`.

## 6. BLE Timemore vía Capacitor

Archivos: `frontend/src/utils/timemoreScale.js` (motor singleton), `frontend/src/context/TimemoreScaleContext.jsx` (instancia compartida), `main.jsx` monta `TimemoreScaleProvider`; `App.jsx` y `BatchDetail.jsx` consumen `useSharedTimemoreScale()`.

- **Instancia única global**: `useTimemoreScale()` (`timemoreScale.js:574`) se suscribe a un `scaleStore` a nivel de módulo; el contexto (`TimemoreScaleContext.jsx:6-20`) lo expone a toda la app para **no reconectar entre vistas**. `useSharedTimemoreScale()` lanza error si se usa fuera del `Provider`. Nunca llames `useTimemoreScale()` directamente en un componente nuevo; usa el hook compartido.
- **Dos transportes** (`timemoreScale.js:355-374`): (A) **Capacitor nativo** `@capacitor-community/bluetooth-le` (CoreBluetooth en iPhone; `^8.4.0` en `package.json`) si `isCapacitorNative()`; (B) **Web Bluetooth** (`navigator.bluetooth`; Chrome/Edge/Bluefy). En iPhone Safari **no hay Web Bluetooth**: el mensaje de error dirige a la app nativa (`:372-376`).
- **Dos protocolos**:

| Protocolo | Servicio | Notify | Escritura | Modelos |
|---|---|---|---|---|
| Dot / Basic 2 (`'dot'`) | `0xfff0` | `0xfff1` | `0xfff2` | Black Mirror Dot TES017, Basic 2 TES006 |
| Legacy (`'legacy'`) | `0x181d` | `0x2a9d` | `553f4e49-bf21-4468-9c6c-0e4fb5b17697` | Standard / Nano |

  Trama Dot: `[0xA5, 0x5A, opcode, cmdId, lenMsb, lenLsb, …data, crcMsb, crcLsb]`, CRC-16/IBM (init `0xFFFF`, poly `0xA001`) (`crc16Ibm`, `buildTimemoreDotCommand`). Comandos (opcode `0x03`): `0x0d` tara, `0x02` temporizador (1 start / 2 stop / 3 reset), `0x06` unidad, `0x08` modo.
- **Conexión nativa** (`connectViaCapacitorNative`, `:295-352`): `BleClient.initialize` → `requestDevice` (servicios Dot y Legacy) → `connect` → intenta notificaciones Dot y, si falla, Legacy → si es Dot espera 350 ms y envía unidad (`0x06`) y modo (`0x08`) con pausa de 150 ms.
- **Flujo de peso**: `updateWeightSample` redondea a 0.1 g y calcula caudal (g/s) sobre ventana móvil de 900 ms (flujo ≥ 0.15 g/s, tope 40 g/s) (`:154-176`). `tareTimemoreScale()` pone peso/caudal a 0 y envía tara (Dot `0x0d`; Legacy byte `0x00`). `sendTimemoreTimerCommand('start'|'stop'|'reset')` (Legacy bytes `0x08/0x09/0x0a`).
- Producto (PRODUCT §2.4): pill en vivo en el header con tara en 1 toque, auto-start al verter y sincronización por peso, sin reconexiones entre vistas; smoke test: "conexión/tara persistente desde el header".
- **No hay test automatizado de BLE** en `scripts/`: la verificación es manual en iPhone con la `.ipa` y una balanza real. Las funciones puras (`crc16Ibm`, `buildTimemoreDotCommand`, `parseTimemoreDotPacket`) sí se pueden probar con un script Node.

## 7. Errores frecuentes
- Poner un `fixed` dentro de un contenedor animado (se descoloca en Safari) o no ocultarlo cuando abre un modal.
- `<details>` o botones sin `type="button"` dentro de `<form>`.
- Hooks después de un `return null`.
- Tocar `frontend/ios/` y olvidar que hace falta nueva `.ipa` (el cambio no aparece hasta reinstalar).
- Esperar BLE en Safari iOS: solo funciona en la app Capacitor.
- Ejecutar `./deploy.sh` sin haber hecho `git push origin main` (el VPS hace `reset --hard origin/main` y perdería tus cambios).
- Olvidar `plutil -lint` tras editar `Info.plist`; olvidar `npm run build-frontend` antes de `verify_cards_render.mjs`.
- Subir secretos, IPs o `.env` a skills, docs o commits.
