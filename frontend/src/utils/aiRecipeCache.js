/**
 * Local LRU cache (24h TTL, max 20 entries) for Barista IA recommendations.
 * Prevents redundant API calls when switching cup styles or revisiting a coffee batch.
 */

const STORAGE_KEY = 'beantag-ai-recipe-cache-v1';
const MAX_ENTRIES = 20;
const TTL_MS = 24 * 60 * 60 * 1000;

function safeReadStore() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

function safeWriteStore(store) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
  } catch (_) {}
}

export function buildRecipeCacheKey({
  batchId = '',
  beanName = '',
  origin = '',
  roast = '',
  process = '',
  method = '',
  grinder = '',
  dose = 0,
  water = 0,
  cupStyle = 'balanced',
  brewMode = 'hot',
  waterProfile = 'soft'
}) {
  return [
    String(batchId || beanName || 'quick').trim().toLowerCase(),
    String(origin || '').trim().toLowerCase(),
    String(roast || '').trim().toLowerCase(),
    String(process || '').trim().toLowerCase(),
    String(method || '').trim().toLowerCase(),
    String(grinder || 'jmax').trim().toLowerCase(),
    String(Number(dose) || 0),
    String(Number(water) || 0),
    String(cupStyle || 'balanced').trim().toLowerCase(),
    String(brewMode || 'hot').trim().toLowerCase(),
    String(waterProfile || 'soft').trim().toLowerCase()
  ].join('|');
}

export function getCachedRecipe(key) {
  if (!key) return null;
  const store = safeReadStore();
  const entry = store[key];
  if (!entry || !entry.recipe) return null;
  if (Date.now() - (entry.ts || 0) > TTL_MS) {
    delete store[key];
    safeWriteStore(store);
    return null;
  }
  entry.lastHit = Date.now();
  safeWriteStore(store);
  return { ...entry.recipe, _localCache: true };
}

export function setCachedRecipe(key, recipe, batchId = '') {
  if (!key || !recipe || typeof recipe !== 'object') return;
  const store = safeReadStore();
  const entries = Object.entries(store).filter(([, v]) => v && Date.now() - (v.ts || 0) <= TTL_MS);
  if (entries.length >= MAX_ENTRIES) {
    entries.sort((a, b) => (a[1].lastHit || a[1].ts || 0) - (b[1].lastHit || b[1].ts || 0));
    while (entries.length >= MAX_ENTRIES) entries.shift();
  }
  const next = Object.fromEntries(entries);
  next[key] = {
    ts: Date.now(),
    lastHit: Date.now(),
    batchId: batchId ? String(batchId).trim().toLowerCase() : '',
    recipe
  };
  safeWriteStore(next);
}

export function invalidateBatchRecipes(batchId) {
  if (!batchId) return;
  const target = String(batchId).trim().toLowerCase();
  const store = safeReadStore();
  let changed = false;
  for (const [k, v] of Object.entries(store)) {
    if (v?.batchId === target || k.startsWith(`${target}|`)) {
      delete store[k];
      changed = true;
    }
  }
  if (changed) safeWriteStore(store);
}
