// Fallos que impedían publicar: pérdida de datos, cuentas, privacidad y recetas imposibles.
// Arranca server.js en un proceso aparte con una base temporal y sin claves de IA.
// Uso: node scripts/test_publish_blockers.mjs
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const backend = path.join(root, 'backend');
const require = createRequire(path.join(backend, 'package.json'));
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'beantag-publish-'));
const port = 20000 + Math.floor(Math.random() * 20000);
const base = `http://127.0.0.1:${port}`;
const ADMIN = 'duenio@example.com';
const env = {
  JWT_SECRET: 'test-only-'.repeat(6),
  ADMIN_EMAILS: ADMIN,
  // El servidor trata "undefined" como clave ausente; así no usa las del .env
  GROQ_API_KEY: 'undefined',
  GEMINI_API_KEY: 'undefined'
};

let log = '';
const child = spawn(process.execPath, ['server.js'], {
  cwd: backend,
  env: { ...process.env, ...env, PORT: String(port), BEANTAG_DB_PATH: path.join(tmp, 'server.sqlite') },
  stdio: ['ignore', 'pipe', 'pipe']
});
child.stdout.on('data', (d) => { log += d; });
child.stderr.on('data', (d) => { log += d; });

async function call(method, url, { token, body } = {}) {
  const res = await fetch(base + url, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(20000)
  });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch (_) {}
  return { status: res.status, json, text };
}

let seq = 0;
const PASSWORD = 'clave-de-prueba-1';
async function newUser(extra = {}) {
  const email = extra.email || `persona${++seq}.privada@example.com`;
  const res = await call('POST', '/api/auth/register', { body: { email, password: PASSWORD, name: 'Persona', ...extra } });
  assert.equal(res.status, 201, res.text);
  return { ...res.json, email };
}
const coffee = (id, extra = {}) => ({ id, name: `Café ${id}`, total_doses: 5, ...extra });

const tests = [];
const test = (name, fn) => tests.push([name, fn]);

// ---------- Datos ----------
test('guardados simultáneos: todos responden 201', async () => {
  const { token } = await newUser();
  const bean = { name: 'Simultáneo' };
  const recipe = { method: 'V60 (Filtrado)', dose_in_g: 15, water_total_g: 250 };
  const res = await Promise.all(Array.from({ length: 20 }, (_, i) =>
    call('POST', '/api/quick-recipes', { token, body: { bean: { name: `${bean.name} ${i}` }, recipe } })));
  assert.deepEqual([...new Set(res.map((r) => r.status))], [201]);
});

test('una importación fallida no borra lo que otra persona guardó a la vez', async () => {
  const a = await newUser();
  const b = await newUser();
  const many = Array.from({ length: 1500 }, (_, i) => coffee(`imp-${i}`, { remaining_doses: 5 }));
  const broken = { batches: [...many, coffee('imp-0', { remaining_doses: 5 })], recipes: [] };
  let importing = true;
  const imp = call('POST', '/api/backup/import', { token: a.token, body: broken }).finally(() => { importing = false; });
  const saved = [];
  for (let i = 0; importing && i < 400; i++) {
    const r = await call('POST', '/api/batches', { token: b.token, body: coffee(`propio-${i}`) });
    if (r.status === 201) saved.push(r.json.id);
  }
  assert.equal((await imp).status, 409);
  assert.ok(saved.length > 0, 'la prueba debe guardar algo durante la importación');
  const kept = new Set((await call('GET', '/api/batches', { token: b.token })).json.map((x) => x.id));
  assert.deepEqual(saved.filter((id) => !kept.has(id)), []);
});

// ---------- Cuentas ----------
test('nadie se registra con el correo de un administrador', async () => {
  const res = await call('POST', '/api/auth/register', { body: { email: ADMIN, password: PASSWORD } });
  assert.equal(res.status, 400);
});

test('la sesión deja de valer al borrar la cuenta', async () => {
  const { token } = await newUser();
  assert.equal((await call('DELETE', '/api/auth/account', { token })).status, 200);
  assert.equal((await call('GET', '/api/auth/me', { token })).status, 401);
  assert.equal((await call('POST', '/api/batches', { token, body: coffee('fantasma') })).status, 401);
});

