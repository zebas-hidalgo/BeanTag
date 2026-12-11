import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { decidir, duenoDe, segmentosBash } from '../../.claude/hooks/lib/guardia.mjs';

const raiz = process.cwd();
const config = JSON.parse(fs.readFileSync(path.join(raiz, '.claude/agencia/propiedad.json'), 'utf8'));
const d = (agente, modo, herramienta, entrada, extra = {}) =>
  decidir({ agente, modo, herramienta, entrada, config, extra, raiz });
const edit = (agente, modo, file, extra) => d(agente, modo, 'Edit', { file_path: file }, extra);
const bash = (agente, modo, command) => d(agente, modo, 'Bash', { command });

test('sesion principal siempre pasa', () => {
  assert.equal(d(null, 'reunion', 'Write', { file_path: 'backend/server.js' }).permitir, true);
});
test('agente desconocido pasa', () => {
  assert.equal(d('Explore', 'ejecucion', 'Write', { file_path: 'backend/server.js' }).permitir, true);
});
test('reunion bloquea edicion propia', () => {
  assert.equal(edit('ui', 'reunion', 'frontend/src/styles/tokens.css').permitir, false);
});
test('ejecucion permite propia', () => {
  assert.equal(edit('ui', 'ejecucion', 'frontend/src/styles/tokens.css').permitir, true);
});
test('ejecucion bloquea ajena', () => {
  const r = edit('ui', 'ejecucion', 'backend/server.js');
  assert.equal(r.permitir, false);
  assert.ok(r.motivo.includes('barista'));
});
test('off se comporta como ejecucion', () => {
  assert.equal(edit('ui', 'off', 'backend/server.js').permitir, false);
  assert.equal(edit('ui', 'off', 'frontend/src/styles/tokens.css').permitir, true);
});
test('glob mas especifico gana', () => {
  assert.equal(duenoDe('frontend/src/components/NfcToolsModal.jsx', config), 'invitado-nfc');
  assert.equal(duenoDe('frontend/src/components/wrapped/X.jsx', config), 'marca');
  assert.equal(duenoDe('frontend/src/components/Inventory.jsx', config), 'ux-ritual');
  assert.equal(duenoDe('backend/package.json', config), 'arquitectura-ios');
  assert.equal(duenoDe('backend/server.js', config), 'barista');
  assert.equal(duenoDe('frontend/src/utils/grinders.js', config), 'barista');
  assert.equal(duenoDe('frontend/src/utils/api.js', config), 'arquitectura-ios');
  assert.equal(duenoDe('nada/por/aqui.txt', config), null);
});
test('asignacion extra', () => {
  assert.equal(edit('ux-ritual', 'ejecucion', 'docs/x.md', { 'ux-ritual': ['docs/x.md'] }).permitir, true);
  assert.equal(edit('ux-ritual', 'ejecucion', 'docs/x.md').permitir, false);
});
test('ruta fuera del repo', () => {
  assert.equal(d('ui', 'ejecucion', 'Write', { file_path: '../../etc/x' }).permitir, false);
  assert.equal(d('ui', 'ejecucion', 'Write', { file_path: '/tmp/x' }).permitir, false);
  assert.equal(edit('ui', 'ejecucion', 'frontend/src/styles/../../../backend/server.js').permitir, false);
});
test('bash encadenado', () => {
  assert.equal(bash('barista', 'ejecucion', 'ls && git commit -m x').permitir, false);
  assert.equal(bash('barista', 'ejecucion', 'bash -c "git push"').permitir, false);
  assert.equal(bash('barista', 'ejecucion', 'echo $(./deploy.sh)').permitir, false);
  assert.equal(bash('barista', 'ejecucion', 'sh deploy.sh').permitir, false);
});
test('npm install', () => {
  assert.equal(bash('barista', 'ejecucion', 'npm install').permitir, false);
  assert.equal(bash('arquitectura-ios', 'ejecucion', 'npm install').permitir, true);
});
test('reunion bash solo lectura', () => {
  assert.equal(bash('barista', 'reunion', 'grep -n x backend/server.js').permitir, true);
  assert.equal(bash('barista', 'reunion', 'echo x > a.txt').permitir, false);
  assert.equal(bash('barista', 'reunion', 'sed -i s/a/b/ f').permitir, false);
});
test('verifier', () => {
  assert.equal(bash('verifier', 'ejecucion', 'npm run build-frontend').permitir, true);
  assert.equal(bash('verifier', 'ejecucion', "node --test 'scripts/agencia/**/*.test.mjs'").permitir, true);
  assert.equal(bash('verifier', 'ejecucion', 'npm run dev').permitir, false);
});
test('segmentosBash', () => {
  assert.deepEqual(segmentosBash('a && b; c | d'), ['a', 'b', 'c', 'd']);
  assert.ok(segmentosBash('bash -c "git push"').includes('git push'));
});

