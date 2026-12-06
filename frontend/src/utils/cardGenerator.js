// --- BEANTAG SHARE CARDS ENGINE (2028 collection) ---
// Every image the app shares is drawn here with one of 8 official styles:
//   kissa    – Japanese night salon (#151210, gold #E2A96F, serif + mono)
//   ceramica – artisan linen paper (#F7F0E6, terracotta #B84A2E, double frame)
//   botanico – ceremonial sage (#EEF4EE, matcha #2D6A4F, clean top bar)
//   etiqueta – BeanTag hang-tag on roast-colored ground
//   origen   – topographic contour lines from farm altitude
//   stretch  – expressive stretched type on Cloud Dancer
//   zine     – lo-fi collage: torn paper, tape, stamp, handwriting
//   lata     – unrolled craft-can label
// Story 9:16 layouts live in storyCards.js, menus in trendCards.js,
// stickers in stickerCards.js; this module extracts truthful data and coordinates exports.

import { cleanNotesString } from './scaIcons';
import { GRINDERS } from './grinders';
import { TREND_STYLES, TREND_THEMES, drawTrendMenu, trendMenuSize } from './trendCards';
import { STORY_STYLES, drawStoryCard } from './storyCards';
import { STICKER_SIZES, drawSticker } from './stickerCards';

export { cleanNotesString } from './scaIcons';
export { parseGrindToMicrons } from './grinders';

// ---------------------------------------------------------------------------
// Styles
// ---------------------------------------------------------------------------
export const CARD_STYLES = TREND_STYLES;
export const TREND_CARD_STYLES = TREND_STYLES;
export const DEFAULT_CARD_STYLE = 'etiqueta';

// Card styles, in picker order (one tap, no other options)
export const CARD_STYLE_OPTIONS = [
  { id: 'aqua27', label: 'Aqua 27' },
  { id: 'kissa', label: 'Kissa' },
  { id: 'ceramica', label: 'Cerámica' },
  { id: 'botanico', label: 'Botánico' },
  { id: 'etiqueta', label: 'Etiqueta' },
  { id: 'origen', label: 'Origen' },
  { id: 'stretch', label: 'Tipográfica' },
  { id: 'zine', label: 'Collage' },
  { id: 'lata', label: 'Lata' }
];

// Old style ids (saved preferences, old links) map to their closest current style
const LEGACY_STYLE_MAP = {
  squishy: 'etiqueta',
  vhs: 'origen',
  studio: 'stretch',
  blueprint: 'origen',
  neobrutalist: 'etiqueta',
  kissaten: 'kissa',
  diner: 'lata',
  aurora: 'etiqueta',
  hangtag: 'etiqueta'
};

export function normalizeCardStyle(tpl) {
  if (!tpl) return DEFAULT_CARD_STYLE;
  const lower = String(tpl).toLowerCase().trim();
  if (STORY_STYLES.includes(lower)) return lower;
  if (LEGACY_STYLE_MAP[lower]) return LEGACY_STYLE_MAP[lower];
  if (/swiss|mono|grid|minimal/.test(lower)) return 'stretch';
  if (/lab|tech|map|topo|terroir|altitud/.test(lower)) return 'origen';
  if (/tag|label|brutal|pop|sticker/.test(lower)) return 'etiqueta';
  if (/kissa|tokyo/.test(lower)) return 'kissa';
  if (/washi|paper|vintage|collage/.test(lower)) return 'zine';
  if (/botanic|matcha/.test(lower)) return 'botanico';
  if (/can|craft/.test(lower)) return 'lata';
  if (/aqua|2027|pantone/.test(lower)) return 'aqua27';
  return DEFAULT_CARD_STYLE;
}

// ---------------------------------------------------------------------------
// Export formats (Instagram): feed 4:5 = 1080x1350, story 9:16 = 1080x1920
// ---------------------------------------------------------------------------
export const CARD_FORMATS = ['feed', 'story'];
export function getPreferredCardFormat() {
  return 'story'; // KISS: one size (Instagram story 9:16)
}
export function setPreferredCardFormat(format) {
  try { localStorage.setItem('beantag-card-format', format === 'story' ? 'story' : 'feed'); } catch (e) {}
}