test('cambiar la contraseña exige la actual y cierra las demás sesiones', async () => {
  const { token, email } = await newUser();
  const wrong = await call('POST', '/api/auth/password', { token, body: { current_password: 'otra-cosa-9', new_password: 'clave-nueva-22' } });
  assert.equal(wrong.status, 400);
  const ok = await call('POST', '/api/auth/password', { token, body: { current_password: PASSWORD, new_password: 'clave-nueva-22' } });
  assert.equal(ok.status, 200);
  assert.equal((await call('GET', '/api/auth/me', { token })).status, 401);
  assert.equal((await call('GET', '/api/auth/me', { token: ok.json.token })).status, 200);
  assert.equal((await call('POST', '/api/auth/login', { body: { email, password: 'clave-nueva-22' } })).status, 200);
});

test('vincular Google anula la contraseña que alguien puso antes', async () => {
  Object.assign(process.env, env, { BEANTAG_DB_PATH: path.join(tmp, 'google.sqlite') });
  const { getDb, initDb } = require('./database.js');
  const { upsertGoogleUser } = require('./server.js');
  await initDb();
  const db = await getDb();
  await db.run("INSERT INTO users (email, password_hash, name) VALUES ('v@example.com', 'hash-ajeno', 'V')");
  const user = await upsertGoogleUser(db, { email: 'V@example.com', name: 'V', sub: 'g-1' });
  const row = await db.get('SELECT * FROM users WHERE id = ?', [user.id]);
  assert.equal(row.google_id, 'g-1');
  assert.equal(row.password_hash, null);
  assert.equal(row.token_version, 1);
});

// ---------- Privacidad ----------
test('una preparación rápida no es pública', async () => {
  const { token } = await newUser();
  const r = await call('POST', '/api/quick-recipes', { token, body: { bean: { name: 'Rápida' }, recipe: { method: 'V60 (Filtrado)', dose_in_g: 15, water_total_g: 250 } } });
  assert.equal(r.status, 201, r.text);
  assert.equal((await call('GET', `/api/batches/${r.json.batch_id}`)).status, 404);
  assert.equal((await call('GET', `/api/batches/${r.json.batch_id}`, { token })).status, 200);
});

test('el dueño puede ocultar un café y volver a mostrarlo; otra cuenta no', async () => {
  const { token } = await newUser();
  const other = await newUser();
  const { json: { id } } = await call('POST', '/api/batches', { token, body: coffee('visible') });
  assert.equal((await call('GET', `/api/batches/${id}`)).status, 200);
  assert.equal((await call('PATCH', `/api/batches/${id}/visibility`, { token: other.token, body: { is_public: false } })).status, 403);
  assert.equal((await call('PATCH', `/api/batches/${id}/visibility`, { token, body: {} })).status, 400);
  assert.equal((await call('PATCH', `/api/batches/${id}/visibility`, { token, body: { is_public: false } })).status, 200);
  assert.equal((await call('GET', `/api/batches/${id}`)).status, 404);
  // Editar otros datos no debe volver a publicarlo
  assert.equal((await call('PUT', `/api/batches/${id}`, { token, body: { name: 'Editado' } })).status, 200);
  assert.equal((await call('GET', `/api/batches/${id}`)).status, 404);
  assert.equal((await call('PATCH', `/api/batches/${id}/visibility`, { token, body: { is_public: true } })).status, 200);
  assert.equal((await call('GET', `/api/batches/${id}`)).status, 200);
});

test('el invitado nunca lee parte del correo del dueño', async () => {
  const { token, email } = await newUser({ name: '' });
  const { json: { id } } = await call('POST', '/api/batches', { token, body: coffee('sin-nombre') });
  const guest = await call('GET', `/api/batches/${id}`);
  assert.equal(guest.json.host_name, 'Barista BeanTag');
  assert.ok(!guest.text.includes(email.split('@')[0]));
});

