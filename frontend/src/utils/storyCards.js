/**
 * BeanTag story cards — Instagram 9:16, drawn natively at 1080×1920.
 *
 * Shared layout rules (every style):
 *  - Safe zone: nothing essential above y=250 (profile bar) or below y=1580 (reply bar).
 *  - Side margin 96 px, 8 px rhythm, gaps of 16/24/32/40/48.
 *  - Type floor on a 1080 px image (≈ 0.36 pt per px on a phone):
 *      labels 30 px (≈11 pt), body 40 px (≈14 pt), values 40–52 px, titles 56+ px.
 *  - Never an ellipsis: text wraps first, then shrinks to the floor.
 *  - Vertical budget: each style is measured first (nothing drawn) at decreasing
 *    density levels; the first level that fits its frame is the one drawn.
 *
 * Styles: kissa (Kissa), etiqueta (Etiqueta), origen (Origen), stretch (Tipográfica), zine (Collage),
 *         aqua27 (Aqua 27), sabor (Sabor), proporcion (Proporción), prensa (Prensa).
 */
import { noteFields, paintPress, paintProportion, PRENSA, PROPORCION } from './cards2027';

export const STORY_STYLES = ['stretch', 'zine', 'etiqueta', 'origen', 'kissa', 'aqua27', 'sabor', 'proporcion', 'prensa'];

const W = 1080;
const H = 1920;
const M = 96;              // side margin
const CW = W - 2 * M;      // content width: 888
const FOOT_Y = 1540;       // footer baseline (inside the safe zone)
const LABEL = 30;
const BODY = 40;
const VALUE_MIN = 40;

const SANS = '"Inter", -apple-system, "Helvetica Neue", Arial, sans-serif';
const DISPLAY = '"Bricolage Grotesque", "Inter", Arial, sans-serif';
const MONO = '"JetBrains Mono", "SF Mono", Menlo, monospace';
const SERIF = '"Playfair Display", Georgia, serif';
const HAND = '"Caveat", "Bradley Hand", "Segoe Print", cursive';

const CEREZA = '#C23B22';
const ROAST = { claro: '#C98A3E', medio: '#8E5226', oscuro: '#4B2A1A' };

// Density levels tried in order: k scales titles and values (floors still apply)
// extra=false hides secondary lines (roaster in subtitles, variety and SCA inside the Lata badge)
const LEVELS = [
  { k: 1, note: true, tags: 3, extra: true },
  { k: 0.88, note: true, tags: 3, extra: true },
  { k: 0.78, note: false, tags: 3, extra: true },
  { k: 0.7, note: false, tags: 2, extra: false },
  { k: 0.62, note: false, tags: 2, extra: false },
  { k: 0.55, note: false, tags: 0, extra: false }
];

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
function font(ctx, weight, size, family, style = '') {
  ctx.font = `${style ? style + ' ' : ''}${weight} ${Math.round(size)}px ${family}`;
}

function spaced(ctx, px) {
  try { ctx.letterSpacing = `${px}px`; } catch (e) { /* older browsers */ }
}

function rr(ctx, x, y, w, h, r) {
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
}

function wrap(ctx, text, maxW) {
  const safeMaxW = Math.max(40, maxW);
  const words = String(text || '').trim().split(/[ \t\n]+/).filter(Boolean);
  const out = [];
  let cur = '';
  words.forEach((w) => {
    const cand = cur ? `${cur} ${w}` : w;
    if (!cur || ctx.measureText(cand).width <= safeMaxW) cur = cand;
    else { out.push(cur); cur = w; }
    // a single word wider than the column is split rather than allowed to overflow
    while (ctx.measureText(cur).width > safeMaxW && cur.length > 1) {
      let i = cur.length - 1;
      while (i > 1 && ctx.measureText(cur.slice(0, i)).width > safeMaxW) i--;
      out.push(cur.slice(0, i));
      cur = cur.slice(i);
    }
  });
  if (cur) out.push(cur);
  return out;
}

/**
 * Largest size in [min, max] where the text wraps into <= maxLines, every line fits maxW
 * and the block fits maxH. At the floor it keeps wrapping (never cuts). ok=false if it overflowed.
 */
function fit(ctx, text, { maxW, maxLines = 2, maxH = Infinity, max, min, weight, family, style = '', lh = 1.15, upper = false }) {
  const safeMaxW = Math.max(40, maxW);
  const str = upper ? String(text || '').toUpperCase() : String(text || '');
  // Shrink before splitting a word: only the floor size may break one
  const words = str.split(/[ \t\n]+/).filter(Boolean);
  max = Math.max(min, Math.round(max));
  for (let s = max; s >= min; s -= 2) {
    font(ctx, weight, s, family, style);
    const ls = wrap(ctx, str, safeMaxW);
    if (words.every((w) => ctx.measureText(w).width <= safeMaxW) && ls.length <= maxLines && ls.every((l) => ctx.measureText(l).width <= safeMaxW) && ls.length * s * lh <= maxH) {
      return { size: s, lines: ls, lineH: Math.round(s * lh), height: Math.round(ls.length * s * lh), ok: true };
    }
  }
  font(ctx, weight, min, family, style);
  const ls = wrap(ctx, str, safeMaxW);
  return { size: min, lines: ls, lineH: Math.round(min * lh), height: Math.round(ls.length * min * lh), ok: false };
}

// Draws a fitted block with its first baseline at y + size*0.82. Returns the block height.
function draw(ctx, f, x, y, align = 'left') {
  ctx.textAlign = align;
  f.lines.forEach((l, i) => ctx.fillText(l, x, y + Math.round(f.size * 0.82) + i * f.lineH));
  ctx.textAlign = 'left';
  return f.height;
}

function label(ctx, text, x, y, color, align = 'left', track = 2) {
  ctx.fillStyle = color;
  font(ctx, 500, LABEL, MONO);
  spaced(ctx, track);
  ctx.textAlign = align;
  ctx.fillText(String(text).toUpperCase(), x, y + 24);
  ctx.textAlign = 'left';
  spaced(ctx, 0);
  return LABEL;
}

function seeded(str) {
  let h = 2166136261;
  const s = String(str || 'beantag');
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  let seed = h >>> 0;
  return () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
}

const first = (v) => String(v || '').split(/[,/]/)[0].trim();
const cap = (t) => { const s = String(t || '').trim(); return s ? s.charAt(0).toUpperCase() + s.slice(1).toLowerCase() : ''; };
const placeOf = (d) => [first(d.origin), d.process].filter(Boolean).join(' · ');

