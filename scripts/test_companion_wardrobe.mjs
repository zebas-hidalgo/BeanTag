// Accessories are earned by discovering, never by drinking more, and once earned they stay.
import assert from 'node:assert/strict';

const store = new Map();
globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
const W = await import('../frontend/src/utils/companionWardrobe.js');

let failed = 0;
const test = (name, fn) => {
  store.clear();
  store.set('beantag-user', JSON.stringify({ id: 1 }));
  try { fn(); console.log(`  ok   ${name}`); } catch (err) { failed += 1; console.log(`  FAIL ${name}\n       ${err.message}`); }
};
const brew = (method, origin, extraction) => ({ method, batch_origin: origin, sensory_extraction: extraction });
const have = (list) => Object.fromEntries(Object.entries(W.getProgress(list)).map(([id, p]) => [id, p.have]));
const threeMethods = [brew('V60'), brew('Espresso'), brew('Chemex')];

test('starts with nothing', () => {
  assert.deepEqual(have([]), { beret: 0, flower: 0, medal: 0 });
  assert.deepEqual(W.syncWardrobe([]).owned, []);
});
test('counts different methods, not cups', () => {
  assert.equal(have(Array(20).fill(brew('V60 (Filtrado)'))).beret, 1);
  assert.equal(have([brew('V60 (Filtrado)'), brew('V60'), brew('Moka Italiana'), brew('Cafetera Moka')]).beret, 2);
  assert.equal(have([brew(''), brew(null)]).beret, 0);
});
test('counts countries, whatever way they are written', () => {
  assert.equal(have([brew('V60', 'Huila, Colombia'), brew('V60', 'Nariño'), brew('V60', 'COLOMBIA')]).flower, 1);
  assert.equal(have([brew('V60', 'Huila'), brew('V60', 'Yirgacheffe'), brew('V60', 'Kenya')]).flower, 3);
  assert.equal(have([brew('V60', ''), brew('V60', 'Blend de la casa'), brew('V60')]).flower, 0);
});
test('counts balanced cups only', () => assert.equal(have([brew('V60', '', 'En Punto'), brew('V60', '', 'Sub'), brew('V60', '', null)]).medal, 1));
test('never counts past the goal', () => assert.equal(have(Array(9).fill(brew('V60', '', 'En Punto'))).medal, 3));

test('an accessory is news until it is seen', () => {
  assert.deepEqual(W.syncWardrobe(threeMethods).fresh, ['beret']);
  assert.deepEqual(W.syncWardrobe(threeMethods).fresh, ['beret']);
  W.markSeen(['beret']);
  assert.deepEqual(W.syncWardrobe(threeMethods).fresh, []);
});
test('stays earned if the history shrinks', () => {
  W.syncWardrobe(threeMethods);
  assert.deepEqual(W.syncWardrobe([]).owned, ['beret']);
});
test('undoing the brew that earned it takes it back', () => {
  W.syncWardrobe(threeMethods); W.wear('beret');
  W.revoke(['beret']);
  assert.deepEqual(W.syncWardrobe(threeMethods.slice(1)).owned, []);
  assert.equal(W.getWorn(), null);
});
test('wears one at a time, only if earned, and can take it off', () => {
  W.wear('beret'); assert.equal(W.getWorn(), null);
  W.syncWardrobe(threeMethods); W.wear('beret'); assert.equal(W.getWorn(), 'beret');
  assert.deepEqual(W.syncWardrobe(threeMethods).fresh, []);
  W.wear(null); assert.equal(W.getWorn(), null);
});
test('each account has its own', () => {
  W.syncWardrobe(threeMethods); W.wear('beret');
  store.set('beantag-user', JSON.stringify({ id: 2 }));
  assert.equal(W.getWorn(), null); assert.deepEqual(W.syncWardrobe([]).owned, []);
  store.delete('beantag-user'); assert.equal(W.getWorn(), null);
  store.set('beantag-user', JSON.stringify({ id: 1 })); assert.equal(W.getWorn(), 'beret');
});
test('survives damaged storage', () => {
  store.set('beantag-wardrobe', '{roto'); assert.equal(W.getWorn(), null);
  store.set('beantag-wardrobe', '{"1":5}'); assert.deepEqual(W.syncWardrobe(threeMethods).owned, ['beret']);
});

console.log(failed ? `\n${failed} failed` : '\nAll wardrobe tests passed');
process.exit(failed ? 1 : 0);
