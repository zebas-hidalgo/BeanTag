// Accessories the companions earn (no React). They reward discovering, not drinking more coffee.
import { currentOwner } from './hostCompanion.js';
import { normalizeMethodLabel, resolveOriginGeo } from './wrappedStats.js';

const KEY = 'beantag-wardrobe';
export const WARDROBE_EVENT = 'beantag-wardrobe-changed';

const distinct = (list, read) => new Set(list.map(read).filter(Boolean)).size;

export const ACCESSORIES = [
  {
    id: 'beret', name: 'Boina de barista', goal: 3, how: 'Prueba 3 métodos distintos', won: '3 métodos distintos probados',
    count: (list) => distinct(list, (r) => r.method && normalizeMethodLabel(r.method))
  },
  {
    id: 'flower', name: 'Flor de café', goal: 3, how: 'Prueba cafés de 3 países', won: 'Cafés de 3 países probados',
    count: (list) => distinct(list, (r) => r.batch_origin && resolveOriginGeo(r.batch_origin).countryCode)
  },
  {
    id: 'medal', name: 'Medalla dorada', goal: 3, how: 'Logra 3 tazas equilibradas', won: '3 tazas equilibradas logradas',
    count: (list) => list.filter((r) => r.sensory_extraction === 'En Punto').length
  }
];
const IDS = ACCESSORIES.map((a) => a.id);

export function getProgress(recipes = []) {
  const list = recipes.filter(Boolean);
  return Object.fromEntries(ACCESSORIES.map(({ id, goal, count }) => [id, { have: Math.min(goal, count(list)), goal }]));
}

function readAll() {
  try {
    const all = JSON.parse(localStorage.getItem(KEY) || '{}');
    return all && typeof all === 'object' ? all : {};
  } catch {
    return {};
  }
}

// What this account has: owned, seen (already announced) and worn
export function readWardrobe() {
  const mine = readAll()[currentOwner()];
  const known = (ids) => (Array.isArray(ids) ? IDS.filter((id) => ids.includes(id)) : []);
  const owned = known(mine?.owned);
  return { owned, seen: known(mine?.seen), worn: owned.includes(mine?.worn) ? mine.worn : null };
}

function write(next) {
  try { localStorage.setItem(KEY, JSON.stringify({ ...readAll(), [currentOwner()]: next })); } catch { /* it will be earned again from the history */ }
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(WARDROBE_EVENT));
}

export const getWorn = () => readWardrobe().worn;

/** Adds what the history has earned. `fresh` is what has not been announced yet. */
export function syncWardrobe(recipes) {
  const mine = readWardrobe();
  const progress = getProgress(recipes);
  const owned = IDS.filter((id) => mine.owned.includes(id) || progress[id].have >= progress[id].goal);
  if (owned.length > mine.owned.length) write({ ...mine, owned });
  return { owned, progress, fresh: owned.filter((id) => !mine.seen.includes(id)) };
}

export function markSeen(ids) {
  const mine = readWardrobe();
  write({ ...mine, seen: [...new Set([...mine.seen, ...ids])] });
}

/** Puts one accessory on, or takes it off with null. */
export function wear(id) {
  const mine = readWardrobe();
  if (id && !mine.owned.includes(id)) return;
  write({ ...mine, worn: id, seen: id ? [...new Set([...mine.seen, id])] : mine.seen });
}

/** For an undone brew: if the rest of the history still earns it, the next sync gives it back. */
export function revoke(ids) {
  const mine = readWardrobe();
  const keep = (list) => list.filter((id) => !ids.includes(id));
  write({ owned: keep(mine.owned), seen: keep(mine.seen), worn: ids.includes(mine.worn) ? null : mine.worn });
}
