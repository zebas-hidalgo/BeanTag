import path from 'node:path';

const HERRAMIENTAS_EDICION = ['Edit', 'Write', 'MultiEdit', 'NotebookEdit'];
const LECTURA = /^(ls|cat|head|tail|grep|rg|find|wc|sort|uniq|diff|file|stat|pwd|echo)(\s|$)|^git\s+(log|diff|show|status|blame)(\s|$)|^node\s+scripts\/verify_/;
const PROHIBIDO = new RegExp([
  String.raw`^git(?:\s+(?:-C|-c)\s+\S+|\s+--?[\w-]+(?:=\S+)?)*\s+(?:commit|push|reset|checkout|rebase|merge|switch)\b`,
  String.raw`(?:^|\s)(?:sh|bash|source|\.)\s+(?:\S*\/)?deploy\.sh\b`,
  String.raw`^(?:\S*\/)deploy\.sh\b`,
  String.raw`^ssh\s`,
  String.raw`^scp\s`,
  String.raw`rm\s+-[a-z]*r[a-z]*f`,
  String.raw`rm\s+-[a-z]*f[a-z]*r`,
].join('|'));
const INSTALAR = /^npm(?:\s+--?[\w-]+(?:[=\s]\S+)?)*\s+(?:install|i|ci|add)\b/;

function expandirLlaves(glob) {
  const m = glob.match(/\{([^{}]*)\}/);
  if (!m) return [glob];
  const antes = glob.slice(0, m.index);
  const despues = glob.slice(m.index + m[0].length);
  return m[1].split(',').flatMap((alt) => expandirLlaves(antes + alt + despues));
}

const literales = (glob) => glob.replace(/[*?]/g, '').length;

export function duenoDe(rutaRel, config) {
  let mejor = null;
  let mejorPuntaje = -1;
  let empate = false;
  for (const [agente, globs] of Object.entries(config.propiedad ?? {})) {
    let puntaje = -1;
    for (const g of globs) {
      for (const alt of expandirLlaves(g)) {
        if (path.matchesGlob(rutaRel, alt)) puntaje = Math.max(puntaje, literales(alt));
      }
    }
    if (puntaje < 0) continue;
    if (puntaje > mejorPuntaje) {
      mejor = agente;
      mejorPuntaje = puntaje;
      empate = false;
    } else if (puntaje === mejorPuntaje) {
      empate = true;
    }
  }
  return empate ? null : mejor;
}

export function segmentosBash(cmd) {
  const salida = [];
  const visitar = (texto) => {
    const anidados = [];
    for (const m of texto.matchAll(/\b(?:ba)?sh\s+-c\s+(["'])([\s\S]*?)\1/g)) anidados.push(m[2]);
    for (const m of texto.matchAll(/\$\(([^()]*)\)/g)) anidados.push(m[1]);
    for (const m of texto.matchAll(/`([^`]*)`/g)) anidados.push(m[1]);
    for (const s of texto.split(/&&|\|\||;|\||\n/)) {
      const t = s.trim();
      if (t) salida.push(t);
    }
    anidados.forEach(visitar);
  };
  visitar(cmd);
  return [...new Set(salida)];
}

export function decidir({ agente, modo, herramienta, entrada, config, extra = {}, raiz }) {
  if (!agente || !config.especialistas.includes(agente)) return { permitir: true };
  entrada = entrada ?? {};

  if (HERRAMIENTAS_EDICION.includes(herramienta)) {
    const destino = entrada.file_path ?? entrada.notebook_path;
    if (!destino) return { permitir: false, motivo: 'Edición sin ruta de archivo.' };
    const rel = path.relative(raiz, path.resolve(raiz, destino));
    if (rel.startsWith('..') || path.isAbsolute(rel)) {
      return { permitir: false, motivo: `${destino} está fuera del repositorio.` };
    }
    if (modo === 'reunion') {
      return { permitir: false, motivo: 'Reunión en curso: los especialistas solo leen. Propón el cambio en tu postura.' };
    }
    const dueno = duenoDe(rel, config);
    if (dueno === agente || (extra[agente] ?? []).includes(rel)) return { permitir: true };
    return {
      permitir: false,
      motivo: `${rel} es de ${dueno ?? 'sin dueño'}. Derívalo a esa silla o pide al moderador asignarlo en el acta.`,
    };
  }

  if (herramienta === 'Bash') {
    const cmd = entrada.command ?? '';
    const segmentos = segmentosBash(cmd);
    for (const s of segmentos) {
      if (PROHIBIDO.test(s)) return { permitir: false, motivo: `Comando no permitido para especialistas: ${s}` };
      if (INSTALAR.test(s) && !(config.puedeInstalar ?? []).includes(agente)) {
        return { permitir: false, motivo: `${agente} no puede instalar dependencias: ${s}` };
      }
    }
    if (agente === 'verifier' || modo === 'reunion') {
      const prefijos = agente === 'verifier' ? config.verifierComandos ?? [] : [];
      const escribe = />|tee\s|sed\s+-i/.test(cmd);
      for (const s of segmentos) {
        const ok = !escribe && (LECTURA.test(s) || prefijos.some((p) => s.startsWith(p)));
        if (!ok) return { permitir: false, motivo: `Solo lectura en este modo: ${s}` };
      }
    }
  }
  return { permitir: true };
}
