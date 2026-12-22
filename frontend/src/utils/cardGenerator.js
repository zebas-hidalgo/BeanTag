// --- BEANTAG SHARE CARDS ENGINE (2028 collection) ---
// Every image the app shares is drawn here with one of 8 official styles:
//   kissa    – Japanese night salon (#151210, gold #E2A96F, serif + mono)
//   sabor      – one color field per tasting note
//   proporcion – water and coffee discs drawn to the brew ratio
//   etiqueta – BeanTag hang-tag on roast-colored ground
//   origen   – topographic contour lines from farm altitude
//   stretch  – expressive stretched type on Cloud Dancer
//   zine     – lo-fi collage: torn paper, tape, stamp, handwriting
//   prensa     – two-ink overprint
// Story 9:16 layouts live in storyCards.js, menus in trendCards.js,
// stickers in stickerCards.js; this module extracts truthful data and coordinates exports.

import { cleanNotesString } from './scaIcons';
import { GRINDERS } from './grinders';
import { getActiveCompanion } from './companions';
import { TREND_STYLES, TREND_THEMES, drawTrendMenu, trendMenuSize } from './trendCards';
import { STORY_STYLES, drawStoryCard } from './storyCards';
import { STICKER_SIZES, drawSticker } from './stickerCards';
import {
  CONTINENT_POLYGONS,
  computeAdaptiveViewBox,
  projectOriginPoint
} from './coffeeMapGeo.js';

export { cleanNotesString } from './scaIcons';
export { parseGrindToMicrons } from './grinders';

function loadImageSafe(src) {
  if (typeof Image === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    let settled = false;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    const timer = setTimeout(() => { if (!settled) { settled = true; resolve(null); } }, 1800);
    img.onload = () => { if (!settled) { settled = true; clearTimeout(timer); resolve(img); } };
    img.onerror = () => { if (!settled) { settled = true; clearTimeout(timer); resolve(null); } };
    img.src = src;
  });
}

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
  { id: 'sabor', label: 'Sabor' },
  { id: 'proporcion', label: 'Proporción' },
  { id: 'prensa', label: 'Prensa' },
  { id: 'etiqueta', label: 'Etiqueta' },
  { id: 'origen', label: 'Origen' },
  { id: 'stretch', label: 'Tipográfica' },
  { id: 'zine', label: 'Collage' }
];

