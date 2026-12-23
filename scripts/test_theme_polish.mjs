// The eight styled themes are finished: each has its own motion and nothing on screen ignores it.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const src = fileURLToPath(new URL('../frontend/src/', import.meta.url));
const read = (f) => readFileSync(src + f, 'utf8');
const css = read('styles/estilos.css').replace(/\/\*[\s\S]*?\*\//g, '');
const IDS = ['prensa', 'proporcion', 'stretch', 'zine', 'kissa', 'etiqueta', 'origen', 'sabor'];
let failed = 0;
const test = (name, fn) => { try { fn(); console.log(`  ok   ${name}`); } catch (err) { failed += 1; console.log(`  FAIL ${name}\n       ${err.message.split('\n')[0]}`); } };

const token = (id, name) => css.match(new RegExp(`data-theme="${id}"\\] \\{[^}]*?${name}:\\s*([^;]+);`))?.[1];
const keyframes = Object.fromEntries([...css.matchAll(/@keyframes (\w+) \{((?:[^{}]*\{[^{}]*\})*)\s*\}/g)].map((m) => [m[1], m[2]]));

test('each theme enters, presses and slides in its own way', () => {
  for (const name of ['--enter', '--press', '--slide']) {
    const all = IDS.map((id) => token(id, name));
    all.forEach((v, i) => assert.ok(v, `${IDS[i]} has no ${name}`));
    if (name !== '--slide') assert.equal(new Set(all).size, 8, `${name} is repeated`);
  }
});
test('entering is quick: it is seen many times a day', () => {
  for (const id of IDS) {
    const ms = Number(token(id, '--enter').match(/(\d+)ms/)[1]);
    assert.ok(ms >= 180 && ms <= 720, `${id}: ${ms} ms`);
    assert.ok(keyframes[token(id, '--enter').split(' ')[0]], `${id}: its keyframes do not exist`);
  }
});
test('only transform, opacity and the theme reveal are animated', () => {
  for (const [name, body] of Object.entries(keyframes)) {
    const props = [...body.matchAll(/([\w-]+)\s*:/g)].map((m) => m[1]);
    const allowed = ['transform', 'opacity', 'animation-timing-function', ...(name === 'btThemeReveal' ? ['clip-path'] : [])];
    assert.deepEqual(props.filter((p) => !allowed.includes(p)), [], name);
  }
});
test('reduced motion turns all of it off', () => {
  const still = css.slice(css.indexOf('prefers-reduced-motion'));
  assert.ok(css.includes('prefers-reduced-motion'));
  for (const what of ['--enter: none', '--press: none', 'view-transition']) assert.ok(still.includes(what), what);
});
test('corners follow the theme in the app screens', () => {
  const files = readdirSync(src + 'components').filter((f) => f.endsWith('.jsx') && statSync(src + 'components/' + f).isFile() && !/Wrapped|Export|Share(?!d)/.test(f));
  const bad = files.flatMap((f) => read('components/' + f).split('\n').map((l, i) => [f, i + 1, l]))
    .filter(([, , l]) => /borderRadius: '\d{1,3}px'/.test(l)).map(([f, n]) => `${f}:${n}`);
  assert.deepEqual(bad, []);
});
test('numbers in classic letters line up with the capitals', () => {
  for (const id of ['zine', 'kissa']) assert.match(css, new RegExp(`data-theme="${id}"\\][^{]*\\*[^{]*\\{[^}]*lnum`), id);
});
test('tasting notes and the yearly summary dress like the theme', () => {
  for (const id of IDS) assert.match(css, new RegExp(`data-theme="${id}"\\] [^{]*\\.bt-note-sca`), `${id}: notes`);
  assert.match(css, /\.bt-wrapped-banner/);
  assert.ok(!/linear-gradient\(135deg, #0B1416/.test(read('components/BrewHistory.jsx')), 'the summary is still fixed black and aqua');
});
test('the pastel tiles never reach the black guide', () => {
  for (const line of css.split('\n').filter((l) => /data-theme="sabor".*nth-child\(4n/.test(l))) assert.match(line, /mode-barra/);
});
test('the guide dresses like the theme, but never its black screen', () => {
  const rules = css.split('}').filter((r) => /\.bt-guide\b/.test(r));
  for (const id of IDS) assert.ok(rules.some((r) => r.includes(`data-theme="${id}"`)), id);
  for (const r of rules) assert.match(r, /:not\(\.mode-barra\)/, r.trim().slice(0, 90));
});
console.log(failed ? `\n${failed} failed` : '\nAll passed');
process.exitCode = failed ? 1 : 0;