test('git con opciones globales, deploy por ruta y npm con flags', () => {
  for (const c of ['git -C frontend commit -m x', 'git -c k=v commit', '/Users/x/proyecto/deploy.sh', 'source deploy.sh', '. deploy.sh', 'npm --prefix frontend install', 'npm add x', 'ls `git push`']) {
    assert.equal(bash('barista', 'ejecucion', c).permitir, false, c);
  }
  assert.equal(bash('arquitectura-ios', 'ejecucion', 'npm --prefix frontend install').permitir, true);
  assert.equal(bash('barista', 'ejecucion', 'git -C frontend status').permitir, true);
});

function cli(stdin, tmpRaiz) {
  return spawnSync('node', ['.claude/hooks/guardia-propiedad.mjs', '--agente', 'ui'], {
    input: stdin,
    encoding: 'utf8',
    env: { ...process.env, CLAUDE_PROJECT_DIR: tmpRaiz },
  });
}
test('CLI', () => {
  const tmpRaiz = fs.mkdtempSync(path.join(os.tmpdir(), 'guardia-'));
  fs.mkdirSync(path.join(tmpRaiz, '.claude/agencia'), { recursive: true });
  fs.writeFileSync(path.join(tmpRaiz, '.claude/agencia/modo'), 'ejecucion\n');
  fs.copyFileSync(path.join(raiz, '.claude/agencia/propiedad.json'), path.join(tmpRaiz, '.claude/agencia/propiedad.json'));
  const r = cli(JSON.stringify({ tool_name: 'Write', tool_input: { file_path: 'backend/server.js' }, cwd: process.cwd() }), tmpRaiz);
  assert.equal(r.status, 0);
  const out = JSON.parse(r.stdout);
  assert.equal(out.hookSpecificOutput.permissionDecision, 'deny');
  assert.equal(out.hookSpecificOutput.hookEventName, 'PreToolUse');
  const ok = cli(JSON.stringify({ tool_name: 'Write', tool_input: { file_path: 'frontend/src/styles/a.css' } }), tmpRaiz);
  assert.equal(ok.status, 0);
  assert.equal(ok.stdout, '');
  const bad = cli('no es json{', tmpRaiz);
  assert.equal(bad.status, 0);
  assert.equal(bad.stdout, '');
});

test('CLI modo ausente o desconocido se comporta como off', () => {
  for (const modo of [null, 'reunión']) {
    const tmpRaiz = fs.mkdtempSync(path.join(os.tmpdir(), 'guardia-'));
    fs.mkdirSync(path.join(tmpRaiz, '.claude/agencia'), { recursive: true });
    if (modo) fs.writeFileSync(path.join(tmpRaiz, '.claude/agencia/modo'), modo);
    fs.copyFileSync(path.join(raiz, '.claude/agencia/propiedad.json'), path.join(tmpRaiz, '.claude/agencia/propiedad.json'));
    const mk = (f) => JSON.stringify({ tool_name: 'Write', tool_input: { file_path: f } });
    assert.equal(cli(mk('frontend/src/styles/a.css'), tmpRaiz).stdout, '');
    const r = cli(mk('backend/server.js'), tmpRaiz);
    assert.equal(JSON.parse(r.stdout).hookSpecificOutput.permissionDecision, 'deny');
  }
});
