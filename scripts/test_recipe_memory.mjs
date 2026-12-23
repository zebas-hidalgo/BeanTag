// La receta aprende de la última taza: se guarda lo que se usó aparte de lo recomendado,
// y la siguiente propuesta parte de esa molienda real.
// Uso: node scripts/test_recipe_memory.mjs
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { computeSensoryCorrection } from '../frontend/src/utils/sensoryTuner.js';
import { buildBrewRecord, nextBrewOf } from '../frontend/src/utils/brewRecord.js';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const backend = path.join(root, 'backend');
const require = createRequire(path.join(backend, 'package.json'));
const engine = require('./aiEngine.js');

const tests = [];
const test = (name, fn) => tests.push([name, fn]);
const micronsOf = (rec) => parseInt(String(rec.grind_microns).replace(/[^\d]/g, ''), 10);
const V60 = 'V60 (Filtrado)';
const coffee = { batch_name: 'Huila', origin: 'Colombia', process: 'Lavado', roast_level: 'Medio', method: V60, dose_in_g: 15, grinder: 'jmax' };
const suggest = (brew, extra = {}) => engine.computeOfflineRecipe({ ...coffee, recent_brews: brew ? [{ method: V60, ...brew }] : [], ...extra });

// --- Qué se guarda ---

test('una taza ácida guarda la molienda usada y, aparte, la recomendada', () => {
  const correction = computeSensoryCorrection('jmax', '2.1.5', 93, { taste: 'sour', flow: 'on_time', body: 'balanced' }, { method: V60 });
  const rec = buildBrewRecord({ grind: '2.1.5', temperature: 93, correction, grinder: 'jmax', brewMode: 'hot' });
  assert.equal(rec.grind, '2.1.5');
  assert.equal(rec.temperature, '93°C');
  assert.equal(rec.next_grind, correction.newGrindText);
  assert.notEqual(rec.next_grind, rec.grind);
  assert.equal(rec.grinder, 'jmax');
  assert.equal(rec.brew_mode, 'hot');
});

test('la próxima preparación usa lo recomendado y, si no hay, lo guardado', () => {
  assert.deepEqual(nextBrewOf({ grind: '2.1.5', temperature: '93°C', next_grind: '2.0.9', next_temperature: '94°C' }), { grind: '2.0.9', temperature: '94°C' });
  assert.deepEqual(nextBrewOf({ grind: '2.1.5', temperature: '93°C', next_grind: null }), { grind: '2.1.5', temperature: '93°C' });
});

test('guardar una taza borra las recetas que el móvil tenía a mano', async () => {
  const data = {};
  globalThis.localStorage = { getItem: (k) => data[k] ?? null, setItem: (k, v) => { data[k] = v; }, removeItem: (k) => { delete data[k]; } };
  const cache = await import('../frontend/src/utils/aiRecipeCache.js');
  cache.setCachedRecipe('huila|v60', { grind: '2.1.9' });
  assert.equal(cache.getCachedRecipe('huila|v60').grind, '2.1.9');
  cache.clearRecipeCache();
  assert.equal(cache.getCachedRecipe('huila|v60'), null);
});

// --- Lectura de la molienda guardada ---

const DIALS = [
  ['jmax', (m) => engine.micronsToJMax(m).display], ['k_ultra', engine.micronsToKUltra],
  ['comandante', engine.micronsToComandante], ['femobook', engine.micronsToFemobook],
  ['kingrinder', engine.micronsToKingrinder], ['timemore', engine.micronsToTimemore],
  ['timemore_c3', engine.micronsToTimemoreC3], ['ode_gen2', engine.micronsToOdeGen2],
  ['df54', engine.micronsToDF54], ['baratza', engine.micronsToBaratza]
];
test('los diez molinos conservan el mismo ajuste al leerlo y volver a escribirlo', () => {
  for (const [id, write] of DIALS) {
    for (let m = 480; m <= 1100; m += 7) {
      const dial = write(m);
      const back = engine.dialToMicrons(dial, id);
      assert.ok(back, `${id}: no se pudo leer "${dial}"`);
      assert.equal(write(back), dial, `${id}: ${dial} -> ${back} µm`);
    }
  }
});

test('el nombre escrito en el ajuste manda sobre el molino actual', () => {
  const m = engine.dialToMicrons('Comandante: 24 clics', 'k_ultra');
  assert.equal(engine.micronsToComandante(m), '24 clics');
  assert.equal(engine.micronsToTimemoreC3(engine.dialToMicrons('Timemore C3: 15 clics', 'jmax')), '15 clics');
  assert.equal(engine.micronsToDF54(engine.dialToMicrons('DF54: Dial 55', 'jmax')), 'Dial 55');
  assert.ok(engine.micronsToKUltra(engine.dialToMicrons('1Zpresso K-Ultra: 7.4 (74 clics)', 'jmax')).startsWith('7.4 '));
  assert.ok(engine.micronsToOdeGen2(engine.dialToMicrons('Fellow Ode Gen 2: Ajuste 4.2', 'jmax')) === '4.2');
});