// Old style ids (saved preferences, old links) map to their closest current style
const LEGACY_STYLE_MAP = {
  squishy: 'etiqueta',
  vhs: 'origen',
  studio: 'stretch',
  blueprint: 'origen',
  neobrutalist: 'etiqueta',
  kissaten: 'kissa',
  diner: 'prensa',
  ceramica: 'sabor',
  botanico: 'proporcion',
  lata: 'prensa',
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
  if (/botanic|matcha/.test(lower)) return 'proporcion';
  if (/can|craft/.test(lower)) return 'prensa';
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
    bg: '#EDF5F5',
    surface: '#FFFFFF',
    ink: '#0C1F22',
    muted: '#3B585C',
    accent: '#0E6268',
    accentInk: '#FFFFFF',
    secondary: '#C23B22',
    border: 'rgba(14, 98, 104, 0.22)',
    highlightBg: '#D3ECEE',
    highlightBorder: 'rgba(14, 98, 104, 0.42)',
    glow: 'rgba(133, 206, 209, 0.34)'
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
      while (s > 18) {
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

    // Top auto-sized pill badge + right archetype tag
    const pillText = `BEANTAG · ${String(stats.periodLabel || `WRAPPED ${stats.targetYear || 2026}`).toUpperCase()}`;
    ctx.font = `700 21px ${MONO}`;
    const pillW = Math.min(CW * 0.68, Math.max(240, ctx.measureText(pillText).width + 52));
    ctx.fillStyle = AQUA;
    rrPath(M, 210, pillW, 46, 23);
    ctx.fill();
    ctx.fillStyle = palette.accentInk;
    ctx.textBaseline = 'middle';
    ctx.fillText(pillText, M + 26, 234);

    if (stats.archetype?.tag) {
      ctx.textAlign = 'right';
      ctx.fillStyle = MUTED;
      ctx.font = `600 20px ${MONO}`;
      ctx.fillText(String(stats.archetype.tag).toUpperCase(), W - M, 234);
      ctx.textAlign = 'left';
    }
    ctx.textBaseline = 'alphabetic';

    // Archetype title & 2-line editorial summary
    const archTitle = stats.archetype?.title || 'Barista de Autor';
    drawFitLine(archTitle, M, 338, CW, 72, 800, DISPLAY, INK);
    const archSub = stats.archetype?.subtitle || 'Extracciones calibradas con precisión.';
    ctx.font = `400 30px ${SANS}`;
    ctx.fillStyle = MUTED;
    const words = archSub.split(/\s+/);
    let line1 = '';
    let line2 = '';
    for (const w of words) {
      const cand = line1 ? `${line1} ${w}` : w;
      if (ctx.measureText(cand).width <= CW && !line2) line1 = cand;
      else line2 = line2 ? `${line2} ${w}` : w;
    }
    ctx.fillText(line1, M, 392);
    if (line2) ctx.fillText(line2, M, 434);

    // Mini Coffee-Belt Cartographic Panel (y = 482..762)
    const mapPanelY = 482;
    const mapPanelH = 280;
    ctx.fillStyle = SURFACE;
    rrPath(M, mapPanelY, CW, mapPanelH, 26);
    ctx.fill();
    ctx.strokeStyle = palette.border;
    ctx.lineWidth = 2;
    rrPath(M, mapPanelY, CW, mapPanelH, 26);
    ctx.stroke();

    const geoOrigins = (Array.isArray(stats.originsList) ? stats.originsList : []).filter(
      (o) => o && o.isGeoMatched !== false && Number.isFinite(Number(o.lat)) && Number.isFinite(Number(o.lon))
    );
    const mapOrigins = geoOrigins.length > 0
      ? geoOrigins.slice(0, 5)
      : [{ name: stats.topOrigin?.name || 'Colombia', count: 1, lat: 2.5, lon: -75.5, isGeoMatched: true }];
    const vb = computeAdaptiveViewBox(mapOrigins);

    // Map panel header bar
    ctx.fillStyle = AQUA;
    ctx.font = `700 18px ${MONO}`;
    ctx.fillText(vb.label, M + 26, mapPanelY + 34);
    ctx.textAlign = 'right';
    ctx.fillStyle = MUTED;
    ctx.fillText(
      stats.coffeeRouteKm > 0 ? `${Number(stats.coffeeRouteKm).toLocaleString('es-CL')} KM TRAZADOS` : `${mapOrigins.length} ${mapOrigins.length === 1 ? 'ORIGEN' : 'ORÍGENES'}`,
      W - M - 26,
      mapPanelY + 34
    );
    ctx.textAlign = 'left';

    // Clip inner map canvas region & project world coordinates proportionally
    const innerX = M + 18;
    const innerY = mapPanelY + 46;
    const innerW = CW - 36;
    const innerH = mapPanelH - 60;
    const scale = Math.min(innerW / vb.w, innerH / vb.h);
    const drawW = vb.w * scale;
    const drawH = vb.h * scale;
    const offX = innerX + (innerW - drawW) / 2;
    const offY = innerY + (innerH - drawH) / 2;
    const mapX = (wx) => offX + (wx - vb.x) * scale;
    const mapY = (wy) => offY + (wy - vb.y) * scale;

    ctx.save();
    rrPath(innerX, innerY, innerW, innerH, 16);
    ctx.clip();

    // Subtle Coffee Belt 23.5°N / 0° / 23.5°S reference parallels
    ctx.strokeStyle = palette.border;
    ctx.lineWidth = 1.5;
    ctx.setLineDash([6, 6]);
    [147.8, 200, 252.2].forEach((wy) => {
      const cy = mapY(wy);
      ctx.beginPath();
      ctx.moveTo(innerX, cy);
      ctx.lineTo(innerX + innerW, cy);
      ctx.stroke();
    });
    ctx.setLineDash([]);

    // Continent silhouettes
    ctx.fillStyle = palette.highlightBg;
    ctx.strokeStyle = palette.border;
    ctx.lineWidth = 1.5;
    CONTINENT_POLYGONS.forEach((ring) => {
      ctx.beginPath();
      ring.forEach(([px, py], idx) => {
        const sx = mapX(px);
        const sy = mapY(py);
        if (idx === 0) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      });
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    });

    // Projected pins & route arcs
    const mapPts = mapOrigins.map((o) => {
      const wpt = projectOriginPoint(o.lat, o.lon);
      return { ...o, sx: mapX(wpt.x), sy: mapY(wpt.y) };
    });

    if (mapPts.length > 1) {
      ctx.strokeStyle = AQUA;
      ctx.lineWidth = 2.5;
      ctx.setLineDash([8, 6]);
      for (let i = 1; i < mapPts.length; i += 1) {
        const a = mapPts[0];
        const b = mapPts[i];
        const mx = (a.sx + b.sx) / 2;
        const my = Math.min(a.sy, b.sy) - Math.max(18, Math.abs(b.sx - a.sx) * 0.14);
        ctx.beginPath();
        ctx.moveTo(a.sx, a.sy);
        ctx.quadraticCurveTo(mx, my, b.sx, b.sy);
        ctx.stroke();
      }
      ctx.setLineDash([]);
    }

    mapPts.forEach((pt, idx) => {
      const isPrimary = idx === 0;
      ctx.fillStyle = isPrimary ? palette.glow : palette.highlightBg;
      ctx.beginPath();
      ctx.arc(pt.sx, pt.sy, isPrimary ? 18 : 11, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = isPrimary ? CEREZA : AQUA;
      ctx.beginPath();
      ctx.arc(pt.sx, pt.sy, isPrimary ? 8 : 5, 0, Math.PI * 2);
      ctx.fill();
    });

    if (mapPts[0]) {
      const p0 = mapPts[0];
      const lbl = String(p0.name || 'Origen').slice(0, 20);
      ctx.font = `700 20px ${MONO}`;
      const lw = ctx.measureText(lbl).width + 20;
      const lx = Math.max(innerX + 8, Math.min(innerX + innerW - lw - 8, p0.sx - lw / 2));
      const ly = p0.sy - 36 < innerY + 6 ? p0.sy + 14 : p0.sy - 38;
      ctx.fillStyle = BG;
      rrPath(lx, ly, lw, 28, 8);
      ctx.fill();
      ctx.strokeStyle = palette.highlightBorder;
      ctx.lineWidth = 1.5;
      rrPath(lx, ly, lw, 28, 8);
      ctx.stroke();
      ctx.fillStyle = INK;
      ctx.textBaseline = 'middle';
      ctx.fillText(lbl, lx + 10, ly + 15);
      ctx.textBaseline = 'alphabetic';
    }
    ctx.restore();

    // 2x2 Emotional Stat Tiles (y = 788..1182)
    const hourStr = `${String(Number.isFinite(stats.peakHour) ? stats.peakHour : 9).padStart(2, '0')}:00 h`;
    const tiles = [
      {
        label: 'TU AÑO EN GRAMOS',
        val: stats.coffeeDisplay || `${stats.totalCoffeeGrams || 0} g`,
        sub: `${stats.bags250g || 0} bolsas 250g · ${stats.totalBrews || 0} tazas`
      },
      {
        label: 'MÉTODO REY',
        val: stats.topMethod?.name || 'V60',
        sub: `${stats.topMethodPct ? `${stats.topMethodPct}%` : 'Preferido'} · ${stats.totalWaterLiters || 0} L agua`
      },
      {
        label: 'PULSO & RACHA',
        val: hourStr,
        sub: `${stats.peakWindowLabel || 'Ritual'} · ${stats.longestStreakDays || 1}d racha`
      },
      {
        label: 'ORIGEN & TOSTADOR',
        val: stats.topOrigin?.name || 'Especialidad',
        sub: `${stats.topRoaster?.name || 'Cava personal'} · ${stats.brewTimeHuman || '0 min'}`
      }
    ];

    const gap = 22;
    const tileW = (CW - gap) / 2;
    const tileH = 186;
    const startY = 788;
    tiles.forEach((tile, i) => {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const tx = M + col * (tileW + gap);
      const ty = startY + row * (tileH + gap);

      ctx.fillStyle = SURFACE;
      rrPath(tx, ty, tileW, tileH, 24);
      ctx.fill();
      ctx.strokeStyle = palette.border;
      ctx.lineWidth = 2;
      rrPath(tx, ty, tileW, tileH, 24);
      ctx.stroke();

      ctx.fillStyle = AQUA;
      ctx.font = `700 19px ${MONO}`;
      ctx.fillText(tile.label, tx + 26, ty + 42);

      drawFitLine(String(tile.val), tx + 26, ty + 114, tileW - 52, 48, 800, MONO, INK);
      drawFitLine(String(tile.sub), tx + 26, ty + 156, tileW - 52, 23, 500, SANS, MUTED);
    });

    // Best cup spotlight box with 4 architectural corner crop marks (y = 1206..1422)
    const bestY = 1206;
    const bestH = 216;
    ctx.fillStyle = palette.highlightBg;
    rrPath(M, bestY, CW, bestH, 24);
    ctx.fill();
    ctx.strokeStyle = palette.highlightBorder;
    ctx.lineWidth = 2;
    rrPath(M, bestY, CW, bestH, 24);
    ctx.stroke();

    // 4 Museum corner crop marks
    const cm = 18;
    ctx.strokeStyle = AQUA;
    ctx.lineWidth = 3;
    [
      [M + 14, bestY + 14, 1, 1],
      [W - M - 14, bestY + 14, -1, 1],
      [M + 14, bestY + bestH - 14, 1, -1],
      [W - M - 14, bestY + bestH - 14, -1, -1]
    ].forEach(([cx, cy, dx, dy]) => {
      ctx.beginPath();
      ctx.moveTo(cx + dx * cm, cy);
      ctx.lineTo(cx, cy);
      ctx.lineTo(cx, cy + dy * cm);
      ctx.stroke();
    });

    ctx.fillStyle = AQUA;
    ctx.font = `700 20px ${MONO}`;
    ctx.fillText('★ CUMBRE DEL AÑO · RECETA OFICIAL', M + 36, bestY + 48);
    const bestName = stats.bestCup?.name || 'Cosecha de Especialidad';
    drawFitLine(bestName, M + 36, bestY + 114, CW - 72, 48, 700, DISPLAY, INK);
    const bestMeta = [
      stats.bestCup?.origin,
      stats.bestCup?.roaster,
      stats.bestCup?.method,
      stats.bestCup?.rating ? `${stats.bestCup.rating}/5` : '',
      stats.bestCup?.sca ? `SCA ${stats.bestCup.sca}` : ''
    ].filter(Boolean).join(' · ');
    drawFitLine(bestMeta || 'Calibración perfecta', M + 36, bestY + 170, CW - 72, 26, 500, MONO, MUTED);

    // Optional sensory DNA note pills above footer (y = 1456..1508)
    const topNotes = Array.isArray(stats.topFlavorNotes) ? stats.topFlavorNotes.slice(0, 3) : [];
    if (topNotes.length > 0) {
      let pillX = M;
      const pillY = 1456;
      ctx.font = `700 21px ${SANS}`;
      for (const note of topNotes) {
        const label = String(note).slice(0, 18);
        const tw = Math.min(300, Math.max(120, ctx.measureText(label).width + 44));
        if (pillX + tw > W - M) break;
        ctx.fillStyle = SURFACE;
        rrPath(pillX, pillY, tw, 50, 25);
        ctx.fill();
        ctx.strokeStyle = palette.border;
        ctx.lineWidth = 2;
        rrPath(pillX, pillY, tw, 50, 25);
        ctx.stroke();
        ctx.fillStyle = AQUA;
        ctx.textBaseline = 'middle';
        ctx.fillText(label, pillX + 22, pillY + 26);
        ctx.textBaseline = 'alphabetic';
        pillX += tw + 14;
      }
    }

    // Editorial Footer (zero raw hex string!)
    const footY = 1605;
    ctx.fillStyle = palette.border;
    ctx.fillRect(M, footY - 46, CW, 2);
    ctx.fillStyle = CEREZA;
    ctx.beginPath();
    ctx.arc(M + 22, footY + 2, 20, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = INK;
    ctx.font = `700 27px ${DISPLAY}`;
    ctx.fillText('BeanTag · Bitácora de Café', M + 58, footY + 11);
    ctx.textAlign = 'right';
    ctx.fillStyle = MUTED;
    ctx.font = `600 22px ${MONO}`;
    ctx.fillText(stats.passportCode || `WRAPPED ${stats.targetYear || 2026}`, W - M, footY + 11);
    ctx.textAlign = 'left';

    return canvas.toDataURL('image/png', 1.0);
  } finally {
    releaseCanvas(canvas);
  }
}

export async function generateRitualShareCardImage(ritual = {}, themeId = 'aqua27') {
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
      while (s > 18) {
        ctx.font = `${weight} ${s}px ${family}`;
        if (ctx.measureText(text).width <= maxW) break;
        s -= 2;
      }
      ctx.fillStyle = color;
      ctx.fillText(text, x, y);
    };

    ctx.fillStyle = BG;
    ctx.fillRect(0, 0, W, H);

    const glow = ctx.createRadialGradient(W * 0.5, 340, 30, W * 0.5, 340, 740);
    glow.addColorStop(0, palette.glow);
    glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H);

    const streakDays = Number(ritual.currentStreakDays) || 0;
    const weekActive = Number(ritual.weekActiveCount) || 0;
    const base = (typeof import.meta !== 'undefined' && import.meta.env?.BASE_URL) || '/beantag/';
    const companion = getActiveCompanion();
    const tagoSprite = (await loadImageSafe(`${base}mascot/${companion.imageFile}`))
      || (await loadImageSafe(`${base}mascot/tago-${streakDays > 0 ? 'streak' : 'happy'}.webp`));

    // Active companion sprite centered at top (x=540, y=310), with crisp Canvas2D fallback
    ctx.save();
    ctx.translate(540, 310);
    ctx.fillStyle = palette.highlightBg;
    ctx.beginPath();
    ctx.arc(0, 0, 126, 0, Math.PI * 2);
    ctx.fill();

    if (tagoSprite) {
      ctx.drawImage(tagoSprite, -108, -108, 216, 216);
    } else {
      // Soft ground contact shadow
      ctx.fillStyle = 'rgba(12, 31, 34, 0.22)';
      ctx.beginPath();
      ctx.ellipse(0, 88, 50, 9, 0, 0, Math.PI * 2);
      ctx.fill();

      // Two green botanical sprout leaves
      ctx.fillStyle = '#388940';
      ctx.beginPath();
      ctx.moveTo(-4, -64);
      ctx.bezierCurveTo(-18, -86, -42, -90, -48, -80);
      ctx.bezierCurveTo(-40, -64, -20, -60, -4, -64);
      ctx.fill();

      ctx.fillStyle = '#52B85D';
      ctx.beginPath();
      ctx.moveTo(2, -64);
      ctx.bezierCurveTo(10, -90, 34, -96, 48, -84);
      ctx.bezierCurveTo(42, -66, 20, -60, 2, -64);
      ctx.fill();

      // Upright chubby pear coffee bean
      const beanGrad = ctx.createRadialGradient(-24, -26, 12, 0, 10, 92);
      beanGrad.addColorStop(0, '#E87358');
      beanGrad.addColorStop(0.55, CEREZA);
      beanGrad.addColorStop(1, '#7D2212');
      ctx.fillStyle = beanGrad;
      ctx.beginPath();
      ctx.moveTo(0, -68);
      ctx.bezierCurveTo(38, -68, 66, -34, 68, 12);
      ctx.bezierCurveTo(70, 58, 42, 80, 0, 80);
      ctx.bezierCurveTo(-42, 80, -70, 58, -68, 12);
      ctx.bezierCurveTo(-66, -34, -38, -68, 0, -68);
      ctx.fill();

      // Aqua Splash 2027 rim light on right edge
      ctx.strokeStyle = '#85CED1';
      ctx.lineWidth = 6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(46, -44);
      ctx.bezierCurveTo(62, -24, 66, 4, 60, 34);
      ctx.bezierCurveTo(56, 54, 42, 68, 24, 74);
      ctx.stroke();

      // Rosy cheeks
      ctx.fillStyle = 'rgba(255, 159, 148, 0.65)';
      ctx.beginPath();
      ctx.ellipse(-38, 14, 11, 7, 0, 0, Math.PI * 2);
      ctx.ellipse(38, 14, 11, 7, 0, 0, Math.PI * 2);
      ctx.fill();

      // Glossy eyes & happy warm smile
      ctx.fillStyle = '#FFF9F7';
      ctx.beginPath();
      ctx.arc(-21, -6, 11.5, 0, Math.PI * 2);
      ctx.arc(21, -6, 11.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#180D0B';
      ctx.beginPath();
      ctx.arc(-19, -5.5, 6.2, 0, Math.PI * 2);
      ctx.arc(23, -5.5, 6.2, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(-22, -8.5, 2.5, 0, Math.PI * 2);
      ctx.arc(20, -8.5, 2.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#FFF9F7';
      ctx.lineWidth = 6.5;
      ctx.beginPath();
      ctx.moveTo(-13, 18);
      ctx.quadraticCurveTo(0, 29, 13, 18);
      ctx.stroke();
    }
    ctx.restore();

    // Title
    ctx.textAlign = 'center';
    ctx.fillStyle = AQUA;
    ctx.font = `700 24px ${MONO}`;
    ctx.fillText('BEANTAG · MI RITUAL DE CAFÉ', W / 2, 505);

    const heroValue = streakDays > 0
      ? `${streakDays} ${streakDays === 1 ? 'día en ritmo' : 'días en ritmo'}`
      : `${weekActive} de 7 días esta semana`;
    drawFitLine(heroValue, W / 2, 598, CW, 76, 800, DISPLAY, INK);

    const subMsg = String(ritual.ritualMessage || 'Cada taza suma, a tu propio ritmo.');
    drawFitLine(subMsg, W / 2, 658, CW, 30, 500, SANS, MUTED);
    ctx.textAlign = 'left';

    // Weekly Rhythm Strip L - D (y = 728..964)
    const weekY = 728;
    const weekH = 236;
    ctx.fillStyle = SURFACE;
    rrPath(M, weekY, CW, weekH, 28);
    ctx.fill();
    ctx.strokeStyle = palette.border;
    ctx.lineWidth = 2;
    rrPath(M, weekY, CW, weekH, 28);
    ctx.stroke();

    ctx.fillStyle = AQUA;
    ctx.font = `700 21px ${MONO}`;
    ctx.fillText('RITMO DE LA SEMANA', M + 36, weekY + 46);

    const days = Array.isArray(ritual.activeDaysThisWeek) && ritual.activeDaysThisWeek.length === 7
      ? ritual.activeDaysThisWeek
      : ['L', 'M', 'X', 'J', 'V', 'S', 'D'].map((label) => ({ label, count: 0, isToday: false }));

    const stepX = (CW - 72) / 7;
    days.forEach((d, idx) => {
      const cx = M + 36 + stepX * idx + stepX / 2;
      const cy = weekY + 136;
      const active = Number(d.count) > 0;
      ctx.beginPath();
      ctx.arc(cx, cy, 36, 0, Math.PI * 2);
      ctx.fillStyle = active ? AQUA : BG;
      ctx.fill();
      ctx.strokeStyle = d.isToday ? CEREZA : palette.border;
      ctx.lineWidth = d.isToday ? 4 : 2;
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = active ? palette.accentInk : MUTED;
      ctx.font = `800 26px ${MONO}`;
      ctx.fillText(String(d.label || ''), cx, cy + 2);
    });
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';

    // 3 Stat Tiles (y = 1004..1450)
    const totalMonth = Number(ritual.monthBrews) || Number(ritual.totalBrews) || 0;
    const tiles = [
      { label: 'TAZAS ESTE MES', val: String(totalMonth), sub: `${Number(ritual.totalBrews) || totalMonth} preparaciones totales` },
      { label: 'MÉTODO FAVORITO', val: String(ritual.favoriteMethod || 'Filtro'), sub: Number(ritual.uniqueMethods) > 1 ? `${ritual.uniqueMethods} métodos explorados` : '1 método explorado' },
      { label: 'CAFÉ FAVORITO', val: String(ritual.favoriteCoffee || 'Especialidad'), sub: 'Tu sabor de referencia' }
    ];

    tiles.forEach((tile, i) => {
      const ty = 1004 + i * 168;
      ctx.fillStyle = SURFACE;
      rrPath(M, ty, CW, 146, 24);
      ctx.fill();
      ctx.strokeStyle = palette.border;
      ctx.lineWidth = 2;
      rrPath(M, ty, CW, 146, 24);
      ctx.stroke();

      ctx.fillStyle = AQUA;
      ctx.font = `700 19px ${MONO}`;
      ctx.fillText(tile.label, M + 32, ty + 42);
      drawFitLine(tile.val, M + 32, ty + 96, CW - 64, 42, 800, DISPLAY, INK);
      drawFitLine(tile.sub, M + 32, ty + 128, CW - 64, 21, 500, SANS, MUTED);
    });

    // Editorial Footer
    const domain = (typeof import.meta !== 'undefined' && import.meta.env?.VITE_PUBLIC_SHARE_DOMAIN) || 'beantag.app';
    const footY = 1605;
    ctx.fillStyle = palette.border;
    ctx.fillRect(M, footY - 46, CW, 2);
    ctx.fillStyle = CEREZA;
    ctx.beginPath();
    ctx.arc(M + 22, footY + 2, 20, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = INK;
    ctx.font = `700 27px ${DISPLAY}`;
    ctx.fillText('BeanTag · Ritual de Café', M + 58, footY + 11);
    ctx.textAlign = 'right';
    ctx.fillStyle = MUTED;
    ctx.font = `600 22px ${MONO}`;
    ctx.fillText(domain, W - M, footY + 11);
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