function roastOf(d) {
  const r = String(d.roastLevel || '').toLowerCase();
  if (/oscuro|dark/.test(r)) return { word: 'Oscuro', color: ROAST.oscuro, ink: '#FFFFFF' };
  if (/claro|light/.test(r)) return { word: 'Claro', color: ROAST.claro, ink: '#1F1206' };
  return { word: 'Medio', color: ROAST.medio, ink: '#FFFFFF' };
}

function cellsOf(d, inc) {
  if (inc) {
    return [
      { k: 'Método', v: d.method || '—' },
      { k: 'Dosis', v: d.coffeeG && d.waterG ? `${d.coffeeG} g → ${d.waterG} g` : `1:${d.ratio}` },
      { k: 'Molienda', v: d.grinderName ? `${d.grinderName} · ${d.grind}` : d.grind },
      { k: 'Agua · tiempo', v: `${d.temp} · ${d.time}` }
    ];
  }
  return [
    { k: 'Origen', v: first(d.origin) || '—' },
    { k: 'Proceso', v: d.process || '—' },
    { k: 'Variedad', v: first(d.variety) || '—' },
    { k: 'Altitud', v: d.altitude || '—' }
  ];
}

/**
 * 2×2 grid of label/value cells. Both cells of a row share one value size so baselines align.
 * Returns the height used (also when drawing into the measuring context).
 */
function grid(ctx, cells, x, y, w, c) {
  const gap = c.gap || 40;
  const colW = Math.floor((w - gap) / 2);
  const family = c.family || SANS;
  const weight = c.weight || 600;
  const vmax = Math.max(VALUE_MIN, c.value || 52);
  let yy = y;
  for (let r = 0; r < 2; r++) {
    const row = cells.slice(r * 2, r * 2 + 2);
    if (!row.length) break;
    const fits = row.map((cell) => fit(ctx, cell.v, { maxW: colW, maxLines: 2, max: vmax, min: VALUE_MIN, weight, family, lh: 1.12 }));
    const size = Math.min(...fits.map((f) => f.size));
    const sized = row.map((cell) => fit(ctx, cell.v, { maxW: colW, maxLines: 9, max: size, min: size, weight, family, lh: 1.12 }));
    const valH = Math.max(...sized.map((f) => f.height));
    row.forEach((cell, i) => {
      const cx = x + i * (colW + gap);
      label(ctx, cell.k, cx, yy, c.label, 'left', 1.5);
      ctx.fillStyle = c.ink;
      font(ctx, weight, size, family);
      draw(ctx, sized[i], cx, yy + LABEL + 14);
    });
    yy += LABEL + 14 + valH;
    if (r === 0 && cells.length > 2) {
      if (c.rule) { ctx.fillStyle = c.rule; ctx.fillRect(x, yy + 22, w, 2); }
      yy += 48;
    }
  }
  return yy - y;
}

// Pills that wrap onto more rows. Stops before exceeding c.maxY (if provided). Returns the height used.
function pills(ctx, items, x, y, maxW, c) {
  const size = c.size || 36;
  const padX = 24;
  const h = Math.round(size * 1.9);
  const maxY = c.maxY ?? Infinity;
  let cx = x;
  let cy = y;
  let bottom = y;
  font(ctx, c.weight || 500, size, c.family || SANS);
  for (const raw of items) {
    let t = String(raw || '');
    let w = Math.ceil(ctx.measureText(t).width) + padX * 2;
    if (w > maxW) {
      while (t.length > 1 && Math.ceil(ctx.measureText(`${t}…`).width) + padX * 2 > maxW) {
        t = t.slice(0, -1);
      }
      t = `${t.trimEnd()}…`;
      w = Math.min(maxW, Math.ceil(ctx.measureText(t).width) + padX * 2);
    }
    if (cx > x && cx + w > x + maxW) { cx = x; cy += h + 12; }
    if (cy + h > maxY) break;
    ctx.fillStyle = c.bg;
    rr(ctx, cx, cy, w, h, h / 2);
    ctx.fill();
    ctx.fillStyle = c.ink;
    ctx.fillText(t, cx + padX, cy + Math.round(h / 2 + size * 0.36));
    bottom = cy + h;
    cx += w + 12;
  }
  return bottom > y ? bottom - y : 0;
}