test('restaurar un respaldo conserva los cafés privados', async () => {
  const { token } = await newUser();
  const { json: { id } } = await call('POST', '/api/batches', { token, body: coffee('secreto', { is_public: false }) });
  const backup = (await call('GET', '/api/backup/export', { token })).json;
  assert.equal((await call('POST', '/api/backup/import', { token, body: { ...backup, mode: 'replace' } })).status, 200);
  assert.equal((await call('GET', `/api/batches/${id}`)).status, 404);
  const after = (await call('GET', `/api/batches/${id}`, { token })).json;
  assert.equal(after.share_token, backup.batches[0].share_token);
});

test('las preparaciones rápidas antiguas pasan a privadas al actualizar', async () => {
  const file = path.join(tmp, 'antigua.sqlite');
  process.env.BEANTAG_DB_PATH = file;
  const { getDb, initDb } = require('./database.js');
  await initDb();
  const db = await getDb();
  await db.run("INSERT INTO batches (id, name, producer, total_doses, remaining_doses, is_public) VALUES ('qb-x', 'x', 'x', 1, 0, 1), ('normal', 'x', 'x', 1, 1, 1)");
  await db.exec('PRAGMA user_version = 2;');
  await initDb();
  const rows = await db.all('SELECT id, is_public FROM batches ORDER BY id');
  assert.deepEqual(rows.map((r) => [r.id, r.is_public]), [['normal', 1], ['qb-x', 0]]);
});

test('hay páginas de privacidad y condiciones', async () => {
  for (const [page, words] of [['privacidad', ['Groq', 'Gemini', 'Google', 'Eliminar mi cuenta', 'enlace']], ['terminos', ['orientativas']]]) {
    const html = fs.readFileSync(path.join(root, 'frontend', 'public', `${page}.html`), 'utf8');
    for (const w of words) assert.ok(html.includes(w), `${page}: falta "${w}"`);
  }
});

// ---------- Recetas ----------
const { parseStages } = await import('../frontend/src/utils/brewStages.js');
const grinders = await import('../frontend/src/utils/grinders.js');
const { normalizeRecipe } = require('./aiEngine.js');

for (const [method, dose, ratio, max] of [
  ['AeroPress', 25, 16, 250],
  ['AeroPress Go', 20, 15, 210],
  ['Hario Switch', 30, 15, 350],
  ['NextLevel Pulsar Mini', 27, 16.67, 400]
]) {
  test(`${method}: la guía no pasa de ${max} g en la cámara y completa el agua en la taza`, () => {
    const total = Math.round(dose * ratio);
    const stages = parseStages({ method, dose_in_g: dose, ratio: `1:${ratio}` });
    const bypass = stages.filter((s) => /bypass/i.test(s.label));
    const chamber = stages.filter((s) => !/bypass/i.test(s.label));
    assert.equal(bypass.length, 1);
    assert.equal(Math.max(...chamber.map((s) => s.total_water_g)), max);
    assert.equal(chamber.reduce((n, s) => n + s.water_g, 0), max);
    assert.equal(stages.at(-1), bypass[0]);
    assert.equal(bypass[0].water_g, total - max);
    assert.equal(bypass[0].total_water_g, total);
    assert.ok(bypass[0].startSec >= chamber.at(-1).endSec);
  });
}

test('AeroPress: respeta un bypass que ya venía en la receta', () => {
  const pours = [
    { label: 'Vertido', phase_type: 'pour', water_g: 240, start_sec: 0, end_sec: 15 },
    { label: 'Prensado', phase_type: 'press', water_g: 0, start_sec: 15, end_sec: 45 },
    { label: 'Bypass en Taza', phase_type: 'pour', water_g: 160, start_sec: 45, end_sec: 60 }
  ];
  const stages = parseStages({ method: 'AeroPress', pours });
  assert.deepEqual(stages.map((s) => [s.water_g, s.total_water_g]), [[240, 240], [0, 240], [160, 400]]);
});

test('AeroPress: con poca agua no aparece ningún bypass', () => {
  const stages = parseStages({ method: 'AeroPress', dose_in_g: 15, ratio: '1:14' });
  assert.equal(stages.length, 4);
  assert.equal(stages.at(-1).total_water_g, 210);
});

