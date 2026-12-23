// The themes born from the share cards: complete, legible and matched with their card.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const store = new Map();
globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
const { THEME_OPTIONS, normalizeTheme, preferredCardStyle } = await import('../frontend/src/utils/theme.js');
// The cards module only loads through the bundler: its list of styles is read from the source
const cardSource = readFileSync(new URL('../frontend/src/utils/cardGenerator.js', import.meta.url), 'utf8');
const cardIds = [...cardSource.match(/CARD_STYLE_OPTIONS = \[([\s\S]*?)\];/)[1].matchAll(/id: '(\w+)'/g)].map((m) => m[1]);
const read = (f) => readFileSync(new URL(`../frontend/src/styles/${f}`, import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

let failed = 0;
const test = (name, fn) => {
  try { fn(); console.log(`  ok   ${name}`); } catch (err) { failed += 1; console.log(`  FAIL ${name}\n       ${err.message}`); }
};

const css = read('tokens.css') + read('estilos.css');
const varsOf = (id) => {
  const out = {};
  for (const [, selector, body] of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const parts = selector.split(',').map((s) => s.trim());
    if (!parts.includes(':root') && !parts.includes(`:root[data-theme="${id}"]`)) continue;
    for (const [, k, v] of body.matchAll(/(--[\w-]+):\s*([^;]+);/g)) out[k] = v.trim();
  }
  return out;
};
const rgba = (v) => {
  if (v.startsWith('#')) return [1, 3, 5].map((i) => parseInt(v.slice(i, i + 2), 16)).concat(1);
  const n = v.match(/[\d.]+/g).map(Number);
  return n.length === 4 ? n : [...n, 1];
};
const over = (top, under) => { const [t, u] = [rgba(top), rgba(under)]; return `rgb(${[0, 1, 2].map((i) => t[i] * t[3] + u[i] * (1 - t[3])).join(',')})`; };
const lum = (v) => { const [r, g, b] = rgba(v).map((c) => { const s = c / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };

const styled = THEME_OPTIONS.filter((t) => t.group === 'estilo');
test('there are eight, one per card without a theme of its own', () => {
  assert.deepEqual(styled.map((t) => t.id).sort(), cardIds.filter((id) => id !== 'aqua27').sort());
});
test('the nineteen earlier themes are still there', () => assert.equal(THEME_OPTIONS.length - styled.length, 19));

for (const { id, mode } of styled) {
  test(`${id}: is a valid theme`, () => assert.equal(normalizeTheme(id), id));
  test(`${id}: every text is legible (4.5:1)`, () => {
    const v = varsOf(id);
    const bad = [];
    const check = (name, a, b) => { const c = contrast(a, b); if (c < 4.5) bad.push(`${name} ${c.toFixed(2)}`); };
    for (const base of ['--bg', '--surface', '--raised', '--fill-solid']) {
      for (const ink of ['--ink', '--ink-2', '--ink-muted', '--accent', '--accent-text']) check(`${ink} on ${base}`, v[ink], v[base]);
      for (const state of ['accent', 'ok', 'warn', 'bad', 'cryo']) check(`${state}-text on its tint over ${base}`, v[`--${state}-text`], over(v[`--${state}-bg`], v[base]));
      check(`muted on fill-strong over ${base}`, v['--ink-muted'], over(v['--fill-strong'], v[base]));
      check(`ink-2 on accent-bg over ${base}`, v['--ink-2'], over(v['--accent-bg'], v[base]));
    }
    check('action', v['--on-action'], v['--action']);
    check('on-accent', v['--on-accent'], v['--accent']);
    assert.deepEqual(bad, []);
  });
  test(`${id}: changes more than colour`, () => {
    const [own, base] = [varsOf(id), varsOf('aqua')];
    assert.ok(own['--r-card'] !== base['--r-card'], 'same corners');
    assert.ok(new RegExp(`data-theme="${id}"\\][^{]*\\.bt-`).test(css), 'no rules of its own');
  });
  if (mode === 'dark') test(`${id}: dark companions keep their halo`, () => {
    assert.ok(read('barista-ui.css').includes(`[data-theme="${id}"] .bt-comp-svg`));
    assert.ok(read('mascotas.css').includes(`[data-theme="${id}"] .bt-rig`));
  });
}

test('sharing starts with the card of the theme', () => { store.set('beantag-theme', 'prensa'); assert.equal(preferredCardStyle(), 'prensa'); });
test('a card you picked wins over the theme', () => { store.set('beantag-share-style', 'sabor'); assert.equal(preferredCardStyle(), 'sabor'); });
test('other themes keep the usual card', () => { store.clear(); store.set('beantag-theme', 'matcha'); assert.equal(preferredCardStyle(), null); });

console.log(failed ? `\n${failed} failed` : '\nAll passed');
process.exit(failed ? 1 : 0);