// ---------------------------------------------------------------------------
// Fonts (card-only faces load on demand, not on app start)
// ---------------------------------------------------------------------------
const CARD_FONTS_HREF = 'https://fonts.googleapis.com/css2'
  + '?family=Inter:ital,wght@0,300;0,400;0,500;0,600;0,700;0,800;0,900;1,400;1,800;1,900'
  + '&family=JetBrains+Mono:wght@500;600;700'
  + '&family=Bricolage+Grotesque:opsz,wght@12..96,700;12..96,800'
  + '&family=Playfair+Display:wght@700'
  + '&family=Caveat:wght@600'
  + '&display=swap';

let fontInjectPromise = null;

function injectCardFonts() {
  if (typeof document === 'undefined') return Promise.resolve();
  if (document.getElementById('bt-card-fonts') && fontInjectPromise) return fontInjectPromise;
  if (fontInjectPromise) return fontInjectPromise;
  fontInjectPromise = new Promise((resolve) => {
    const done = (() => {
      let settled = false;
      const timer = setTimeout(() => { if (!settled) { settled = true; resolve(); } }, 2500);
      return () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve();
      };
    })();
    const existing = document.getElementById('bt-card-fonts');
    if (existing) { done(); return; }
    const link = document.createElement('link');
    link.id = 'bt-card-fonts';
    link.rel = 'stylesheet';
    link.href = CARD_FONTS_HREF;
    link.onload = done;
    link.onerror = done;
    document.head.appendChild(link);
  });
  return fontInjectPromise;
}

export async function ensureFontsLoaded() {
  if (typeof document === 'undefined' || !document.fonts) return;
  try {
    await injectCardFonts();
    const timeout = new Promise((resolve) => setTimeout(resolve, 2500));
    await Promise.race([
      (async () => {
        await Promise.all([
          document.fonts.load('900 40px "Inter"'),
          document.fonts.load('400 40px "Inter"'),
          document.fonts.load('300 40px "Inter"'),
          document.fonts.load('italic 900 40px "Inter"'),
          document.fonts.load('500 20px "JetBrains Mono"'),
          document.fonts.load('700 40px "Playfair Display"'),
          document.fonts.load('600 40px "Caveat"'),
          document.fonts.load('700 40px "Bricolage Grotesque"'),
          document.fonts.load('800 40px "Bricolage Grotesque"'),
          document.fonts.load('italic 400 40px "Inter"')
        ].map(p => p.catch(() => null)));
        await document.fonts.ready;
      })(),
      timeout
    ]);
  } catch (e) {
    // Fallback fonts are fine
  }
}

// ---------------------------------------------------------------------------
// Truthful data helpers
// ---------------------------------------------------------------------------
export function stripEmojis(str) {
  if (!str || typeof str !== 'string') return '';
  return str
    .replace(/[\u{1F600}-\u{1F64F}\u{1F300}-\u{1F5FF}\u{1F680}-\u{1F6FF}\u{1F1E0}-\u{1F1FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}\u{1F900}-\u{1F9FF}\u{1FA70}-\u{1FAFF}]/gu, '')
    .trim();
}