/** The BeanTag mark: a coffee bean with a hang-tag punch. size = box in px. */
export function drawMark(ctx, cx, cy, size, fill, cut, hole = true) {
  const s = size / 100;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate((-28 * Math.PI) / 180);
  ctx.scale(s, s);
  ctx.translate(-50, -50);
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.ellipse(50, 52, 29, 40, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = cut;
  ctx.lineWidth = size < 48 ? 8 : 6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(50, 31);
  ctx.bezierCurveTo(40, 45, 60, 58, 50, 72);
  ctx.bezierCurveTo(46, 78, 47, 84, 50, 88);
  ctx.stroke();
  if (hole) {
    ctx.fillStyle = cut;
    ctx.beginPath();
    ctx.arc(50, 21, 4.8, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

// Footer: mark + wordmark left, optional label right. Baseline at y.
function footer(ctx, y, c, right) {
  drawMark(ctx, M + 26, y - 14, 60, c.markFill, c.markCut);
  ctx.fillStyle = c.ink;
  font(ctx, 700, 40, DISPLAY);
  spaced(ctx, -1);
  ctx.fillText('beantag', M + 66, y);
  spaced(ctx, 0);
  if (right) {
    ctx.fillStyle = c.muted || c.ink;
    font(ctx, 500, LABEL, MONO);
    spaced(ctx, 1.5);
    ctx.textAlign = 'right';
    ctx.fillText(String(right).toUpperCase(), W - M, y);
    ctx.textAlign = 'left';
    spaced(ctx, 0);
  }
}

function dateLabel() {
  const d = new Date();
  return `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getFullYear()).slice(2)}`;
}

/** A context that measures text exactly like the real one but draws nothing. */
function measuring(ctx) {
  const noop = () => {};
  const dummyGrad = () => ({ addColorStop: noop });
  return new Proxy(ctx, {
    get(target, prop) {
      if (prop === 'measureText') return target.measureText.bind(target);
      if (prop === 'createRadialGradient' || prop === 'createLinearGradient') return dummyGrad;
      const v = target[prop];
      return typeof v === 'function' ? noop : v;
    },
    set(target, prop, value) {
      if (prop === 'font' || prop === 'letterSpacing') target[prop] = value;
      return true;
    }
  });
}

// ---------------------------------------------------------------------------
// 1. Tipográfica (stretch): type is the image
// ---------------------------------------------------------------------------
function drawStretch(ctx, d, inc, lv) {
  const BG = '#F0EEE9', INK = '#111111', MUTED = '#4A4740', ACCENT = '#2440E6';
  ctx.fillStyle = BG;
  ctx.fillRect(0, 0, W, H);
  let y = 290;

  const top = [d.roaster, first(d.origin)].filter(Boolean).join(' — ') || 'Café de especialidad';
  spaced(ctx, 2);
  const topF = fit(ctx, top, { maxW: d.sca ? CW - 260 : CW, maxLines: 2, max: LABEL, min: LABEL, weight: 500, family: MONO, lh: 1.3, upper: true });
  ctx.fillStyle = MUTED; draw(ctx, topF, M, y); spaced(ctx, 0);
  if (d.sca) label(ctx, `SCA ${d.sca}`, W - M, y, ACCENT, 'right');
  y += topF.height + 40;

  // Stretched display title: drawn at size s, scaled 1.5× vertically
  const SY = 1.5;
  const t = fit(ctx, d.name, { maxW: CW, maxLines: 4, maxH: (520 * lv.k) / SY, max: 190 * lv.k, min: 56, weight: 900, family: SANS, lh: 0.92, upper: true });
  ctx.save();
  ctx.translate(M, y);
  ctx.scale(1, SY);
  font(ctx, 900, t.size, SANS);
  spaced(ctx, -2);
  t.lines.forEach((l, i) => {
    ctx.fillStyle = i === t.lines.length - 1 && t.lines.length > 1 ? ACCENT : INK;
    ctx.fillText(l, 0, Math.round(t.size * 0.8) + i * t.lineH);
  });
  spaced(ctx, 0);
  ctx.restore();
  y += Math.round(t.height * SY) + 40;

  const place = placeOf(d);
  if (place) {
    ctx.fillStyle = MUTED;
    const pf = fit(ctx, place, { maxW: CW, maxLines: 2, max: BODY, min: BODY, weight: 400, family: SANS, lh: 1.3 });
    font(ctx, 400, BODY, SANS);
    y += draw(ctx, pf, M, y) + 40;
  }

  ctx.fillStyle = INK; ctx.fillRect(M, y, CW, 4); y += 40;
  y += grid(ctx, cellsOf(d, inc), M, y, CW, { label: MUTED, ink: INK, value: 52 * lv.k, rule: 'rgba(17,17,17,0.18)' }) + 40;
  ctx.fillStyle = INK; ctx.fillRect(M, y, CW, 2); y += 40;

  const tags = (d.tags || []).map(cap).filter(Boolean).slice(0, lv.tags);
  if (tags.length) {
    // first note in accent, the rest in ink: color changes between words, never inside one
    font(ctx, 600, 48, SANS);
    let x = M;
    tags.forEach((tg, i) => {
      let s = (i ? ' / ' : '') + tg;
      let w = ctx.measureText(s).width;
      if (x > M && x + w > W - M) { x = M; y += 60; }
      if (w > CW) {
        while (s.length > 1 && ctx.measureText(`${s}…`).width > CW) s = s.slice(0, -1);
        s = `${s.trimEnd()}…`;
        w = ctx.measureText(s).width;
      }
      ctx.fillStyle = i === 0 ? ACCENT : INK;
      ctx.fillText(s, x, y + 40);
      x += w;
    });
    y += 72;
  }
  if (inc && d.note && lv.note) {
    ctx.fillStyle = MUTED;
    const nf = fit(ctx, `“${d.note}”`, { maxW: CW, maxLines: 2, max: BODY, min: BODY, weight: 400, family: SANS, style: 'italic', lh: 1.3 });
    font(ctx, 400, BODY, SANS, 'italic');
    y += draw(ctx, nf, M, y + 8) + 8;
  }

  footer(ctx, FOOT_Y, { ink: INK, muted: MUTED, markFill: CEREZA, markCut: BG }, inc ? d.extractionLabel || dateLabel() : d.roastLevel);
  return { fits: t.ok && y <= FOOT_Y - 72 };
}

// ---------------------------------------------------------------------------
// 2. Collage (zine): paper, tape, stamp, handwriting
// ---------------------------------------------------------------------------
function paper(ctx, x, y, w, h, rot, fill) {
  ctx.save();
  ctx.translate(x + w / 2, y + h / 2);
  ctx.rotate((rot * Math.PI) / 180);
  ctx.shadowColor = 'rgba(40,30,15,0.22)';
  ctx.shadowBlur = 30;
  ctx.shadowOffsetY = 14;
  ctx.fillStyle = fill;
  rr(ctx, -w / 2, -h / 2, w, h, 6);
  ctx.fill();
  ctx.restore();
}

function tape(ctx, cx, cy, w, rot) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate((rot * Math.PI) / 180);
  ctx.fillStyle = 'rgba(246,214,110,0.78)';
  ctx.fillRect(-w / 2, -22, w, 44);
  ctx.restore();
}

function chip(ctx, text, x, y, bg, ink) {
  font(ctx, 500, LABEL, MONO);
  spaced(ctx, 1.5);
  const w = ctx.measureText(text).width + 32;
  ctx.fillStyle = bg; ctx.fillRect(x, y, w, 48);
  ctx.fillStyle = ink; ctx.fillText(text, x + 16, y + 35);
  spaced(ctx, 0);
  return 48;
}

function drawZine(ctx, d, inc, lv) {
  const BG = '#E9E2D3', INK = '#1E1B16', MUTED = '#4F4A42', RED = '#B3261E';
  ctx.fillStyle = BG;
  ctx.fillRect(0, 0, W, H);
  const rnd = seeded(d.name);
  ctx.fillStyle = 'rgba(80,60,30,0.07)';
  for (let i = 0; i < 900; i++) ctx.fillRect(rnd() * W, rnd() * H, 2 + rnd() * 2, 2 + rnd() * 2);

  // Paper 1: the coffee
  const pX = 80, pW = 920, inX = pX + 56, stampW = d.sca ? 190 : 0;
  const t = fit(ctx, d.name, { maxW: pW - 112 - stampW, maxLines: 4, maxH: 340 * lv.k, max: 120 * lv.k, min: 60, weight: 700, family: SERIF, lh: 1.05 });
  const sub = [placeOf(d), d.roaster && lv.extra ? `Tostado por ${d.roaster}` : ''].filter(Boolean).join(' · ');
  const sf = sub ? fit(ctx, sub, { maxW: pW - 112, maxLines: lv.extra ? 3 : 2, max: BODY, min: BODY, weight: 400, family: SANS, lh: 1.3 }) : null;
  const p1Y = 290;
  const p1H = 56 + 48 + 32 + t.height + (sf ? 24 + sf.height : 0) + 56;
  paper(ctx, pX, p1Y, pW, p1H, -1.4, '#FBF8F1');
  tape(ctx, pX + pW / 2, p1Y + 4, 220, -3);
  let y = p1Y + 56;
  y += chip(ctx, inc ? 'MI RECETA' : 'FICHA DEL LOTE', inX, y, INK, '#FBF8F1') + 32;
  ctx.fillStyle = INK; font(ctx, 700, t.size, SERIF);
  draw(ctx, t, inX, y);
  font(ctx, 700, t.size, SERIF);
  const lastW = ctx.measureText(t.lines[t.lines.length - 1] || '').width;
  ctx.fillStyle = 'rgba(232,90,120,0.28)';
  ctx.fillRect(inX, y + (t.lines.length - 1) * t.lineH + t.size * 0.62, lastW, t.size * 0.28);
  y += t.height;
  if (sf) { y += 24; ctx.fillStyle = MUTED; font(ctx, 400, BODY, SANS); draw(ctx, sf, inX, y); }
  if (d.sca) {
    const sx = pX + pW - 116, sy = p1Y + 132;
    ctx.save(); ctx.translate(sx, sy); ctx.rotate(0.18);
    ctx.strokeStyle = RED; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.arc(0, 0, 86, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(0, 0, 72, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = RED; ctx.textAlign = 'center';
    font(ctx, 500, LABEL, MONO); ctx.fillText('SCA', 0, -22);
    font(ctx, 800, 48, SANS); ctx.fillText(String(d.sca), 0, 30);
    ctx.textAlign = 'left'; ctx.restore();
  }

  // Paper 2: recipe / bean data (measured first, then drawn on its paper)
  const p2X = 116, p2W = 848, p2Y = p1Y + p1H + 48;
  const cells = cellsOf(d, inc);
  const gc = { label: MUTED, ink: INK, family: MONO, weight: 500, value: 46 * lv.k };
  const gH = grid(measuring(ctx), cells, p2X + 56, 0, p2W - 112, gc);
  const p2H = 48 + 48 + 32 + gH + 56;
  paper(ctx, p2X, p2Y, p2W, p2H, 1.2, '#FFFFFF');
  tape(ctx, p2X + 90, p2Y + 6, 160, -12);
  let y2 = p2Y + 48;
  y2 += chip(ctx, inc ? 'RECETA' : 'DATOS', p2X + 56, y2, INK, '#FFFFFF') + 32;
  grid(ctx, cells, p2X + 56, y2, p2W - 112, gc);
  let bottom = p2Y + p2H;

  // Sticky note in handwriting: tasting notes (+ the brewer's note)
  const tags = (d.tags || []).map((s) => String(s).toLowerCase()).filter(Boolean).slice(0, lv.tags);
  const lines = [tags.join(', '), inc && d.note && lv.note ? `“${d.note}”` : ''].filter(Boolean);
  if (lines.length) {
    const nW = 760, nX = W - M - nW + 24, nY = bottom - 40; // overlaps the recipe paper, like a real collage
    const parts = lines.map((p) => fit(ctx, p, { maxW: nW - 96, maxLines: 3, max: 56, min: 48, weight: 600, family: HAND, lh: 1.08 }));
    const nH = 48 + parts.reduce((a, f) => a + f.height, 0) + (parts.length - 1) * 16 + 40;
    ctx.save(); ctx.translate(nX + nW / 2, nY + nH / 2); ctx.rotate(0.03);
    ctx.shadowColor = 'rgba(40,30,15,0.2)'; ctx.shadowBlur = 24; ctx.shadowOffsetY = 10;
    ctx.fillStyle = '#FFE885'; ctx.fillRect(-nW / 2, -nH / 2, nW, nH);
    ctx.shadowColor = 'transparent';
    let ny = -nH / 2 + 48;
    ctx.fillStyle = '#2B2A8C';
    parts.forEach((f) => { font(ctx, 600, f.size, HAND); ny += draw(ctx, f, -nW / 2 + 48, ny) + 16; });
    ctx.restore();
    bottom = nY + nH;
  }

  footer(ctx, FOOT_Y, { ink: INK, muted: MUTED, markFill: CEREZA, markCut: BG }, `bitácora ${dateLabel()}`);
  return { fits: t.ok && bottom <= FOOT_Y - 70 };
}

// ---------------------------------------------------------------------------
// 4. Etiqueta: a hang tag on a roast-colored ground (the brand's own form)
// ---------------------------------------------------------------------------
function drawEtiqueta(ctx, d, inc, lv) {
  const roast = roastOf(d);
  const TAG = '#FBFAF8', INK = '#1B1411', MUTED = '#5C554D', LINE = '#E3DDD4';
  ctx.fillStyle = roast.color;
  ctx.fillRect(0, 0, W, H);

  const tx = 112, tw = W - 224, ty = 300, tb = 1500, cut = 120;
  ctx.strokeStyle = 'rgba(255,248,236,0.85)'; ctx.lineWidth = 5; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(470, 0); ctx.bezierCurveTo(500, 150, 560, 230, W / 2, 386); ctx.stroke();

  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.28)'; ctx.shadowBlur = 50; ctx.shadowOffsetY = 24;
  ctx.fillStyle = TAG;
  ctx.beginPath();
  ctx.moveTo(tx + cut, ty);
  ctx.lineTo(tx + tw - cut, ty);
  ctx.lineTo(tx + tw, ty + cut);
  ctx.lineTo(tx + tw, tb - 40);
  ctx.quadraticCurveTo(tx + tw, tb, tx + tw - 40, tb);
  ctx.lineTo(tx + 40, tb);
  ctx.quadraticCurveTo(tx, tb, tx, tb - 40);
  ctx.lineTo(tx, ty + cut);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = LINE; ctx.beginPath(); ctx.arc(W / 2, 386, 38, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = roast.color; ctx.beginPath(); ctx.arc(W / 2, 386, 24, 0, Math.PI * 2); ctx.fill();

  const x = tx + 72, w = tw - 144;
  let y = 470;
  drawMark(ctx, x + 22, y + 20, 52, CEREZA, TAG);
  ctx.fillStyle = INK; font(ctx, 700, 36, DISPLAY); spaced(ctx, -1); ctx.fillText('beantag', x + 58, y + 34); spaced(ctx, 0);
  font(ctx, 500, LABEL, SANS);
  const pw = ctx.measureText(roast.word).width + 76;
  ctx.fillStyle = '#EFEAE2'; rr(ctx, x + w - pw, y, pw, 52, 26); ctx.fill();
  ctx.fillStyle = roast.color; ctx.beginPath(); ctx.arc(x + w - pw + 30, y + 26, 10, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = INK; ctx.fillText(roast.word, x + w - pw + 50, y + 37);
  y += 52 + 56;

  const t = fit(ctx, d.name, { maxW: w, maxLines: 4, maxH: 300 * lv.k, max: 110 * lv.k, min: 56, weight: 700, family: DISPLAY, lh: 1.0 });
  ctx.fillStyle = INK; font(ctx, 700, t.size, DISPLAY); spaced(ctx, -2); draw(ctx, t, x, y); spaced(ctx, 0);
  y += t.height + 24;
  const place = placeOf(d);
  if (place) {
    ctx.fillStyle = MUTED;
    const pf = fit(ctx, place, { maxW: w, maxLines: 2, max: BODY, min: BODY, weight: 400, family: SANS, lh: 1.3 });
    font(ctx, 400, BODY, SANS);
    y += draw(ctx, pf, x, y);
  }
  y += 40;

  const dash = (yy) => { ctx.fillStyle = '#CFC8BE'; for (let i = x; i < x + w; i += 24) ctx.fillRect(i, yy, 12, 3); };
  dash(y); y += 36;

  // label / value rows like a garment tag
  const cells = cellsOf(d, inc);
  cells.forEach((c, i) => {
    label(ctx, c.k, x, y + 6, MUTED, 'left', 1.5);
    ctx.fillStyle = INK;
    const vf = fit(ctx, c.v, { maxW: w - 300, maxLines: 2, max: 44 * lv.k, min: VALUE_MIN, weight: 600, family: SANS, lh: 1.12 });
    font(ctx, 600, vf.size, SANS);
    draw(ctx, vf, x + w, y, 'right');
    y += Math.max(LABEL + 12, vf.height) + (i < cells.length - 1 ? 28 : 0);
  });
  y += 36; dash(y); y += 36;

  const safeBottom = tb - (d.sca ? 112 : 64);
  const tags = (d.tags || []).map(cap).filter(Boolean).slice(0, lv.tags);
  if (tags.length && y < safeBottom) {
    const ph = pills(ctx, tags, x, y, w, { bg: '#EFEAE2', ink: INK, size: 36, maxY: safeBottom });
    if (ph) y += ph + 32;
  }
  if (inc && d.note && lv.note && y < safeBottom) {
    ctx.fillStyle = MUTED;
    const nf = fit(ctx, `“${d.note}”`, { maxW: w, maxLines: 2, max: BODY, min: BODY, weight: 400, family: SANS, style: 'italic', lh: 1.3 });
    if (y + nf.height <= safeBottom) {
      font(ctx, 400, BODY, SANS, 'italic');
      y += draw(ctx, nf, x, y);
    }
  }
  if (d.sca) {
    ctx.fillStyle = MUTED; font(ctx, 500, LABEL, MONO); spaced(ctx, 1.5); ctx.textAlign = 'right';
    ctx.fillText(`SCA ${d.sca}`, x + w, tb - 56); ctx.textAlign = 'left'; spaced(ctx, 0);
  }
  return { fits: t.ok && y <= safeBottom };
}

// ---------------------------------------------------------------------------
// 5. Origen: contour lines from the farm's altitude
// ---------------------------------------------------------------------------
function drawOrigen(ctx, d, inc, lv) {
  const BG = '#EEE8DC', INK = '#1B1411', MUTED = '#5C554D', LINE = 'rgba(120,96,64,0.28)';
  ctx.fillStyle = BG;
  ctx.fillRect(0, 0, W, H);

  const rnd = seeded(`${d.name}${d.origin}`);
  const sx = 640 + rnd() * 220, sy = 560 + rnd() * 160;
  const phases = [rnd() * 6.28, rnd() * 6.28, rnd() * 6.28];
  ctx.strokeStyle = LINE; ctx.lineWidth = 2.4;
  for (let k = 0; k < 22; k++) {
    const base = 46 + k * 52;
    const amp = 10 + k * 5.5;
    ctx.beginPath();
    for (let a = 0; a <= 64; a++) {
      const th = (a / 64) * Math.PI * 2;
      const r = base + amp * (Math.sin(3 * th + phases[0]) * 0.5 + Math.sin(5 * th + phases[1]) * 0.3 + Math.sin(2 * th + phases[2]) * 0.4);
      const px = sx + Math.cos(th) * r * 1.15, py = sy + Math.sin(th) * r * 0.9;
      if (a === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath(); ctx.stroke();
  }
  ctx.fillStyle = 'rgba(194,59,34,0.18)'; ctx.beginPath(); ctx.arc(sx, sy, 34, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = CEREZA; ctx.beginPath(); ctx.arc(sx, sy, 15, 0, Math.PI * 2); ctx.fill();

  let y = 290;
  label(ctx, 'Origen', M, y, MUTED); y += LABEL + 16;
  const region = first(d.origin) || 'Café de especialidad';
  const rf = fit(ctx, region, { maxW: 620, maxLines: 2, maxH: 230 * lv.k, max: 104 * lv.k, min: 60, weight: 700, family: DISPLAY, lh: 1.0 });
  ctx.fillStyle = INK; font(ctx, 700, rf.size, DISPLAY); spaced(ctx, -2); y += draw(ctx, rf, M, y); spaced(ctx, 0);
  y += 48;

  // hero: the altitude number (data, not decoration)
  const alt = String(d.altitude || '').match(/\d[\d.,]*/);
  if (alt) {
    const hs = Math.round(220 * Math.max(0.75, lv.k));
    font(ctx, 800, hs, DISPLAY); spaced(ctx, -8);
    ctx.fillStyle = INK; ctx.fillText(alt[0], M - 8, y + Math.round(hs * 0.86));
    const aw = ctx.measureText(alt[0]).width; spaced(ctx, 0);
    ctx.fillStyle = MUTED; font(ctx, 500, BODY, SANS); ctx.fillText('msnm', M + aw + 20, y + Math.round(hs * 0.84));
    y += hs + 40;
  }

  const cells = inc ? cellsOf(d, true) : [
    { k: 'Proceso', v: d.process || '—' },
    { k: 'Variedad', v: first(d.variety) || '—' },
    { k: 'Tueste', v: roastOf(d).word },
    { k: 'Tostador', v: d.roaster || '—' }
  ];
  const nf = fit(ctx, d.name, { maxW: CW - 48, maxLines: 3, max: 64 * lv.k, min: 48, weight: 700, family: SANS, lh: 1.08 });
  const gc = { label: MUTED, ink: INK, value: 46 * lv.k, rule: 'rgba(27,20,17,0.12)' };
  const gH = grid(measuring(ctx), cells, M + 24, 0, CW - 48, gc);
  const tags = (d.tags || []).map(cap).filter(Boolean).slice(0, lv.tags);
  const tagsH = tags.length ? pills(measuring(ctx), tags, M + 24, 0, CW - 48, { bg: '#EFE9DF', ink: INK, size: 34 }) : 0;
  const panelH = 48 + nf.height + 40 + gH + (tagsH ? 40 + tagsH : 0) + 48;
  const py = Math.min(y, FOOT_Y - 96 - panelH);
  ctx.save(); ctx.shadowColor = 'rgba(60,40,20,0.16)'; ctx.shadowBlur = 40; ctx.shadowOffsetY = 16;
  ctx.fillStyle = 'rgba(251,250,248,0.94)'; rr(ctx, M - 24, py, CW + 48, panelH, 32); ctx.fill(); ctx.restore();
  let yy = py + 48;
  ctx.fillStyle = INK; font(ctx, 700, nf.size, SANS); yy += draw(ctx, nf, M + 24, yy) + 40;
  yy += grid(ctx, cells, M + 24, yy, CW - 48, gc);
  if (tagsH) { yy += 40; pills(ctx, tags, M + 24, yy, CW - 48, { bg: '#EFE9DF', ink: INK, size: 34 }); }

  footer(ctx, FOOT_Y, { ink: INK, muted: MUTED, markFill: CEREZA, markCut: BG }, d.sca ? `SCA ${d.sca}` : '');
  // fits when the panel did not have to climb over the altitude number
  return { fits: rf.ok && py >= y - 8 };
}

// ---------------------------------------------------------------------------
// 6. Kissa: Japanese night salon, gold hairline frame, Playfair Display + Mono
// ---------------------------------------------------------------------------
function drawKissa(ctx, d, inc, lv) {
  const BG = '#151210', INK = '#F6EFE7', MUTED = '#B5A89A', GOLD = '#E2A96F';
  const RULE = 'rgba(226,169,111,0.28)', CHIP_BG = 'rgba(226,169,111,0.14)';
  ctx.fillStyle = BG;
  ctx.fillRect(0, 0, W, H);

  // subtle warm lamp glow
  const glow = ctx.createRadialGradient(W * 0.85, 320, 20, W * 0.85, 320, 760);
  glow.addColorStop(0, 'rgba(226,169,111,0.16)');
  glow.addColorStop(1, 'rgba(226,169,111,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  // fine gold frame inside safe zone
  const fx = 56, fy = 260, fw = W - 112, fh = FOOT_Y + 36 - fy;
  ctx.strokeStyle = 'rgba(226,169,111,0.45)';
  ctx.lineWidth = 2;
  rr(ctx, fx, fy, fw, fh, 28);
  ctx.stroke();

  const safeBottom = FOOT_Y - 76;
  let y = 312;

  const top = [d.roaster, first(d.origin)].filter(Boolean).join(' · ') || 'Kissaten';
  spaced(ctx, 2);
  const topF = fit(ctx, top, { maxW: d.sca ? CW - 260 : CW, maxLines: 2, max: LABEL, min: LABEL, weight: 500, family: MONO, lh: 1.3, upper: true });
  ctx.fillStyle = MUTED; draw(ctx, topF, M, y); spaced(ctx, 0);
  if (d.sca) label(ctx, `SCA ${d.sca}`, W - M, y, GOLD, 'right');
  y += topF.height + 28;

  ctx.fillStyle = RULE; ctx.fillRect(M, y, CW, 2); y += 36;

  const tf = fit(ctx, d.name, { maxW: CW, maxLines: 4, maxH: 340 * lv.k, max: 112 * lv.k, min: 56, weight: 700, family: SERIF, lh: 1.04 });
  ctx.fillStyle = INK; font(ctx, 700, tf.size, SERIF);
  y += draw(ctx, tf, M, y) + 24;

  const place = placeOf(d);
  if (place) {
    ctx.fillStyle = MUTED;
    const pf = fit(ctx, place, { maxW: CW, maxLines: 2, max: BODY, min: BODY, weight: 500, family: MONO, lh: 1.3 });
    font(ctx, 500, BODY, MONO);
    y += draw(ctx, pf, M, y) + 32;
  } else {
    y += 12;
  }

  ctx.fillStyle = RULE; ctx.fillRect(M, y, CW, 2); y += 36;
  y += grid(ctx, cellsOf(d, inc), M, y, CW, { label: GOLD, ink: INK, family: MONO, weight: 600, value: 46 * lv.k, rule: RULE }) + 36;
  ctx.fillStyle = RULE; ctx.fillRect(M, y, CW, 2); y += 36;

  const tags = (d.tags || []).map(cap).filter(Boolean).slice(0, lv.tags);
  if (tags.length && y < safeBottom) {
    const ph = pills(ctx, tags, M, y, CW, { bg: CHIP_BG, ink: INK, size: 34, family: MONO, weight: 500, maxY: safeBottom });
    if (ph) y += ph + 28;
  }
  if (inc && d.note && lv.note && y < safeBottom) {
    ctx.fillStyle = MUTED;
    const nf = fit(ctx, `“${d.note}”`, { maxW: CW, maxLines: 2, max: BODY, min: BODY, weight: 400, family: SANS, style: 'italic', lh: 1.3 });
    if (y + nf.height <= safeBottom) {
      font(ctx, 400, BODY, SANS, 'italic');
      y += draw(ctx, nf, M, y);
    }
  }

  footer(ctx, FOOT_Y, { ink: INK, muted: MUTED, markFill: GOLD, markCut: BG }, inc ? d.extractionLabel || dateLabel() : `Tueste ${roastOf(d).word}`);
  return { fits: tf.ok && y <= safeBottom };
}

// ---------------------------------------------------------------------------
// 9. Aqua 27: Pantone 2027 (Aqua Splash #85CED1) on mineral porcelain paper
// ---------------------------------------------------------------------------
function drawAqua27(ctx, d, inc, lv) {
  const BG = '#EDF5F5', INK = '#0C1F22', MUTED = '#3B585C', ACCENT = '#0E6268';
  const PANTONE = '#85CED1', RULE = 'rgba(14,98,104,0.22)', CHIP_BG = '#D3ECEE';
  ctx.fillStyle = BG;
  ctx.fillRect(0, 0, W, H);

  const wash = ctx.createRadialGradient(W * 0.85, 420, 20, W * 0.85, 420, 760);
  wash.addColorStop(0, 'rgba(133,206,209,0.26)');
  wash.addColorStop(1, 'rgba(133,206,209,0)');
  ctx.fillStyle = wash;
  ctx.fillRect(0, 0, W, H);

  // Pantone 2027 pill band inside safe zone
  ctx.fillStyle = PANTONE;
  rr(ctx, M, 248, CW, 42, 21);
  ctx.fill();
  ctx.fillStyle = INK;
  font(ctx, 700, 22, MONO);
  spaced(ctx, 2);
  ctx.textBaseline = 'middle';
  ctx.fillText('AQUA SPLASH · EDICIÓN 2027', M + 22, 270);
  ctx.textBaseline = 'alphabetic';
  spaced(ctx, 0);

  const safeBottom = FOOT_Y - 76;
  let y = 324;

  const top = [d.roaster || 'Aqua 27', inc ? d.method : `Tueste ${roastOf(d).word}`].filter(Boolean).join(' · ');
  spaced(ctx, 1.5);
  const topF = fit(ctx, top, { maxW: d.sca ? CW - 260 : CW, maxLines: 2, max: LABEL, min: LABEL, weight: 500, family: MONO, lh: 1.3, upper: true });
  ctx.fillStyle = MUTED; draw(ctx, topF, M, y); spaced(ctx, 0);
  if (d.sca) label(ctx, `SCA ${d.sca}`, W - M, y, ACCENT, 'right');
  y += topF.height + 30;

  const tf = fit(ctx, d.name, { maxW: CW, maxLines: 4, maxH: 340 * lv.k, max: 112 * lv.k, min: 56, weight: 700, family: DISPLAY, lh: 1.0 });
  ctx.fillStyle = INK; font(ctx, 700, tf.size, DISPLAY); spaced(ctx, -2);
  y += draw(ctx, tf, M, y) + 22;
  spaced(ctx, 0);

  const place = placeOf(d);
  if (place) {
    ctx.fillStyle = MUTED;
    const pf = fit(ctx, place, { maxW: CW, maxLines: 2, max: BODY, min: BODY, weight: 400, family: SANS, lh: 1.3 });
    font(ctx, 400, BODY, SANS);
    y += draw(ctx, pf, M, y) + 32;
  } else {
    y += 12;
  }

  ctx.fillStyle = RULE; ctx.fillRect(M, y, CW, 2); y += 36;
  y += grid(ctx, cellsOf(d, inc), M, y, CW, { label: MUTED, ink: INK, family: MONO, weight: 600, value: 46 * lv.k, rule: RULE }) + 36;
  ctx.fillStyle = RULE; ctx.fillRect(M, y, CW, 2); y += 36;

  const tags = (d.tags || []).map(cap).filter(Boolean).slice(0, lv.tags);
  if (tags.length && y < safeBottom) {
    const ph = pills(ctx, tags, M, y, CW, { bg: CHIP_BG, ink: INK, size: 34, family: SANS, weight: 500, maxY: safeBottom });
    if (ph) y += ph + 28;
  }
  if (inc && d.note && lv.note && y < safeBottom) {
    ctx.fillStyle = MUTED;
    const nf = fit(ctx, `“${d.note}”`, { maxW: CW, maxLines: 2, max: BODY, min: BODY, weight: 400, family: SANS, style: 'italic', lh: 1.3 });
    if (y + nf.height <= safeBottom) {
      font(ctx, 400, BODY, SANS, 'italic');
      y += draw(ctx, nf, M, y);
    }
  }

  footer(ctx, FOOT_Y, { ink: INK, muted: MUTED, markFill: CEREZA, markCut: BG }, inc ? d.extractionLabel || dateLabel() : roastOf(d).word);
  return { fits: tf.ok && y <= safeBottom };
}

// ---------------------------------------------------------------------------
// Sabor: the tasting notes are the image, one full-bleed color field each
// ---------------------------------------------------------------------------
function drawSabor(ctx, d, inc, lv) {
  const BG = '#FCF8F0', INK = '#1B1411', MUTED = '#5C5148';
  ctx.fillStyle = BG;
  ctx.fillRect(0, 0, W, H);

  let y = 256;
  const top = [d.roaster, inc ? d.method : `Tueste ${roastOf(d).word}`].filter(Boolean).join(' · ');
  spaced(ctx, 1.5);
  const topF = fit(ctx, top, { maxW: d.sca ? CW - 260 : CW, maxLines: 2, max: LABEL, min: LABEL, weight: 500, family: MONO, lh: 1.3, upper: true });
  ctx.fillStyle = MUTED; draw(ctx, topF, M, y); spaced(ctx, 0);
  if (d.sca) label(ctx, `SCA ${d.sca}`, W - M, y, INK, 'right');
  y += topF.height + 26;

  const tf = fit(ctx, d.name, { maxW: CW, maxLines: 3, maxH: 270 * lv.k, max: 104 * lv.k, min: 52, weight: 700, family: DISPLAY, lh: 1.0 });
  ctx.fillStyle = INK; font(ctx, 700, tf.size, DISPLAY); spaced(ctx, -2);
  y += draw(ctx, tf, M, y) + 18; spaced(ctx, 0);
  // The bean card already lists origin and process in its facts
  const place = inc ? placeOf(d) : '';
  if (place) {
    const pf = fit(ctx, place, { maxW: CW, maxLines: 1, max: BODY, min: 32, weight: 400, family: SANS, lh: 1.3 });
    ctx.fillStyle = MUTED; font(ctx, 400, pf.size, SANS);
    y += draw(ctx, pf, M, y);
  }
  y += 28;
  y += grid(ctx, cellsOf(d, inc), M, y, CW, { label: MUTED, ink: INK, weight: 700, value: 46 * lv.k }) + 48;

  // Fields run to the bottom edge; only color sits under Instagram's reply bar
  const fields = noteFields(d, roastOf(d).word);
  const zone = FOOT_Y - 96 - y;
  const fieldH = Math.floor(zone / fields.length);
  fields.forEach((f, i) => {
    const fy = y + i * fieldH;
    ctx.fillStyle = f.bg;
    ctx.fillRect(0, fy, W, i === fields.length - 1 ? H - fy : fieldH + 1);
    const nf = fit(ctx, f.text, { maxW: CW, maxLines: fields.length === 1 ? 2 : 1, maxH: fieldH - 28, max: 190, min: 60, weight: 800, family: DISPLAY, lh: 1.0 });
    ctx.fillStyle = f.ink; font(ctx, 800, nf.size, DISPLAY); spaced(ctx, -3);
    draw(ctx, nf, M - 4, fy + Math.round((fieldH - nf.height) / 2)); spaced(ctx, 0);
  });
  const last = fields[fields.length - 1];
  footer(ctx, FOOT_Y, { ink: last.ink, muted: last.ink, markFill: last.ink, markCut: last.bg }, inc ? dateLabel() : roastOf(d).word);
  return { fits: tf.ok && fieldH >= 124 };
}

// ---------------------------------------------------------------------------
// Proporción: the brew ratio drawn to scale (disc areas = grams)
// ---------------------------------------------------------------------------
function drawProporcion(ctx, d, inc, lv) {
  const P = PROPORCION;
  ctx.fillStyle = P.bg;
  ctx.fillRect(0, 0, W, H);

  const R = Math.round(330 * Math.max(0.74, lv.k));
  const cy = 256 + R;
  paintProportion(ctx, W / 2, cy, R, d, inc, roastOf(d).word);
  let y = cy + R + 44;

  const tf = fit(ctx, d.name, { maxW: CW, maxLines: 3, maxH: 240 * lv.k, max: 92 * lv.k, min: 50, weight: 800, family: SANS, lh: 1.02 });
  ctx.fillStyle = P.ink; font(ctx, 800, tf.size, SANS); spaced(ctx, -2);
  y += draw(ctx, tf, M, y) + 16; spaced(ctx, 0);
  const place = [d.roaster, placeOf(d)].filter(Boolean).join(' · ');
  if (place) {
    const pf = fit(ctx, place, { maxW: CW, maxLines: lv.extra ? 2 : 1, max: 36, min: 32, weight: 500, family: SANS, lh: 1.3 });
    ctx.fillStyle = P.muted; font(ctx, 500, pf.size, SANS);
    y += draw(ctx, pf, M, y) + 32;
  }
  y += grid(ctx, cellsOf(d, inc), M, y, CW, { label: P.muted, ink: P.ink, weight: 700, value: 48 * lv.k, rule: 'rgba(255,255,255,0.28)' }) + 32;
  const tags = (d.tags || []).map(cap).filter(Boolean).slice(0, lv.tags);
  if (tags.length) {
    const nf = fit(ctx, tags.join(', '), { maxW: CW, maxLines: 1, max: BODY, min: 32, weight: 600, family: SANS, lh: 1.2 });
    if (nf.ok && y + nf.height <= FOOT_Y - 70) {
      ctx.fillStyle = '#FFB98F'; font(ctx, 600, nf.size, SANS);
      y += draw(ctx, nf, M, y);
    }
  }
  footer(ctx, FOOT_Y, { ink: P.ink, muted: P.muted, markFill: P.coffee, markCut: P.bg }, inc && d.sca ? `SCA ${d.sca}` : dateLabel());
  return { fits: tf.ok && y <= FOOT_Y - 66 };
}

// ---------------------------------------------------------------------------
// Prensa: two-ink overprint, title slightly out of register
// ---------------------------------------------------------------------------
function drawPrensa(ctx, d, inc, lv) {
  const P = PRENSA;
  ctx.fillStyle = P.paper;
  ctx.fillRect(0, 0, W, H);

  let y = 256;
  ctx.fillStyle = P.ink; ctx.fillRect(M, y, CW, 10); y += 34;
  label(ctx, inc ? d.method : `Tueste ${roastOf(d).word}`, M, y, P.ink);
  if (d.sca) label(ctx, `SCA ${d.sca}`, W - M, y, P.ink, 'right');
  y += LABEL + 30;

  const tf = fit(ctx, d.name, { maxW: CW, maxLines: 4, maxH: 460 * lv.k, max: 168 * lv.k, min: 56, weight: 900, family: SANS, lh: 0.92, upper: true });
  font(ctx, 900, tf.size, SANS); spaced(ctx, -3);
  ctx.fillStyle = P.pink; draw(ctx, tf, M + 8, y + 7);
  ctx.fillStyle = P.ink; y += draw(ctx, tf, M, y) + 30; spaced(ctx, 0);

  const place = [d.roaster, placeOf(d)].filter(Boolean).join(' · ');
  if (place) {
    const pf = fit(ctx, place, { maxW: CW, maxLines: 2, max: BODY, min: 36, weight: 600, family: SANS, lh: 1.3 });
    ctx.fillStyle = P.muted; font(ctx, 600, pf.size, SANS);
    y += draw(ctx, pf, M, y) + 16;
  }
  const tags = (d.tags || []).map(cap).filter(Boolean).slice(0, 3);
  if (tags.length) {
    font(ctx, 800, 34, SANS);
    while (tags.length > 1 && ctx.measureText(tags.join(', ')).width > CW) tags.pop();
    const nf = fit(ctx, tags.join(', '), { maxW: CW, maxLines: 1, max: BODY, min: 30, weight: 800, family: SANS, lh: 1.2 });
    ctx.fillStyle = P.ink; font(ctx, 800, nf.size, SANS);
    y += draw(ctx, nf, M, y);
  }
  y += 36;

  // Facts stack on the left; the printed beans bleed off the right edge
  const floor = FOOT_Y - 84;
  paintPress(ctx, 500, y, 660, Math.max(320, floor - y + 30), seeded(d.name));
  const colW = 440;
  let ok = true;
  const cells = cellsOf(d, inc);
  const step = Math.min(150, Math.floor((floor - y) / cells.length));
  cells.forEach((c) => {
    label(ctx, c.k, M, y, P.muted, 'left', 1.5);
    const f = fit(ctx, c.v, { maxW: colW, maxLines: 1, max: 50, min: 34, weight: 800, family: SANS, lh: 1.1 });
    ctx.fillStyle = P.ink; font(ctx, 800, f.size, SANS);
    draw(ctx, f, M, y + LABEL + 12);
    ok = ok && f.lines.length === 1;
    y += step;
  });
  footer(ctx, FOOT_Y, { ink: P.ink, muted: P.muted, markFill: P.ink, markCut: P.paper }, inc ? dateLabel() : first(d.variety));
  return { fits: tf.ok && step >= 112 && (ok || lv.k < 0.6) };
}

// ---------------------------------------------------------------------------
const DRAW = {
  stretch: drawStretch,
  zine: drawZine,
  etiqueta: drawEtiqueta,
  origen: drawOrigen,
  kissa: drawKissa,
  aqua27: drawAqua27,
  sabor: drawSabor,
  proporcion: drawProporcion,
  prensa: drawPrensa
};

export function drawStoryCard(ctx, style, d, incRecipe) {
  const fn = DRAW[style] || drawStretch;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  let level = LEVELS[LEVELS.length - 1];
  for (const lv of LEVELS) {
    const probe = measuring(ctx);
    let res = { fits: false };
    try { res = fn(probe, d, incRecipe, lv) || res; } catch (e) { res = { fits: false }; }
    if (res.fits) { level = lv; break; }
  }
  ctx.save();
  fn(ctx, d, incRecipe, level);
  spaced(ctx, 0);
  ctx.restore();
}