test('un texto sin ajuste legible no se inventa', () => {
  for (const t of ['', null, 'Café ya molido', 'No apto para espresso', 'N/A']) assert.equal(engine.dialToMicrons(t, 'comandante'), null);
});

// --- De dónde parte la propuesta ---

test('la propuesta es exactamente el ajuste recomendado tras la última taza', () => {
  const rec = suggest({ grind: '2.1.5', temperature: '92°C', next_grind: '2.0.9', next_temperature: '93°C', grinder: 'jmax', sensory_extraction: 'Sub' });
  assert.ok(rec.grinders.jmax.startsWith('2.0.9 '), rec.grinders.jmax);
  assert.equal(rec.temperature, 93);
});

test('repite la molienda si la última taza quedó en su punto', () => {
  const rec = suggest({ grind: 'J-Max: 2.3.0', temperature: '91°C', grinder: 'jmax', sensory_extraction: 'En Punto' });
  assert.ok(rec.grinders.jmax.startsWith('2.3.0 '), rec.grinders.jmax);
  assert.equal(rec.temperature, 91);
});

test('una taza anotada a mano mueve el paso desde la molienda usada', () => {
  const used = engine.dialToMicrons('2.3.0', 'jmax');
  assert.equal(micronsOf(suggest({ grind: '2.3.0', grinder: 'jmax', sensory_extraction: 'Sub' })), used - 30);
  assert.equal(micronsOf(suggest({ grind: '2.3.0', grinder: 'jmax', sensory_extraction: 'Sobre' })), used + 30);
});

test('las tazas antiguas de la guía ya guardaban la corrección: no se corrige dos veces', () => {
  const rec = suggest({ grind: '2.0.9', temperature: '93°C', sensory_extraction: 'Sub', notes: 'Sabor Ácido, caudal a tiempo, cuerpo sedoso. Cierra un poco.' });
  assert.ok(rec.grinders.jmax.startsWith('2.0.9 '), rec.grinders.jmax);
});

test('una receta guardada sin opinar no cuenta como taza', () => {
  assert.equal(micronsOf(suggest({ grind: '2.0.6', grinder: 'jmax', sensory_extraction: null })), micronsOf(suggest(null)));
});

test('una molienda imposible para el método se queda en el rango seguro', () => {
  const m = micronsOf(suggest({ grind: '4.0.0', grinder: 'jmax', sensory_extraction: 'En Punto' }));
  assert.ok(m <= 880, `${m} µm`);
});

test('si cambias de molino, se convierte el ajuste', () => {
  const rec = suggest({ grind: 'Comandante: 22 clics', grinder: 'comandante', sensory_extraction: 'En Punto' });
  assert.equal(rec.grinders.comandante, '22 clics');
  assert.equal(rec.active_grinder_dial.grinder_id, 'jmax');
});

test('la IA no puede mover la molienda que salió de tu taza', () => {
  const anchor = suggest({ grind: '2.1.5', next_grind: '2.0.9', next_temperature: '93°C', grinder: 'jmax', sensory_extraction: 'Sub' });
  assert.equal(anchor._from_last_brew, true);
  const out = engine.normalizeRecipe({ ...anchor, grind_microns: `${micronsOf(anchor) + 40} µm`, temperature: 95 }, V60, 15, 'jmax',
    { anchorMicrons: micronsOf(anchor), anchorTemp: anchor.temperature, anchorExact: true });
  assert.ok(out.grinders.jmax.startsWith('2.0.9 '), out.grinders.jmax);
  assert.equal(out.temperature, 93);
  const { user } = engine.generateAiRecipePrompt({ ...coffee, recent_brews: [{ method: V60, grind: '2.1.5', next_grind: '2.0.9', sensory_extraction: 'Sub' }] }, anchor);
  assert.match(user, /fija/i);
  assert.match(user, /usó 2\.1\.5/);
  assert.match(user, /siguiente 2\.0\.9/);
});

