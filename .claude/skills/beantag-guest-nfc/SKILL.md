---
name: beantag-guest-nfc
description: Conocimiento de BeanTag sobre el flujo de invitado NFC (ruta pública /batch/:id, qué datos recibe un no-dueño, banner Carta de Barra, esquema beantag://batch/<id> en Info.plist, SceneDelegate.swift y App.jsx, reglas de cero acciones destructivas y nunca muro de login). Úsala cuando toques rutas /batch/:id, modo invitado, etiquetas NFC, QR, enlaces de compartir, NfcToolsModal, o el puente beantag:// en iOS.
---

# BeanTag · Invitado NFC y deep link `beantag://`

Fuentes: `backend/server.js:561-593` (GET `/api/batches/:id`), `frontend/src/App.jsx:19-48,578-607`, `frontend/src/components/BatchDetail.jsx`, `frontend/src/components/NfcToolsModal.jsx`, `frontend/ios/App/App/Info.plist:75-87`, `frontend/ios/App/App/SceneDelegate.swift`, `frontend/capacitor.config.*`, `docs/BEANTAG_MASTER_BRIEF.md` §4 (Silla 5), `PRODUCT.md` §2.6.

## 1. Principio (Silla 5, MASTER_BRIEF §4)

> "Escanear un frasco ajeno debe sentirse como leer una carta de especialidad impecable, nunca un muro de login."

Reglas inviolables:
1. **Nunca muro de login** en `/batch/:id`. El invitado entra directo (PRODUCT §2.6: "Acceso público sin muro de login").
2. **Cero acciones destructivas visibles** para invitados (borrar, editar, descontar dosis, reasignar rack, cambiar receta oficial, etc.).
3. **Banner claro** de que es una vista de invitado (hoy: *Carta de Barra · NFC*).
4. El puente `beantag://` **no debe afectar** a invitados sin la app ni a otros tags NFC.
5. No exponer datos privados del dueño al invitado (ver §2).

Propietario: agente `brand-cards` (`NfcToolsModal.jsx`, `StickerShareModal.jsx`) para UI de NFC; `ios-ops` para `frontend/ios/**`; `barista-ai` para `server.js` (MASTER_BRIEF §4.1).

## 2. Endpoint público: `GET /api/batches/:id` (`server.js:561-593`)

- **Sin `requireAuth`**: lo monta `authenticateToken` global (`server.js:130-146`) que solo pone `req.user = null` si no hay token/es inválido. El comentario del código lo declara: "Public NFC guest view strips private user_id, rack_slots, and recipe notes".
- `isOwner = await canAccessResource(db, req.user, batch.user_id)` (`:576`; `canAccessResource` en `:194-203`: mismo `user.id`, o cuenta admin/propietaria de la cava).

| Campo | Dueño | Invitado (`!isOwner`) |
|---|---|---|
| Columnas de `batches` (`SELECT *`: `id, name, producer, origin, altitude, variety, process, roaster, roaster_notes, roast_level, roast_date, freeze_date, dose/total/remaining, sca_score, storage_type…`) | todas | todas **excepto `user_id`** (`:578-579`) |
| `host_name` | sí | sí (nombre del dueño o, si no tiene nombre, la parte local del email: `:568-573`) |
| `recipes` | `SELECT *` (incluye `notes`) | solo `id, batch_id, method, ratio, grind, temperature, brew_time, rating, dose_in_g, dose_out_g, sensory_balance, sensory_body, is_favorite, created_at` (**sin `notes`**) (`:580-587`) |
| `rack_slots` | `getRackSlotsForBatch` | **`[]`** (`:588`) |

Orden de recetas: `is_favorite DESC, created_at DESC` (la favorita = "receta oficial").

Escritura: `POST/PUT/PATCH/DELETE /api/batches*` verifican propiedad en servidor (p. ej. DELETE → 403 "Solo el propietario puede eliminar este lote.", `server.js:1303-1316`). **La ocultación en UI es cortesía; la seguridad real vive en el backend.** Al añadir una ruta de escritura nueva, comprueba `canAccessResource`.

Puntos de atención (para quien edite este endpoint):
- Si añades columnas sensibles a `batches`, el `SELECT *` las filtrará a invitados: agrégalas al desestructurado de `:578`.
- `host_name` cae a la parte local del email cuando no hay `name` (`:572`): es dato personal visible para invitados; valóralo si cambia la política.
- `isAdminOwner` en `BatchDetail.jsx:75-79` replica en cliente la lista de emails de `server.js:158-163`. No copies ni amplíes esas listas en skills ni docs.

## 3. Frontend: detección de ruta y vista de invitado

### Entrada por URL (`App.jsx:19-48`, `getInitialRoute`)
Prioridad para obtener el id del lote: `pathname` con `/batch/<id>` → query `?batch=` o `?b=` → hash `#/batch/<id>` → hash `batch=`. Opcional `?recipe=` / `?r=` (id de receta). Si hay id → `{ view: 'detail', batchId, recipeId }`; si no → `inventory`. El detalle se renderiza sin exigir sesión. El id se decodifica con `decodeURIComponent`, se recorta tras `?` y se quita `/` final.

URL web universal que escribe el dueño en el tag: `${origin}/beantag/?batch=<id>&action=new_brew` (`NfcToolsModal.jsx:48`); `action=new_brew` hace scroll al formulario de preparación **solo si `isOwner`** (`BatchDetail.jsx:88-102`) y luego limpia la URL.

### Lectura NFC web (`App.jsx:578-607`, `handleNfcScan`)
Usa `NDEFReader` (Chrome Android). Para registros `url` extrae `?batch=`/`?b=` o `/batch/<id>`; con fallback por `split('/batch/')`. En iPhone no hay `NDEFReader`: el toast guía a "acerca el tag desde la pantalla de inicio" (el sistema abre la URL).

### Banner de invitado (`BatchDetail.jsx:1664-1699`)
Si `!isOwner` se muestra la tarjeta **"Carta de Barra · NFC — Estás probando un café de {host_name || 'la barra'}"** (`background: var(--accent-bg)`, borde `--accent-line`, solo tokens). Si además `!currentUser && onRequireAuth` aparece un botón secundario **"Acceder"** (`minHeight:44px`) — es opcional, jamás bloqueante.

### Qué se oculta a invitados (todo con `isOwner &&` en `BatchDetail.jsx`)
| Línea | Control oculto |
|---|---|
| ~1746 | Fijar/quitar receta oficial (favorita) |
| ~1796 | "Cargar en editor", "Enlace" a receta; el invitado ve en su lugar **"Adaptar a mi molino"** |
| ~1855 | Selector de múltiples recetas |
| ~1982-2043 | Tirar de rack / asignar dosis (invitados solo ven slots si `rack_slots` no vacío, y sin acciones) |
| ~2580 | Registro manual sin cronómetro |
| ~2662, 2726, 2753 | Panel de enlace/NFC y URL web universal (el invitado en iOS Safari con sesión solo ve "Abrir en App BeanTag (iOS)") |
| ~2843 | `onSaveTunedRecipe` (guardar receta ajustada) → `null` |

`onDeleteBatch`, `onEditBatch`, `onSubtractDose` los provee `App.jsx` y están protegidos también en servidor. **Regla de revisión:** todo botón nuevo en `BatchDetail`/`BatchHeaderCard` que mute datos debe ir detrás de `isOwner` Y tener check de servidor.

## 4. Puente `beantag://batch/<id>` (iOS / Sideloadly)

### Registro del esquema — `Info.plist:75-87`
`CFBundleURLTypes` → `CFBundleURLName = app.beantag.barista`, `CFBundleURLSchemes = [beantag]`. Bluetooth (`NSBluetoothAlwaysUsageDescription`, `NSBluetoothPeripheralUsageDescription`) y cámara (`NSCameraUsageDescription`) también viven aquí. Validar tras tocarlo: `plutil -lint frontend/ios/App/App/Info.plist`.

### Resolución nativa — `SceneDelegate.swift`
- `scene(_:willConnectTo:options:)` (`:7-19`) crea `UIWindow` + `CAPBridgeViewController`; si la app arranca por URL (`connectionOptions.urlContexts`) llama `openDeepLink`.
- `scene(_:openURLContexts:)` (`:21-27`) maneja el caso con la app ya abierta.
- `resolveWebURL` (`:33-49`) solo acepta `scheme == "beantag"` (otros esquemas → `nil`, no se toca nada) y convierte a la URL web de producción (`https://<host de producción>/beantag/…`; el host está también en `capacitor.config` y `server.url`; no lo copies a docs):
  - `beantag://batch/<id>` (host `batch`) → `<base>/batch/<id>`
  - `beantag://x/batch/<id>` (path con `/batch/`) → `<base>/batch/<id>`
  - cualquier otro `beantag://…` → raíz `<base>/` (+ query)
- `openDeepLink` (`:51-67`) reintenta cada 0.15 s hasta 40 veces (~6 s) a que el `webView` tenga URL y entonces hace `webView.load(...)`. Después, `App.jsx` (`getInitialRoute`) parsea `/batch/<id>` igual que cualquier visita web: **el parsing de `beantag://` es nativo; en `App.jsx` solo se interpreta la URL https resultante** (no hay `beantag://` en `frontend/src` fuera de generación de enlaces).
- `scene(_:continue:)` (`:29-31`) delega en Capacitor (universal links/actividades).

### Generación del enlace (lado web)
- `BatchDetail.jsx:177-180`: `appDeepLinkUrl = beantag://batch/${encodeURIComponent(id)}`.
- `NfcToolsModal.jsx:53`: `beantag://batch/<id>` (o `beantag://` sin id); instrucciones para Apple Atajos → Automatización → NFC → "Abrir URL" (`:292-297`).
- **Abrir siempre automáticamente** (`BatchDetail.jsx:104-211`): preferencia `localStorage['beantag-auto-open-app']='1'`. El `useEffect` (`:203-211`) solo salta a la app si **`currentUser` && `isIosBrowser` && `autoOpenApp`** y una vez por lote y sesión (`sessionStorage['beantag-auto-opened-<id>']`). `isIosBrowser` = iPhone/iPad/iPod **y no** `Capacitor.isNativePlatform()`. Resultado: invitados (sin sesión) y navegadores no iOS **nunca** son redirigidos.
- Panel visible: dueño en iOS Safari → "Enlace, etiqueta NFC y App iOS"; dueño en otro navegador → "Enlace y etiqueta NFC"; usuario logueado no dueño en iOS Safari → "Abrir en App BeanTag (iOS)" (`BatchDetail.jsx:2662-2689`).

### Cuándo hay que reinstalar la `.ipa`
Cambios en `Info.plist`, `SceneDelegate.swift` o plugins Capacitor requieren nueva `BeanTag.ipa` (Release `ios-latest`). Cambios solo web/backend no (la app carga la URL del VPS en vivo: `capacitor.config` → `server.url`). Detalle en la skill `beantag-webkit-ios`.

## 5. Checklist de revisión (cualquier cambio en estos flujos)
1. Abrir `/batch/<id>` **sin sesión** (ventana privada): se ve la ficha, el banner *Carta de Barra · NFC*, sin errores y sin botones destructivos.
2. `curl -s <host>/api/batches/<id>` sin Authorization: respuesta **sin** `user_id`, `rack_slots: []`, recetas sin `notes`.
3. Con sesión de otra cuenta: igual que invitado (no es dueño).
4. Con sesión del dueño: sí aparecen acciones y `action=new_brew` hace scroll al formulario.
5. `beantag://batch/<id>` desde Safari con la app instalada abre el lote; sin la app, Safari no rompe el flujo web.
6. Si tocaste `Info.plist`: `plutil -lint frontend/ios/App/App/Info.plist`.
7. Smoke test 60 s (WORKFLOW Fase 5): "*Empezar* sticky sin tapar *Registrar sin cronómetro* ni *Enlace NFC*".

## 6. Errores frecuentes
- Poner el control en la UI detrás de `isOwner` pero olvidar el check de propiedad en la ruta del servidor.
- Redirigir a `beantag://` sin comprobar `isIosBrowser` y sesión (rompe a invitados y a navegadores de escritorio).
- Añadir un modal de login al abrir `/batch/:id` (viola la regla de oro; el acceso es opcional vía botón "Acceder").
- Construir enlaces NFC sin `encodeURIComponent(id)` o sin barra final tolerante (el parser quita `/` final y todo tras `?`).
- Cambiar `CFBundleURLSchemes` o el nombre `beantag` sin actualizar `SceneDelegate.resolveWebURL`, `BatchDetail.jsx` y `NfcToolsModal.jsx`.
- Copiar emails de administradores o la IP del VPS a documentación o skills.
