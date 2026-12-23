// The flavour notes: every note of the wheel has its own drawing, family and colour.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { noteInfo, getScaCategory, getScaColorForNote } from '../frontend/src/utils/scaNotes.js';
import { NOTE_ART } from '../frontend/src/components/icons/noteArt.js';

const src = readFileSync(new URL('../frontend/src/components/BatchCreator.jsx', import.meta.url), 'utf8');
const wheel = new Function(`return ${src.match(/SCA_FLAVOR_STRUCTURE = (\[[\s\S]*?\n\]);/)[1]}`)();
const groups = wheel.flatMap((c) => c.subcategories);
const tags = groups.flatMap((g) => g.tags);

let failed = 0;
const test = (name, fn) => {
  try { fn(); console.log(`  ok   ${name}`); } catch (err) { failed += 1; console.log(`  FAIL ${name}\n       ${err.message}`); }
};

test('every note and category of the wheel is recognised', () => {
  assert.ok(tags.length > 90);
  assert.deepEqual([...tags, ...wheel.map((c) => c.category)].filter((t) => noteInfo(t).art === 'bean'), []);
});
test('notes offered side by side never share a drawing', () => {
  for (const g of groups) {
    const arts = g.tags.map((t) => noteInfo(t).art);
    assert.equal(new Set(arts).size, arts.length, `${g.name}: ${arts}`);
  }
});
test('every drawing exists, is well formed and is used', () => {
  const used = new Set([...tags, ...wheel.map((c) => c.category), 'cuerpo sedoso', 'acidez viva'].map((t) => noteInfo(t).art));
  assert.deepEqual([...used].filter((a) => !NOTE_ART[a]), []);
  assert.deepEqual(Object.keys(NOTE_ART).filter((a) => !used.has(a)), []);
  for (const [name, layers] of Object.entries(NOTE_ART)) {
    assert.ok(layers.some(Boolean), name);
    for (const d of layers.filter(Boolean)) assert.match(d, /^M[\d\s.,\-MmLlHhVvCcSsQqTtAaZz]+$/, name);
  }
});
test('a name inside another name does not confuse them', () => {
  const family = { 'Chocolate negro (70%+)': 'chocolate', Chocolate: 'chocolate', 'Aceite de oliva': 'vegetal', 'Nuez moscada': 'spices', 'Licor de cacao': 'chocolate', Manzanilla: 'floral', 'Manzana roja': 'fruit', Panela: 'sweet', 'Pan tostado': 'cereals', 'Turrón': 'sweet', Ron: 'fermented', 'Ácido málico (Manzana verde)': 'acidity', 'Té negro': 'herbal', 'Caucho / Goma quemada': 'defect' };
  for (const [note, f] of Object.entries(family)) assert.equal(getScaCategory(note), f, note);
});
test('how people write a note does not matter', () => {
  for (const [a, b] of [['JAZMIN', 'Jazmín'], ['limones', 'Limón'], ['durazno', 'Melocotón (Durazno)'], ['  Té  Negro ', 'té negro']]) assert.equal(noteInfo(a).art, noteInfo(b).art, a);
  for (const empty of ['', null, undefined, 'cuerpo sedoso']) assert.equal(noteInfo(empty).art, 'bean');
});
test('the colour follows the family', () => {
  assert.equal(getScaColorForNote('Chocolate').border, getScaColorForNote('Cacao en polvo').border);
  assert.notEqual(getScaColorForNote('Chocolate').border, getScaColorForNote('Jazmín').border);
  for (const t of tags) assert.match(getScaColorForNote(t).border, /^#[0-9A-F]{6}$/i, t);
});

if (failed) { console.log(`${failed} failed`); process.exit(1); }
console.log('Todo correcto');
