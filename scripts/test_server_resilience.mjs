// Una petición mal formada nunca debe tumbar el backend.
// Arranca server.js en un proceso aparte con una base temporal y sin claves de IA.
// Uso: node scripts/test_server_resilience.mjs
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const backend = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'backend');
const jwt = createRequire(path.join(backend, 'package.json'))('jsonwebtoken');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'beantag-resilience-'));
const port = 20000 + Math.floor(Math.random() * 20000);
const base = `http://127.0.0.1:${port}`;
const secret = 'test-only-'.repeat(6);

const child = spawn(process.execPath, ['server.js'], {
  cwd: backend,
  env: {
    ...process.env,
    PORT: String(port),
    BEANTAG_DB_PATH: path.join(tmp, 'test.sqlite'),
    JWT_SECRET: secret,
    // El servidor trata "undefined" como clave ausente; así no usa las del .env
    GROQ_API_KEY: 'undefined',
    GEMINI_API_KEY: 'undefined'
  },
  stdio: ['ignore', 'pipe', 'pipe']
});
let log = '';
child.stdout.on('data', (d) => { log += d; });
child.stderr.on('data', (d) => { log += d; });

const auth = { Authorization: `Bearer ${jwt.sign({ id: 1, email: 'test@example.com' }, secret)}` };

async function send(name, url, body, headers = {}) {
  let res;
  try {
    res = await fetch(base + url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: typeof body === 'string' ? body : JSON.stringify(body),
      signal: AbortSignal.timeout(8000)
    });
  } catch (err) {
    throw new Error(`${name}: sin respuesta (${err.message}); proceso ${child.exitCode === null ? 'vivo' : `caído, código ${child.exitCode}`}`);
  }
  const text = await res.text();
  const health = await fetch(`${base}/api/health`, { signal: AbortSignal.timeout(3000) });
  assert.equal(health.status, 200, `${name}: el servidor dejó de responder`);
  console.log(`ok ${name} -> ${res.status}`);
  return { status: res.status, text, json: () => JSON.parse(text) };
}

try {
  for (let i = 0; ; i++) {
    const up = await fetch(`${base}/api/health`).then((r) => r.ok, () => false);
    if (up) break;
    if (i > 60 || child.exitCode !== null) throw new Error('El servidor no arrancó');
    await new Promise((r) => setTimeout(r, 150));
  }

  assert.equal((await send('grinder numérico', '/api/recommend-recipe', { grinder: 1 })).status, 200);
  assert.equal((await send('method numérico', '/api/recommend-recipe', { method: 123, optimize_min_dose: true, target_water_g: 250 })).status, 200);
  assert.ok((await send('batch con tipos raros', '/api/recommend-recipe', { batch: { grinder: {}, origin: 5, process: [], altitude: {} } })).status < 600);
  assert.equal((await send('rack con nombre numérico', '/api/racks', { name: {} }, auth)).status, 400);

  const malformed = await send('JSON mal formado', '/api/recommend-recipe', '{"grinder":');
  assert.equal(malformed.status, 400);
  assert.ok(malformed.json().error, 'debe responder JSON con error');
  assert.ok(!/node_modules|server\.js/.test(malformed.text), 'no debe filtrar rutas internas');

  console.log('Todo correcto');
} catch (err) {
  console.error('FALLO:', err.message);
  console.error(log.split('\n').slice(-12).join('\n'));
  process.exitCode = 1;
} finally {
  child.kill();
  fs.rmSync(tmp, { recursive: true, force: true });
}