export function extractFlavorTags(notes) {
  if (!notes) return [];
  const cleaned = cleanNotesString(notes);
  const notesPart = cleaned.includes(' | ') ? cleaned.split(' | ')[0] : cleaned;
  return notesPart
    .split(/[,•|\/\n]+/)
    .map(t => t.replace(/^\s*\[?\s*(?:notas?|notes?)\s*:?\s*/gi, '').replace(/[\[\]]/g, '').trim())
    .filter(t => t.length > 1 && !/^(?:notas?|notes?):?$/i.test(t));
}

// Only what the barista recorded: words, never invented scores
export function parseSensoryEvaluation(batch, recipe) {
  const r = recipe || {};
  const b = batch || {};
  const word = (v) => (v === undefined || v === null || v === '' ? null : stripEmojis(String(v)).trim() || null);
  const ratingNum = parseFloat(r.rating !== undefined && r.rating !== null ? r.rating : b.rating);
  const out = {
    balanceLabel: word(r.sensory_balance || b.sensory_balance),
    bodyLabel: word(r.sensory_body || b.sensory_body),
    extractionLabel: word(r.sensory_extraction || b.sensory_extraction),
    rating: Number.isFinite(ratingNum) && ratingNum > 0 ? ratingNum : null
  };
  out.ratingLabel = out.rating ? `★ ${out.rating % 1 ? out.rating.toFixed(1) : out.rating}/5` : null;
  if (!out.balanceLabel && !out.bodyLabel && !out.extractionLabel && !out.rating) return null;
  return out;
}

function scaOf(item) {
  const n = parseFloat(item.sca_score || item.score);
  return Number.isFinite(n) && n > 0 ? (n % 1 ? Number(n.toFixed(2)) : n) : null;
}

function cleanMethod(raw) {
  const m = stripEmojis(String(raw || 'V60'));
  if (m.toLowerCase().includes('pulsar')) return 'Pulsar';
  return m.replace(/\s*\(filtrado\)/i, '').trim();
}

/**
 * Normalizes a batch or recipe object into the card data model.
 */
function buildCardData(input, incRecipe) {
  const rec = input || {};
  const batch = rec.batch || rec;
  const pick = (...keys) => {
    for (const k of keys) {
      const v = rec[k] !== undefined && rec[k] !== null && rec[k] !== '' ? rec[k] : batch[k];
      if (v !== undefined && v !== null && v !== '') return v;
    }
    return '';
  };

  const rawAltitude = pick('altitude', 'batch_altitude');
  const altitude = rawAltitude
    ? (/[a-z]/i.test(String(rawAltitude)) ? stripEmojis(String(rawAltitude)) : `${stripEmojis(String(rawAltitude))} msnm`)
    : '';

  const coffeeG = parseFloat(pick('coffee_grams', 'dose_in_g')) || null;
  const rawRatioField = pick('ratio');
  const ratioMatch = String(rawRatioField || '').match(/1\s*:\s*(\d+(?:\.\d+)?)/);
  const ratioNumRaw = ratioMatch ? parseFloat(ratioMatch[1]) : parseFloat(rawRatioField);
  const ratioNum = Number.isFinite(ratioNumRaw) && ratioNumRaw > 0 && ratioNumRaw <= 30 ? ratioNumRaw : null;
  const explicitWater = parseFloat(pick('water_grams', 'dose_out_g', 'water_total_g'));
  const waterG = (Number.isFinite(explicitWater) && explicitWater > 0 ? explicitWater : null)
    || (coffeeG && ratioNum ? Math.round(coffeeG * ratioNum) : (coffeeG ? Math.round(coffeeG * 16) : null));
  const ratioRaw = rawRatioField || (coffeeG && waterG ? `1:${(waterG / coffeeG).toFixed(1)}` : '1:16');
  const ratio = String(ratioRaw).replace(/^1:/, '');

  // Grinder name + dial without repeating the grinder
  const activeGrinder = rec.active_grinder_dial || (rec.grinder_id ? { grinder_id: rec.grinder_id, dial: rec.grind } : null);
  let dial = String((activeGrinder && activeGrinder.dial) || pick('grind_size', 'grind') || '').trim();
  const grinderId = (activeGrinder && activeGrinder.grinder_id) || rec.grinder_id || rec.grinder || batch.grinder || null;
  let grinderCfg = Array.isArray(GRINDERS) && grinderId
    ? GRINDERS.find(g => g.id === grinderId || String(grinderId).includes(g.id) || g.id.includes(String(grinderId))) || null
    : null;
  if (!grinderCfg && Array.isArray(GRINDERS) && dial) {
    const dialLower = dial.toLowerCase();
    grinderCfg = GRINDERS.find(g =>
      dialLower.startsWith(g.name.toLowerCase()) || dialLower.startsWith(g.shortName.toLowerCase())
    ) || null;
  }
  const grinderName = (activeGrinder && activeGrinder.grinder_name)
    || (grinderCfg ? (grinderCfg.shortName || grinderCfg.name) : null)
    || (typeof rec.grinder === 'string' && rec.grinder ? rec.grinder : null);
  const stripCandidates = [grinderCfg?.name, grinderCfg?.shortName, grinderName]
    .filter(Boolean)
    .sort((a, b) => b.length - a.length);
  for (const prefix of stripCandidates) {
    if (dial.toLowerCase().startsWith(String(prefix).toLowerCase())) {
      dial = dial.slice(String(prefix).length).replace(/^[:\s·-]+/, '').trim();
      break;
    }
  }

  const tempRaw = pick('temp', 'temperature');
  const timeRaw = pick('time', 'brew_time');
  const sens = parseSensoryEvaluation(batch, rec) || {};
  const remaining = rec.remaining_doses !== undefined && rec.remaining_doses !== null && rec.remaining_doses !== ''
    ? parseInt(rec.remaining_doses, 10)
    : null;

  return {
    name: stripEmojis(String(pick('batch_name', 'coffee_name', 'name') || 'Café de especialidad')),
    roaster: stripEmojis(String(pick('roaster', 'batch_roaster'))),
    producer: stripEmojis(String(pick('producer', 'batch_producer'))),
    origin: stripEmojis(String(pick('origin', 'batch_origin'))),
    process: stripEmojis(String(pick('process', 'batch_process'))),
    variety: stripEmojis(String(pick('variety', 'batch_variety'))),
    altitude,
    roastLevel: stripEmojis(String(pick('roast_level', 'roast'))),
    sca: scaOf(rec.sca_score || rec.score ? rec : batch),
    method: cleanMethod(pick('method')),
    coffeeG,
    waterG,
    ratio,
    grind: stripEmojis(dial) || 'Medio',
    grinderName,
    temp: tempRaw ? `${String(tempRaw).replace(/\s*°?C$/i, '')}°C` : '93°C',
    time: timeRaw ? stripEmojis(String(timeRaw)).replace(/\s*min$/i, '') : '2:30',
    tags: extractFlavorTags(cleanNotesString(pick('flavor_notes', 'roaster_notes', 'batch_roaster_notes'))),
    note: incRecipe ? stripEmojis(String(rec.notes || rec.user_notes || '')).replace(/\s+/g, ' ').trim() : '',
    balanceLabel: sens.balanceLabel || null,
    bodyLabel: sens.bodyLabel || null,
    extractionLabel: sens.extractionLabel || null,
    rating: incRecipe ? sens.rating || null : null,
    ratingLabel: incRecipe ? sens.ratingLabel || null : null,
    remaining
  };
}

function createCanvas(w, h) {
  const canvas = typeof document !== 'undefined' && document.createElement
    ? document.createElement('canvas')
    : globalThis.createMockCanvas?.(w, h);
  if (!canvas) throw new Error('Canvas not supported');
  canvas.width = w;
  canvas.height = h;
  return canvas;
}

function releaseCanvas(canvas) {
  try {
    if (canvas) {
      canvas.width = 0;
      canvas.height = 0;
    }
  } catch (e) {}
}

/**
 * Wraps a finished 1080x1350 feed card into a 1080x1920 story canvas.
 * The card sits inside Instagram's safe zone (top/bottom ~250px stay clear).
 */
function composeStoryCanvas(feedCanvas, style, footerText) {
  const theme = TREND_THEMES[style] || TREND_THEMES[DEFAULT_CARD_STYLE];
  const story = createCanvas(1080, 1920);
  const sctx = story.getContext('2d');
  sctx.fillStyle = theme.bg;
  sctx.fillRect(0, 0, 1080, 1920);
  const top = Math.round((1920 - 1350) / 2);
  sctx.drawImage(feedCanvas, 0, top);
  sctx.fillStyle = theme.textSecondary;
  sctx.font = `800 26px ${theme.fontMono}`;
  sctx.textAlign = 'center';
  sctx.textBaseline = 'alphabetic';
  sctx.fillText(footerText, 540, top + 1350 + 70);
  return story;
}

// ---------------------------------------------------------------------------
// Public generators
// ---------------------------------------------------------------------------

/**
 * Recipe card (incRecipe = true) or bean card (false), native story 9:16 (1080x1920).
 */
export async function generateRecipeCardImage(recipe, template = DEFAULT_CARD_STYLE, incRecipe = true) {
  const style = normalizeCardStyle(template);
  await ensureFontsLoaded();
  const d = buildCardData(recipe, incRecipe);
  const story = createCanvas(1080, 1920);
  try {
    drawStoryCard(story.getContext('2d'), style, d, incRecipe);
    return story.toDataURL('image/png', 1.0);
  } finally {
    releaseCanvas(story);
  }
}

/**
 * Cellar menu: every coffee with stock, height adapts to the list.
 */
export async function generateCoffeeMenuCardImage(batches, template = DEFAULT_CARD_STYLE) {
  const style = normalizeCardStyle(template);
  await ensureFontsLoaded();
  const all = Array.isArray(batches) ? batches : [];
  const withStock = all.filter(b => (b.remaining_doses || b.remaining_weight_g || b.weight_current_g || 0) > 0);
  const list = (withStock.length > 0 ? withStock : all.slice(0, 10)).slice(0, 55);

  const items = list.map(b => {
    const isBag = b.storage_type === 'bag';
    const doses = b.remaining_doses !== undefined && b.remaining_doses !== null ? b.remaining_doses : 0;
    const grams = b.remaining_weight_g ?? b.weight_current_g;
    const estBagGrams = Math.round(grams || (doses * (parseFloat(b.dose_weight) || 18)));
    const stock = isBag
      ? `${estBagGrams}g BOLSA`
      : (doses > 0 ? `${doses} ${doses === 1 ? 'TUBO' : 'TUBOS'}` : (grams ? `~${Math.round(grams)}g` : ''));

    return {
      name: stripEmojis(b.batch_name || b.name || b.coffee_name || 'Café'),
      roaster: stripEmojis(b.roaster || ''),
      origin: stripEmojis(b.origin || ''),
      process: stripEmojis(b.process || ''),
      sca: scaOf(b),
      tags: extractFlavorTags(cleanNotesString(b.flavor_notes || b.roaster_notes || b.notes || b.batch_roaster_notes || '')),
      stock
    };
  });

  const size = trendMenuSize(style, items.length);
  const canvas = createCanvas(size.width, size.height);
  try {
    drawTrendMenu(canvas.getContext('2d'), style, items, size.width, size.height);
    return canvas.toDataURL('image/png', 1.0);
  } finally {
    releaseCanvas(canvas);
  }
}

/**
 * Plain-text menu for WhatsApp / clipboard.
 */
export function generateCoffeeMenuText(batches) {
  if (!batches || batches.length === 0) return 'No hay cafés registrados en el inventario.';

  const available = batches.filter(b => (b.remaining_doses || b.weight_current_g || 0) > 0);
  const targetList = available.length > 0 ? available : batches;

  let text = `☕ *CARTA DE CAFÉS DE ESPECIALIDAD • BEANTAG*\n`;
  text += `❄️ _Dosis congeladas al vacío y lotes en bodega:_\n\n`;

  targetList.forEach((b, idx) => {
    const num = (idx + 1).toString().padStart(2, '0');
    const name = stripEmojis(b.batch_name || b.name || b.coffee_name || 'Café de Especialidad');
    const roaster = b.roaster ? ` • ${stripEmojis(b.roaster)}` : '';
    const origin = b.origin ? stripEmojis(b.origin) : '';
    const altitude = b.altitude ? ` (${stripEmojis(String(b.altitude))}${String(b.altitude).toLowerCase().includes('m') ? '' : 'm'})` : '';
    const variety = b.variety ? stripEmojis(b.variety) : '';
    const process = b.process ? (variety ? ` • ${stripEmojis(b.process)}` : stripEmojis(b.process)) : '';
    const sca = b.sca_score ? ` | SCA ${b.sca_score}` : '';
    const rawNotes = cleanNotesString(b.flavor_notes || b.roaster_notes || b.notes || b.batch_roaster_notes || '');

    const isBag = b.storage_type === 'bag';
    const doseCount = b.remaining_doses !== undefined && b.remaining_doses !== null ? b.remaining_doses : 0;
    const estWeight = Math.round(b.remaining_weight_g || (doseCount * (parseFloat(b.dose_weight) || 20)));
    const doses = isBag
      ? `Bolsa con ${estWeight}g (~${doseCount} tazas)`
      : (doseCount > 0
          ? `${doseCount} tubos (~${estWeight}g)`
          : (b.weight_current_g ? `${b.weight_current_g}g` : `${doseCount} tubos (~${estWeight}g)`));

    text += `*${num}. ${name}*${roaster}\n`;
    if (origin || altitude) text += `   🌍 ${origin}${altitude}`.trimEnd() + '\n';
    if (variety || process || sca) text += `   🌾 ${variety}${process}${sca}`.trimEnd() + '\n';
    if (rawNotes) text += `   ✨ Notas: ${rawNotes}\n`;
    if (doses) text += `   📦 Stock: ${doses}\n`;
    text += `\n`;
  });

  text += `─────────────────────\n`;
  text += `📱 _Gestionado con BeanTag Specialty Coffee App_`;
  return text;
}

/**
 * Stickers for stories: horizontal 1280x680 or vertical 880x1160, optional transparent die-cut.
 */
/**
 * Sticker: a transparent PNG card to paste OVER a coffee photo in an Instagram story.
 * Horizontal 1280×720 (lower part of the story) or vertical 960×1280 (one side).
 */
export async function generateCoffeeStickerImage(batchOrRecipe, options = {}) {
  const style = normalizeCardStyle(options.template || options.style);
  const orientation = String(options.orientation || '').toLowerCase() === 'vertical' ? 'vertical' : 'horizontal';
  const includeRecipe = Boolean(options.includeRecipe);
  const transparent = Boolean(options.transparent);
  const { w, h } = STICKER_SIZES[orientation];
  await ensureFontsLoaded();
  const canvas = createCanvas(w, h);
  try {
    const item = batchOrRecipe || {};
    const d = buildCardData(item.recipe ? { ...item.recipe, ...item } : item, includeRecipe);
    drawSticker(canvas.getContext('2d'), style, d, includeRecipe, orientation, w, h, transparent);
    return canvas.toDataURL('image/png', 1.0);
  } finally {
    releaseCanvas(canvas);
  }
}

export const WRAPPED_STORY_THEMES = {
  aqua27: {
    id: 'aqua27',
    label: 'Aqua 2027',
    bg: '#0B1416',
    surface: '#121E21',
    ink: '#ECF6F6',
    muted: '#8FAEB1',
    accent: '#85CED1',
    accentInk: '#091719',
    secondary: '#C23B22',
    border: 'rgba(133, 206, 209, 0.25)',
    highlightBg: 'rgba(133, 206, 209, 0.12)',
    highlightBorder: 'rgba(133, 206, 209, 0.45)',
    glow: 'rgba(133, 206, 209, 0.24)'
  },
  noir: {
    id: 'noir',
    label: 'Espresso Noir',
    bg: '#0E0B09',
    surface: '#1A1410',
    ink: '#F7F1E8',
    muted: '#B7A692',
    accent: '#E8B86D',
    accentInk: '#1A1106',
    secondary: '#C23B22',
    border: 'rgba(232, 184, 109, 0.28)',
    highlightBg: 'rgba(232, 184, 109, 0.12)',
    highlightBorder: 'rgba(232, 184, 109, 0.48)',
    glow: 'rgba(232, 184, 109, 0.22)'
  },
  cereza: {
    id: 'cereza',
    label: 'Cereza Editorial',
    bg: '#1A0A08',
    surface: '#28120F',
    ink: '#FDF3EF',
    muted: '#C8A59D',
    accent: '#F06449',
    accentInk: '#1A0704',
    secondary: '#85CED1',
    border: 'rgba(240, 100, 73, 0.30)',
    highlightBg: 'rgba(240, 100, 73, 0.14)',
    highlightBorder: 'rgba(240, 100, 73, 0.48)',
    glow: 'rgba(240, 100, 73, 0.24)'
  }
};

export async function generateWrappedStoryImage(stats = {}, themeId = 'aqua27') {
  const W = 1080;
  const H = 1920;
  const M = 88;
  const CW = W - M * 2;
  const palette = WRAPPED_STORY_THEMES[themeId] || WRAPPED_STORY_THEMES.aqua27;
  await ensureFontsLoaded();
  const canvas = createCanvas(W, H);
  try {
    const ctx = canvas.getContext('2d');
    const BG = palette.bg;
    const SURFACE = palette.surface;
    const INK = palette.ink;
    const MUTED = palette.muted;
    const AQUA = palette.accent;
    const CEREZA = palette.secondary;
    const SANS = '"Inter", -apple-system, "Helvetica Neue", Arial, sans-serif';
    const DISPLAY = '"Bricolage Grotesque", "Inter", Arial, sans-serif';
    const MONO = '"JetBrains Mono", "SF Mono", Menlo, monospace';

    const rrPath = (x, y, w, h, r) => {
      const k = Math.max(0, Math.min(r, w / 2, h / 2));
      ctx.beginPath();
      ctx.moveTo(x + k, y);
      ctx.lineTo(x + w - k, y);
      ctx.quadraticCurveTo(x + w, y, x + w, y + k);
      ctx.lineTo(x + w, y + h - k);
      ctx.quadraticCurveTo(x + w, y + h, x + w - k, y + h);
      ctx.lineTo(x + k, y + h);
      ctx.quadraticCurveTo(x, y + h, x, y + h - k);
      ctx.lineTo(x, y + k);
      ctx.quadraticCurveTo(x, y, x + k, y);
      ctx.closePath();
    };

    const drawFitLine = (text, x, y, maxW, maxSize, weight, family, color) => {
      let s = maxSize;
      while (s > 22) {
        ctx.font = `${weight} ${s}px ${family}`;
        if (ctx.measureText(text).width <= maxW) break;
        s -= 2;
      }
      ctx.fillStyle = color;
      ctx.fillText(text, x, y);
    };

    ctx.fillStyle = BG;
    ctx.fillRect(0, 0, W, H);

    const glow = ctx.createRadialGradient(W * 0.82, 260, 20, W * 0.82, 260, 720);
    glow.addColorStop(0, palette.glow);
    glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H);

    // Top pill badge
    ctx.fillStyle = AQUA;
    rrPath(M, 210, 560, 48, 24);
    ctx.fill();
    ctx.fillStyle = palette.accentInk;
    ctx.font = `700 22px ${MONO}`;
    ctx.textBaseline = 'middle';
    ctx.fillText(`BEANTAG · ${String(stats.periodLabel || 'WRAPPED 2026').toUpperCase()}`, M + 26, 235);
    ctx.textBaseline = 'alphabetic';

    // Archetype title
    const archTitle = stats.archetype?.title || 'Barista de Autor';
    drawFitLine(archTitle, M, 355, CW, 76, 800, DISPLAY, INK);
    const archSub = stats.archetype?.subtitle || 'Extracciones calibradas con precisión.';
    ctx.font = `400 32px ${SANS}`;
    ctx.fillStyle = MUTED;
    const words = archSub.split(/\s+/);
    let line1 = '';
    let line2 = '';
    for (const w of words) {
      const cand = line1 ? `${line1} ${w}` : w;
      if (ctx.measureText(cand).width <= CW && !line2) line1 = cand;
      else line2 = line2 ? `${line2} ${w}` : w;
    }
    ctx.fillText(line1, M, 412);
    if (line2) ctx.fillText(line2, M, 456);

    // 2x2 Stats Tiles
    const tiles = [
      { label: 'EXTRACCIÓN TOTAL', val: `${stats.totalBrews || 0} tazas`, sub: `${stats.uniqueBatches || 0} cafés probados` },
      { label: 'VOLUMEN ANUAL', val: `${stats.totalCoffeeGrams || 0} g`, sub: `${stats.totalWaterLiters || 0} L preparados` },
      { label: 'MÉTODO REY', val: stats.topMethod?.name || 'V60', sub: stats.topMethodPct ? `${stats.topMethodPct}% de tus tazas` : 'Preferido' },
      { label: 'ORIGEN & TOSTADOR', val: stats.topOrigin?.name || 'Especialidad', sub: stats.topRoaster?.name || 'Cava personal' }
    ];

    const gap = 24;
    const tileW = (CW - gap) / 2;
    const tileH = 260;
    const startY = 530;
    tiles.forEach((tile, i) => {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const tx = M + col * (tileW + gap);
      const ty = startY + row * (tileH + gap);

      ctx.fillStyle = SURFACE;
      rrPath(tx, ty, tileW, tileH, 28);
      ctx.fill();
      ctx.strokeStyle = palette.border;
      ctx.lineWidth = 2;
      rrPath(tx, ty, tileW, tileH, 28);
      ctx.stroke();

      ctx.fillStyle = AQUA;
      ctx.font = `700 22px ${MONO}`;
      ctx.fillText(tile.label, tx + 28, ty + 52);

      drawFitLine(String(tile.val), tx + 28, ty + 148, tileW - 56, 56, 800, MONO, INK);

      ctx.fillStyle = MUTED;
      ctx.font = `500 26px ${SANS}`;
      ctx.fillText(String(tile.sub).slice(0, 26), tx + 28, ty + 206);
    });

    // Best cup spotlight box
    const bestY = startY + 2 * (tileH + gap) + 20;
    ctx.fillStyle = palette.highlightBg;
    rrPath(M, bestY, CW, 250, 28);
    ctx.fill();
    ctx.strokeStyle = palette.highlightBorder;
    ctx.lineWidth = 2;
    rrPath(M, bestY, CW, 250, 28);
    ctx.stroke();

    ctx.fillStyle = AQUA;
    ctx.font = `700 22px ${MONO}`;
    ctx.fillText('MEJOR TAZA DEL AÑO', M + 32, bestY + 52);
    const bestName = stats.bestCup?.name || 'Cosecha de Especialidad';
    drawFitLine(bestName, M + 32, bestY + 124, CW - 64, 50, 700, DISPLAY, INK);
    const bestMeta = [
      stats.bestCup?.origin,
      stats.bestCup?.method,
      stats.bestCup?.rating ? `${stats.bestCup.rating}/5` : '',
      stats.bestCup?.sca ? `SCA ${stats.bestCup.sca}` : ''
    ].filter(Boolean).join(' · ');
    drawFitLine(bestMeta || 'Calibración perfecta', M + 32, bestY + 190, CW - 64, 30, 500, MONO, MUTED);

    // Optional sensory DNA note pills above footer
    const topNotes = Array.isArray(stats.topFlavorNotes) ? stats.topFlavorNotes.slice(0, 3) : [];
    if (topNotes.length > 0) {
      let pillX = M;
      const pillY = 1438;
      ctx.font = `700 22px ${SANS}`;
      for (const note of topNotes) {
        const label = String(note).slice(0, 18);
        const tw = Math.min(300, Math.max(120, ctx.measureText(label).width + 44));
        if (pillX + tw > W - M) break;
        ctx.fillStyle = SURFACE;
        rrPath(pillX, pillY, tw, 52, 26);
        ctx.fill();
        ctx.strokeStyle = palette.border;
        ctx.lineWidth = 2;
        rrPath(pillX, pillY, tw, 52, 26);
        ctx.stroke();
        ctx.fillStyle = AQUA;
        ctx.textBaseline = 'middle';
        ctx.fillText(label, pillX + 22, pillY + 27);
        ctx.textBaseline = 'alphabetic';
        pillX += tw + 14;
      }
    }

    // Footer with BeanTag Cherry mark
    const footY = 1600;
    ctx.fillStyle = palette.border;
    ctx.fillRect(M, footY - 46, CW, 2);
    ctx.fillStyle = CEREZA;
    ctx.beginPath();
    ctx.arc(M + 22, footY + 2, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = INK;
    ctx.font = `700 28px ${DISPLAY}`;
    ctx.fillText('BeanTag · Edición 2027', M + 62, footY + 12);
    ctx.textAlign = 'right';
    ctx.fillStyle = MUTED;
    ctx.font = `600 24px ${MONO}`;
    ctx.fillText(AQUA, W - M, footY + 12);
    ctx.textAlign = 'left';

    return canvas.toDataURL('image/png', 1.0);
  } finally {
    releaseCanvas(canvas);
  }
}

// Aliases kept for older call sites
export const generateBeanCardImage = (recipe, template = DEFAULT_CARD_STYLE) => generateRecipeCardImage(recipe, template, false);
export const generateMenuCardImage = generateCoffeeMenuCardImage;
export const generateStickerImage = generateCoffeeStickerImage;
