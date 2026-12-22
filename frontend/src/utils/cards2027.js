/**
 * Shared artwork for the 2027 card styles. The coffee's own data draws the picture:
 *   sabor      – one color field per tasting note
 *   proporcion – water and coffee as discs whose AREAS keep the real brew ratio
 *   prensa     – two inks overprinted by hand, slightly out of register
 */
import { getScaCategory } from './scaIcons';

const DISPLAY = '"Bricolage Grotesque", "Inter", Arial, sans-serif';

// Field + ink per SCA family; every pair keeps at least 4.5:1 contrast
const NOTE_COLORS = {
  floral: ['#CDB9F5', '#26124F'],
  herbal: ['#8FD19E', '#0B2B17'],
  vegetal: ['#8FD19E', '#0B2B17'],
  berries: ['#FF7A95', '#3A0413'],
  citrus: ['#FFD23F', '#332400'],
  fruit: ['#FF9A52', '#381500'],
  sweet: ['#F6C667', '#352100'],
  nuts: ['#D2A06D', '#2B1604'],
  chocolate: ['#4A2A1B', '#FBEFE0'],
  spices: ['#B8371E', '#FFF3EA'],
  cereals: ['#E6C188', '#2F1D05'],
  roasted: ['#74391F', '#FFF0E2'],
  tobacco: ['#5F5043', '#FBF1E4'],
  fermented: ['#FF8CC0', '#3D0422'],
  acidity: ['#2F45E8', '#F3F5FF'],
  default: ['#DAD3C5', '#211B14']
};

export function noteColor(tag) {
  const [bg, ink] = NOTE_COLORS[getScaCategory(tag)] || NOTE_COLORS.default;
  return { bg, ink };
}

/** Up to three color fields; a coffee without notes falls back to its roast. */
export function noteFields(d, roastWord) {
  const tags = (d.tags || []).map((t) => String(t || '').trim()).filter(Boolean).slice(0, 3);
  const list = tags.length ? tags : [`Tueste ${roastWord}`.trim()];
  const seen = new Set();
  return list.map((t) => {
    const text = t.charAt(0).toUpperCase() + t.slice(1).toLowerCase();
    let c = noteColor(t);
    // Two notes of one family stay apart: the second swaps field and ink
    if (seen.has(c.bg)) c = { bg: c.ink, ink: c.bg };
    seen.add(c.bg);
    return { text, ...c };
  });
}

export const PROPORCION = { bg: '#2536D9', ink: '#FFFFFF', muted: '#D5DBFF', water: '#CFE4FF', deep: '#0B1147', coffee: '#FF7A2F' };

function bigNumber(ctx, text, cx, cy, maxW, maxSize, color) {
  let size = Math.round(maxSize);
  ctx.font = `800 ${size}px ${DISPLAY}`;
  while (size > 40 && ctx.measureText(text).width > maxW) {
    size -= 4;
    ctx.font = `800 ${size}px ${DISPLAY}`;
  }
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.fillText(text, cx, cy + Math.round(size * 0.35));
  ctx.textAlign = 'left';
  return size;
}

/** Recipe: disc areas follow the ratio. Bean card: SCA score as a ring (or the roast word). */
export function paintProportion(ctx, cx, cy, R, d, inc, roastWord) {
  const P = PROPORCION;
  const disc = (x, y, r, color) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  };
  const ratio = parseFloat(d.ratio);
  if (inc && ratio >= 1) {
    disc(cx, cy, R, P.water);
    const r = R * Math.sqrt(1 / ratio);
    const y = cy + R - r - R * Math.min(0.08, 1 - r / R);
    disc(cx, y, r, P.coffee);
    const label = `1:${Math.round(ratio * 10) / 10}`;
    // Short ratios (espresso, ristretto) leave no free water, so the number sits on the coffee
    if (r > R * 0.4) bigNumber(ctx, label, cx, y, r * 1.5, r * 0.9, P.deep);
    else bigNumber(ctx, label, cx, cy - R * 0.16, R * 1.5, R * 0.72, P.deep);
    return;
  }
  disc(cx, cy, R, P.water);
  if (d.sca) {
    ctx.strokeStyle = P.coffee;
    ctx.lineWidth = R * 0.13;
    ctx.beginPath();
    ctx.arc(cx, cy, R * 0.86, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, d.sca / 100));
    ctx.stroke();
    bigNumber(ctx, String(d.sca), cx, cy, R * 1.3, R * 0.66, P.deep);
  } else {
    bigNumber(ctx, roastWord, cx, cy, R * 1.5, R * 0.5, P.deep);
  }
}

export const PRENSA = { paper: '#F7ECD4', ink: '#103D30', muted: '#3F5F50', pink: '#FF7FAE' };

function printedBean(ctx, x, y, rx, ry, rot, ink, paper) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.globalCompositeOperation = 'multiply';
  ctx.fillStyle = ink;
  ctx.beginPath();
  ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalCompositeOperation = 'source-over';
  ctx.strokeStyle = paper;
  ctx.lineWidth = rx * 0.11;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, -ry * 0.8);
  ctx.bezierCurveTo(-rx * 0.42, -ry * 0.25, rx * 0.42, ry * 0.2, 0, ry * 0.8);
  ctx.stroke();
  ctx.restore();
}

/** Two overprinted beans inside a box; `rnd` gives each coffee its own pull of the press. */
export function paintPress(ctx, x, y, w, h, rnd) {
  const u = Math.min(w, h);
  const tilt = (rnd() - 0.5) * 0.3;
  printedBean(ctx, x + w * 0.42, y + h * 0.4, u * 0.33, u * 0.47, 0.42 + tilt, PRENSA.pink, PRENSA.paper);
  printedBean(ctx, x + w * 0.66, y + h * 0.64, u * 0.27, u * 0.39, -0.5 + tilt, PRENSA.ink, PRENSA.paper);
  // Specks the ink missed
  ctx.fillStyle = PRENSA.paper;
  for (let i = 0; i < 240; i++) {
    const s = 1.5 + rnd() * 3.5;
    ctx.fillRect(x + rnd() * w, y + rnd() * h, s, s);
  }
}