// --- Servidor de verdad, con base temporal y sin claves de IA ---

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'beantag-memory-'));
const port = 20000 + Math.floor(Math.random() * 20000);
let log = '';
const child = spawn(process.execPath, ['server.js'], {
  cwd: backend,
  env: { ...process.env, JWT_SECRET: 'test-only-'.repeat(6), GROQ_API_KEY: 'undefined', GEMINI_API_KEY: 'undefined', PORT: String(port), BEANTAG_DB_PATH: path.join(tmp, 'server.sqlite') },
  stdio: ['ignore', 'pipe', 'pipe']
});
child.stdout.on('data', (d) => { log += d; });
child.stderr.on('data', (d) => { log += d; });
let token = null;
async function call(method, url, body) {
  const res = await fetch(`http://127.0.0.1:${port}${url}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(20000)
  });
  const text = await res.text();
  assert.ok(res.ok, `${method} ${url}: ${res.status} ${text}`);
  return JSON.parse(text);
}
const settings = { grind: '2.1.5', temperature: '92°C', next_grind: '2.0.9', next_temperature: '93°C', grinder: 'jmax', brew_mode: 'hot' };
const brew = (id, extra = {}) => ({ batch_id: id, method: V60, ratio: '1:16', brew_time: '2:45', rating: 4, sensory_extraction: 'Sub', dose_in_g: 15, notes: '', ...settings, ...extra });
const ask = (extra = {}) => call('POST', '/api/recommend-recipe', { ...coffee, grinder: 'jmax', ...extra });
const pick = (r) => Object.fromEntries(Object.keys(settings).map((k) => [k, r[k]]));

test('servidor: guarda ambas moliendas y la propuesta sale de la última', async () => {
  await call('POST', '/api/batches', { id: 'memo-1', name: 'Memo uno', total_doses: 9 });
  await call('POST', '/api/recipes', brew('memo-1'));
  const saved = (await call('GET', '/api/batches/memo-1')).recipes[0];
  assert.deepEqual(pick(saved), settings);
  assert.ok((await ask({ batch_id: 'memo-1' })).grinders.jmax.startsWith('2.0.9 '));
  const listed = (await call('GET', '/api/batches')).find((b) => b.id === 'memo-1');
  assert.equal(listed.recipes[0].next_grind, '2.0.9');
});

test('servidor: una taza con hielo no decide la receta caliente', async () => {
  await call('POST', '/api/batches', { id: 'memo-2', name: 'Memo dos', total_doses: 9 });
  await call('POST', '/api/recipes', brew('memo-2'));
  await call('POST', '/api/recipes', brew('memo-2', { grind: '1.8.5', next_grind: '1.8.0', brew_mode: 'iced' }));
  assert.ok((await ask({ batch_id: 'memo-2' })).grinders.jmax.startsWith('2.0.9 '));
});

test('servidor: Preparar reconoce el café por su nombre', async () => {
  await call('POST', '/api/quick-recipes', { bean: { name: 'Finca Luz' }, recipe: { ...brew(null), dose_out_g: 240 } });
  assert.ok((await ask({ batch_name: 'finca luz' })).grinders.jmax.startsWith('2.0.9 '));
  await call('POST', '/api/quick-recipes', { bean: { name: 'Café de Especialidad' }, recipe: { ...brew(null, { next_grind: '2.0.7' }), dose_out_g: 240 } });
  assert.ok(!(await ask({ batch_name: 'Café de Especialidad' })).grinders.jmax.startsWith('2.0.7 '));
});

test('servidor: corregir el sabor o la molienda anula la recomendación vieja', async () => {
  const saved = (await call('GET', '/api/batches/memo-1')).recipes[0];
  await call('PUT', `/api/recipes/${saved.id}`, { ...saved, notes: 'solo una nota' });
  assert.equal((await call('GET', '/api/batches/memo-1')).recipes[0].next_grind, '2.0.9');
  await call('PUT', `/api/recipes/${saved.id}`, { ...saved, sensory_extraction: 'En Punto' });
  assert.equal((await call('GET', '/api/batches/memo-1')).recipes[0].next_grind, null);
  assert.ok((await ask({ batch_id: 'memo-1' })).grinders.jmax.startsWith('2.1.5 '));
});

test('servidor: el respaldo conserva ambas moliendas', async () => {
  const data = await call('GET', '/api/backup/export');
  await call('POST', '/api/backup/import', { ...data, mode: 'replace' });
  const again = (await call('GET', '/api/batches/memo-2')).recipes.find((r) => r.brew_mode === 'hot');
  assert.deepEqual(pick(again), settings);
});

let failed = 0;
try {
  for (let i = 0; ; i++) {
    try { await call('GET', '/api/health'); break; } catch (e) { if (i > 80) throw new Error(`El servidor no arrancó\n${log}`); await new Promise((r) => setTimeout(r, 100)); }
  }
  token = (await call('POST', '/api/auth/register', { email: 'memoria@example.com', password: 'clave-de-prueba-1', name: 'Persona' })).token;
  for (const [name, fn] of tests) {
    try { await fn(); console.log(`✅ ${name}`); } catch (e) { failed++; console.error(`❌ ${name}\n   ${e.message}`); }
  }
} finally {
  child.kill();
  fs.rmSync(tmp, { recursive: true, force: true });
}
console.log(failed ? `\n${failed} de ${tests.length} fallan` : `\n${tests.length}/${tests.length} pasan`);
process.exit(failed ? 1 : 0);
