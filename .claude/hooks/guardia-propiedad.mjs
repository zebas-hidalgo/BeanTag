#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { decidir } from './lib/guardia.mjs';

function leerJson(ruta, defecto) {
  try {
    return JSON.parse(fs.readFileSync(ruta, 'utf8'));
  } catch {
    return defecto;
  }
}

try {
  const args = process.argv.slice(2);
  const i = args.indexOf('--agente');
  const argAgente = i >= 0 ? args[i + 1] : undefined;
  const input = JSON.parse(fs.readFileSync(0, 'utf8'));
  const raiz = process.env.CLAUDE_PROJECT_DIR ?? input.cwd;
  const agencia = path.join(raiz, '.claude/agencia');
  const config = JSON.parse(fs.readFileSync(path.join(agencia, 'propiedad.json'), 'utf8'));
  let modo = 'off';
  try {
    const m = fs.readFileSync(path.join(agencia, 'modo'), 'utf8').trim();
    if (['reunion', 'ejecucion', 'off'].includes(m)) modo = m;
  } catch {}
  const extra = leerJson(path.join(agencia, 'asignaciones.json'), {}).extra ?? {};
  const r = decidir({
    agente: argAgente ?? input.agent_type ?? null,
    modo,
    herramienta: input.tool_name,
    entrada: input.tool_input,
    config,
    extra,
    raiz,
  });
  if (!r.permitir) {
    process.stdout.write(JSON.stringify({
      hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: r.motivo },
    }));
  }
} catch (e) {
  process.stderr.write(`guardia-propiedad: ${e?.stack ?? e}\n`);
}
process.exit(0);
