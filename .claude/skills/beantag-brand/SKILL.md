---
name: beantag-brand
description: Conocimiento de BeanTag sobre marca y dirección artística (isotipo -28° #C23B22 sobre #FBFAF8, tipografías y opsz, temas, tarjetas exportables, tokens CSS, iconos, voz editorial y qué NO es BeanTag). Úsala cuando crees o cambies temas, tarjetas/stickers, iconos, colores, tipografía, copy de interfaz o assets de marca/App Store.
---

# BeanTag · Marca y dirección artística

Fuentes: `docs/BEANTAG_MASTER_BRIEF.md` (§1-3), `DESIGN.md`, `PRODUCT.md`, `frontend/src/styles/tokens.css`, `frontend/src/utils/{theme,stickerCards,storyCards,cardGenerator}.js`, `frontend/public/logo.svg`, `frontend/src/components/icons/CoffeeIcons.jsx`. Propietario: Silla 2 / agente `brand-cards` (MASTER_BRIEF §4.1: `stickerCards.js`, `storyCards.js`, `theme.js`, `icons/**`, `Wrapped2026Modal.jsx`, `NfcToolsModal.jsx`, `StickerShareModal.jsx`).

Manifiesto: *"Cada píxel debe oler a bolsa de especialidad de Tokio o Copenhague, nunca a software corporativo genérico."* (MASTER_BRIEF §4, Silla 2). Dirección: ***Warm Neo-Tactile Editorial*** (DESIGN §1).

## 1. Qué NO es BeanTag (MASTER_BRIEF §1; PRODUCT §3)
- No es red social con feeds infinitos ni métricas adictivas.
- No es un formulario pesado de inventario CRUD.
- No depende de suscripciones cerradas ni se bloquea sin internet (el motor barista opera offline).
- No es un POS de facturación masiva (PRODUCT §3).
- Visualmente: nunca "software corporativo genérico", sin sombras duras neo-brutalistas (MASTER_BRIEF §2.3), sin emojis en UI interactiva (DESIGN §2).

Pilares: rigor físico barista, artesanía editorial, operación offline garantizada, código mínimo (PRODUCT §3).

## 2. Isotipo `BeanTag 2028`

Archivo canónico: `frontend/public/logo.svg` (idéntico al SVG de MASTER_BRIEF §2.2). Otros: `frontend/public/logo-512.png`, `logo-192.png`, `frontend/ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png`.

```xml
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" role="img" aria-label="BeanTag">
  <g transform="rotate(-28 50 50)">
    <ellipse cx="50" cy="52" rx="29" ry="40" fill="#C23B22"/>
    <path d="M50 31 C 40 45, 60 58, 50 72 C 46 78, 47 84, 50 88"
          fill="none" stroke="#FBFAF8" stroke-width="5.5" stroke-linecap="round"/>
    <circle cx="50" cy="21" r="4.6" fill="#FBFAF8"/>
  </g>
</svg>
```

| Elemento | Valor | Significado |
|---|---|---|
| Rotación | **`-28°`** sobre `(50,50)` — inamovible | grano inclinado |
| Grano | elipse `rx=29 ry=40`, `#C23B22` (Cereza Cafeto) | grano de especialidad |
| Surco | trazo S `stroke-width=5.5`, cap redondo, `#FBFAF8` | fisura del grano |
| Punto | `r=4.6` en `y=21`, `#FBFAF8` | ojal de hang-tag / núcleo NFC |
| Lienzo | `#FBFAF8` (Crema) | |

Variantes (MASTER_BRIEF §2.3):
| Variante | Grano | Trazo y punto | Uso |
|---|---|---|---|
| Principal | `#C23B22` | `#FBFAF8` | AppBar, PWA, tarjetas claras |
| Icono iOS | `#C23B22` sobre `#FBFAF8` plano | `#FBFAF8` | `AppIcon-512@2x.png` 1024×1024 **RGB sin alfa** (obligatorio Xcode/Sideloadly) |
| Adaptativa | `var(--brand)` o `var(--accent)` | `var(--surface)` | header dentro de la app (`App.jsx`) |
| Oscuro / Kissa | `#E2A96F` | `#151210` | tarjetas nocturnas |
| Monocromo / Sello | `#1A1714` o `#FFF6E6` | transparente | stickers, tickets |

Reglas: zona de respeto `15%` del ancho por lado; **no** rotar a otro ángulo; **no** sombras duras; **no** exportar el icono iOS con transparencia. `--brand` (`tokens.css:40`) es "logo & brand marks only": no lo uses como color de acento de UI (para eso `--accent`).

Nota: la versión canvas de las tarjetas (`stickerCards.js:237-261`, `storyCards.js:238`) dibuja el mismo isotipo con surco `lineWidth 8` y punto `r=5` (más grueso, a propósito para legibilidad a escala story); no "corrijas" a 5.5/4.6 sin comparar visualmente.

## 3. Tipografía (MASTER_BRIEF §3.2; DESIGN §3; `tokens.css:61-64`)

| Rol | Familia | Reglas |
|---|---|---|
| Display editorial (`--font-display`) | **Bricolage Grotesque** | nombres de cafés y encabezados; eje óptico variable **`font-variation-settings: "opsz" 72`**, tracking `-0.03em` (usado en `barista-ui.css:441,760` y `QuickBrewView.jsx:718`; `"opsz" 48` en `barista-ui.css:940`). Google Fonts carga `opsz,wght@12..96` (`frontend/index.html:17`) |
| Serif en tarjetas | **Playfair Display** (700) | títulos de *Kissa*, *Cerámica*, *Collage* (`SERIF` en `stickerCards.js:39`, `storyCards.js:31`) |
| Lectura / UI (`--font-body`) | **Inter** | pasos, etiquetas, formularios |
| Datos (`--font-data`) | **JetBrains Mono** | **toda cifra** (dosis, agua, tiempo, clics, micras, SCA, peso BLE) con `font-variant-numeric: tabular-nums` |
| Manuscrita (solo tarjeta Collage) | Caveat 600 | `HAND` en `stickerCards.js:40` |
| Extra en tokens | Instrument Serif (`--font-editorial`, `tokens.css:62`) | no aparece en los docs; verifica antes de usarla |

Las tarjetas cargan sus fuentes bajo demanda (`cardGenerator.js:~90-98`: Inter, JetBrains Mono, Bricolage `opsz,wght@12..96`, Playfair 700, Caveat 600).

## 4. Tokens: la única fuente de color

Regla (DESIGN §4, WORKFLOW §1, MASTER_BRIEF §3.1.5): **prohibido hardcodear colores/glows `rgba(...)`/hex de acento fuera de variables CSS**. Todo componente debe verse bien en todos los temas.

Tokens principales (`tokens.css:8-60`): superficies `--bg → --surface → --raised`, `--fill`, `--fill-strong`, `--glass*`; tinta `--ink`, `--ink-2`, `--ink-muted`, `--line`; acento `--accent`, `--accent-strong`, `--accent-bg`, `--accent-text`, `--accent-line`, `--accent-glow`, `--on-accent`; marca `--brand`; tueste `--roast-light #C98A3E`, `--roast-medium #8E5226`, `--roast-dark #4B2A1A`; estados `--ok/--warn/--bad/--cryo` (+`-bg`, `-text`); válvula Pulsar `--valve-closed/half/open` (siempre acompañados de texto); radios `--r-xs 4`, `--r-control 10`, `--r-tile 16`, `--r-card 24`, **`--r-pill 9999px`**; sombras `--shadow-1/2/float`; capas `--z-*`.

Forma y profundidad: **Full-Pill** (`--r-pill`) en botones, chips, FAB, nav; elevación tonal `--bg → --surface → --fill` sin doble borde; *Liquid Glass* quirúrgico (`inset 0 1px 0 var(--glass-edge)`) solo en `.bt-nav`, `.bt-sticky-cta`, `.app-header`. Auras de tueste 8-10% según `--roast-*`; notas SCA con `getScaColorForNote`.

`.mode-barra` (`tokens.css:434`) = **Modo Barra OLED**: toggle en `BrewGuideModal`, independiente del tema (acento `#FBBF24`).

Cómo detectar violaciones: `grep -rn "rgba(" frontend/src/components --include='*.jsx'` (estado actual: `BrewGuideModal.jsx` tiene 1 coincidencia; revisa si es legítima antes de añadir más) y `npx impeccable detect` (anti-slop, WORKFLOW §1).

## 5. Temas

Registro: `frontend/src/utils/theme.js` (`THEME_OPTIONS`); paletas: `frontend/src/styles/tokens.css` bloques `:root[data-theme="…"]`. Valor guardado en `localStorage['beantag-theme']`, aplicado como `data-theme` en `<html>` (`App.jsx:75-88`); `normalizeTheme` cae a `auto` si el id no existe (`theme.js:25-27`).

### Los 17 temas de los docs (WORKFLOW §1 / DESIGN §4 / MASTER_BRIEF §3.4)
| Familia | id → label (acento en código) |
|---|---|
| Sistema | `auto` → Automático (`#8E5226`) |
| Claros | `light` Crema `#8E5226`; `terracotta` Terracota `#B84A2E`; `matcha` Matcha Uji `#2D6A4F`; `sakura` Sakura `#B33D60`; `yuzu` Yuzu Crema `#8A5F06`; `lavanda` Lavanda `#6D4C9E`; `porcelana` Porcelana `#285C84`; `gesha` Gesha Floral `#B23A58`; `nordic` Nórdico `#1D5B8C` |
| Oscuros | `dark` Tueste `#E0A46A`; `bosque` Bosque `#62BA90`; `cobre` Cobre `#D88557`; `borgona` Borgoña `#DE6D88`; `indigo` Medianoche `#7E9CF8`; `kissaten` Kissaten `#F2A65A`; `espresso` Espresso OLED `#E68A45` |

### Discrepancias código vs docs (trust the code)
- **El código tiene 19 temas, no 17**: además existen `aqua` → **Aqua 27** (claro, Pantone 2027, acento `#0F6B70`, `theme.js:3`) y `aqua-dark` → **Kissa Aqua** (oscuro, `#85CED1`, `theme.js:13`), ambos con `badge: '2027'`. Los docs aún dicen 17 (9 claros + 7 oscuros). Si añades un tema, actualiza `theme.js` **y** `tokens.css` **y** la excepción `:not([data-theme=…])` del bloque `prefers-color-scheme` (`tokens.css:108`) para los claros.
- Acentos de `sakura` (`#B33D60` vs doc `#C95476`) y `yuzu` (`#8A5F06` vs doc `#A97810`) difieren de la tabla de MASTER_BRIEF §3.4; el acento del código está ajustado a contraste (WCAG AA).
- Para contraste: `node scripts/ui_audit.mjs` (necesita la app corriendo y Playwright).

## 6. Tarjetas exportables

Formatos: story vertical `960×1280` y horizontal `1280×720` (`STICKER_SIZES`, `stickerCards.js:21`); story 1080×1920 (`cardGenerator`: un solo formato 9:16, `getPreferredCardFormat` → `'story'`). Transparentes u opacas, con/sin receta. **Nunca puntos suspensivos**: las palabras se parten y luego bajan de tamaño; cada tarjeta se mide primero a densidades decrecientes (`stickerCards.js:1-15`).

| Estilo (label) | id en código | Dibujo en `storyCards.js` | Tema (`THEMES` en `stickerCards.js`) |
|---|---|---|---|
| Tipográfica | `stretch` | `drawStretch` (:311) | papel `#F0EEE9`, acento azul `#2440E6`, Inter 900 |
| Collage | `zine` | `drawZine` (:418) | papel `#FBF8F1`, Playfair 700 + mono + Caveat, sello SCA |
| Lata | `lata` | `drawLata` (:495) | verde `#2F6B3F` + naranja `#FF6A1A`, crema `#FFF6E6` |
| Etiqueta | `etiqueta` | `drawEtiqueta` (:595) | hang-tag con franja del color de tueste |
| Origen | `origen` | `drawOrigen` (:685) | curvas de nivel por altitud |
| Kissa | `kissa` | `drawKissa` (:755) | noche japonesa, filete dorado, Playfair + Mono |
| Cerámica | `ceramica` | `drawCeramica` (:826) | lino `#F7F0E6`, terracota, doble marco |
| Botánico | `botanico` | `drawBotanico` (:896) | salvia `#EEF4EE`, verde matcha |
| **Aqua 27** (extra) | `aqua27` | `drawAqua27` (:963) | Aqua Splash `#85CED1` sobre porcelana |

- Listas: `STICKER_STYLES` (`stickerCards.js:20`), `STORY_STYLES` (`storyCards.js:17`), selector con labels en `cardGenerator.js:37-45`. Despacho: `drawSticker` (`stickerCards.js:786`) y `drawStoryCard` (`storyCards.js:1047`); un id desconocido cae a `stretch`.
- **Discrepancia**: los docs dicen 8 estilos y 72 configuraciones en `verify_cards_render.mjs`; el código tiene **9** (`aqua27`). El script de verificación comenta "8 styles"; si cambias estilos, revisa que siga pasando.
- Cambiar un estilo exige: dibujar en `storyCards.js` **y** `stickerCards.js`, registrar el id en ambas listas y en `cardGenerator.js`, y correr `node scripts/verify_cards_render.mjs`.

## 7. Iconografía
`lucide-react` + SVG propios en `frontend/src/components/icons/CoffeeIcons.jsx`. **Sin emojis en UI interactiva** (DESIGN §2). Discrepancia: los docs dicen 13 iconos; el archivo exporta 15 iconos más el resolutor `MethodIcon` (`V60, Pulsar, AeroPress, Chemex, Espresso, FrenchPress, Origami, Kalita, Switch, HandGrinder, ElectricGrinder, CoffeeScale, CoffeeBean, QuickAi, Moka`). Para un método nuevo: añade icono y su rama en `MethodIcon` (`CoffeeIcons.jsx:202`).

## 8. Voz editorial
Deducida de los textos del producto (no hay guía de voz formal en el repo):
- **Español**, cálido y técnico, tuteo ("Acerca el tag", "Mantén molienda y temperatura"). Frases cortas; verbo en imperativo para acciones.
- Nombres de la carta de especialidad, no jerga de software: *Carta de Barra · NFC*, *Siguiente taza*, *Retomar*, *Mis Cafés*, *Bitácora*, *Cava*, *Portatubos*.
- Cifras siempre en `JetBrains Mono` tabular; unidades pegadas a la cifra (`93°C`, `18 g`, `720 µm`).
- Los errores y toasts explican el siguiente paso (ej. `NfcToolsModal`/`App.jsx`: "NFC no disponible. En iPhone, acerca el tag desde la pantalla de inicio.").
- Ritual: `Abrir → Elegir → Preparar → Ajustar`; "menos toques, una sola mano, sin muros innecesarios".
- Evita tono corporativo, gamificación adictiva y mayúsculas gritonas fuera de los estilos de tarjeta que las definen (Tipográfica/Lata usan `upper`).

## 9. Checklist antes de dar por buena una pieza de marca
1. Isotipo a `-28°`, colores exactos, sin alfa en icono iOS.
2. Color solo vía tokens; probado en 1 tema claro + 1 oscuro (`Crema`/`Matcha` y `Espresso`/`Kissaten`) y en `.mode-barra`.
3. Cifras en `JetBrains Mono` tabular; títulos con `opsz 72`.
4. Tarjetas: `node scripts/verify_cards_render.mjs` (requiere `npm run build-frontend` previo; `npm run test:cards` hace ambos).
5. Docs actualizados si cambió el número de temas/estilos/iconos (los tres documentos están desactualizados respecto al código).