test('J-Max: el ajuste 2.0.3 se lee como 2.0.3', () => {
  assert.deepEqual(grinders.parseJmaxDial('J-Max: 2.0.3'), { rot: 2, num: 0, click: 3 });
  assert.deepEqual(grinders.parseJmaxDial('2.2.5 (~706 µm)'), { rot: 2, num: 2, click: 5 });
  assert.equal(grinders.parseJmaxDial('Comandante: 24 clics'), null);
});

test('J-Max: bajar de 20 a 18 g apenas cambia la molienda inicial', () => {
  const jmax = grinders.getGrinderConfig('jmax');
  const from = grinders.DEFAULT_JMAX_DIAL;
  assert.equal(from.rot, jmax.defaultRot);
  assert.equal(from.num, jmax.defaultNum);
  const to = grinders.scaleGrinderSettingForDose('jmax', from, 20, 18, 'NextLevel Pulsar Mini').newVal;
  const um = (d) => jmax.calculateMicrons(d.rot, d.num, d.click);
  assert.ok(Math.abs(um(to) - um(from)) < 40, `${um(from)} -> ${um(to)} µm`);
});

for (const [method, dose, water, min, max] of [
  ['V60 (Filtrado)', 15, 1500, 12, 20],
  ['V60 (Filtrado)', 15, 60, 12, 20],
  ['Espresso', 18, 400, 1, 4],
  ['Cafetera Moka', 18, 900, 6, 13]
]) {
  test(`IA: ${method} con ${dose} g y ${water} g de agua se corrige`, () => {
    const pours = [{ label: 'Bloom', phase_type: 'bloom', water_g: 45, start_sec: 0, end_sec: 40 }, { label: 'Vertido', phase_type: 'pour', water_g: water - 45, start_sec: 40, end_sec: 120 }];
    const r = normalizeRecipe({ method, dose_in_g: dose, water_total_g: water, temperature: 93, grind_microns: '700', pours }, method, dose, 'jmax', {});
    const ratio = r.water_total_g / dose;
    assert.ok(ratio >= min && ratio <= max, `1:${ratio}`);
    assert.equal(r.pours.at(-1).total_water_g, r.water_total_g);
  });
}

test('IA: una receta razonable no se toca', () => {
  const r = normalizeRecipe({ water_total_g: 240, temperature: 93, grind_microns: '700' }, 'V60 (Filtrado)', 15, 'jmax', {});
  assert.equal(r.water_total_g, 240);
});

test('IA: un espresso de 100 segundos se corrige', () => {
  const pours = [{ label: 'Pre-infusión', phase_type: 'preinfusion', water_g: 6, start_sec: 0, end_sec: 10 }, { label: 'Extracción', phase_type: 'extraction', water_g: 30, start_sec: 10, end_sec: 100 }];
  const r = normalizeRecipe({ water_total_g: 36, temperature: 93, grind_microns: '300', pours }, 'Espresso', 18, 'jmax', {});
  assert.ok(r.pours.at(-1).end_sec <= 60, `${r.pours.at(-1).end_sec} s`);
});

let failed = 0;
try {
  for (let i = 0; ; i++) {
    const up = await fetch(`${base}/api/health`).then((r) => r.ok, () => false);
    if (up) break;
    if (i > 60 || child.exitCode !== null) throw new Error(`El servidor no arrancó\n${log}`);
    await new Promise((r) => setTimeout(r, 150));
  }
  for (const [name, fn] of tests) {
    try {
      await fn();
      console.log(`ok    ${name}`);
    } catch (err) {
      failed++;
      console.log(`FALLO ${name}\n      ${String(err.message).split('\n').slice(0, 6).join('\n      ')}`);
    }
  }
} catch (err) {
  failed++;
  console.error(err.message);
} finally {
  child.kill();
  fs.rmSync(tmp, { recursive: true, force: true });
}
console.log(failed ? `${failed} de ${tests.length} fallan` : `Todo correcto (${tests.length})`);
process.exit(failed ? 1 : 0);
