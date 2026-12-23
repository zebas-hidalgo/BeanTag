// How the companion answers the rating: a face for the taste and, in its own words,
// the same change the correction card shows (no React).

const REACT = {
  cat: { sour: 'Mmm… punzante.', bitter: 'Uf, amargo.', almost: 'Muy cerca.', balanced: 'Así, en calma. Perfecto.' },
  fox: { sour: '¡Uy, qué chispa ácida!', bitter: '¡Brrr, amargo!', almost: '¡Casi lo atrapamos!', balanced: '¡Eso! ¡Se notan los sabores!' },
  shiba: { sour: '¡Ay, qué acidito!', bitter: '¡Puaj! Pero tranqui.', almost: '¡Casi, casi!', balanced: '¡Qué rico nos quedó!' },
  owl: { sour: 'Acidez por encima.', bitter: 'Amargor por encima.', almost: 'Margen mínimo.', balanced: 'Equilibrio confirmado.' },
  bear: { sour: 'Uy, me frunció el hocico.', bitter: 'Grr, áspero.', almost: 'Va por buen camino.', balanced: 'Mmm… redondo y dulce.' },
  crow: { sour: '¡Crac! Ácido.', bitter: 'Amargo. Lo noté al instante.', almost: 'Falta un detalle.', balanced: 'Ni un detalle fuera de sitio.' }
};

const ADVISE = {
  cat: {
    finer: 'Muele un poco más fino.', coarser: 'Muele un poco más grueso.', hotter: 'Agua un poco más caliente.', cooler: 'Agua un poco menos caliente.',
    stronger: 'Un poco menos de agua.', even: 'Reparte el café con calma.', repeat: 'No toques nada.'
  },
  fox: {
    finer: 'Prueba más fino y saldrá el dulzor.', coarser: 'Prueba más grueso y se aclara.', hotter: 'Probemos con agua más caliente.', cooler: 'Probemos con agua menos caliente.',
    stronger: 'Con menos agua se sentirá más.', even: 'Reparte mejor el café y verás.', repeat: 'Guarda esta receta.'
  },
  shiba: {
    finer: 'Mañana, un pelín más fino.', coarser: 'Mañana, un pelín más grueso.', hotter: 'Mañana, agua más calentita.', cooler: 'Mañana, agua menos caliente.',
    stronger: 'Mañana, un poquito menos de agua.', even: 'Mañana lo repartimos más parejo.', repeat: '¡Mañana igualito!'
  },
  owl: {
    finer: 'Ajuste: molienda más fina.', coarser: 'Ajuste: molienda más gruesa.', hotter: 'Ajuste: más temperatura.', cooler: 'Ajuste: menos temperatura.',
    stronger: 'Ajuste: menos agua.', even: 'Ajuste: distribución pareja.', repeat: 'Repite los mismos valores.'
  },
  bear: {
    finer: 'Más fino, y ganará dulzor.', coarser: 'Más grueso, y se suaviza.', hotter: 'Agua más caliente, sin miedo.', cooler: 'Deja que el agua baje un poco.',
    stronger: 'Menos agua, y tendrá más cuerpo.', even: 'Acomoda bien el café, sin prisa.', repeat: 'Otra igual, por favor.'
  },
  crow: {
    finer: 'Cierra la molienda, apenas.', coarser: 'Abre la molienda, apenas.', hotter: 'Sube un poco la temperatura.', cooler: 'Baja un poco la temperatura.',
    stronger: 'Recorta un poco el agua.', even: 'Revisa que el café quede parejo.', repeat: 'Anótala y repite.'
  }
};

export const TASTE_ACTIONS = Object.keys(ADVISE.cat);

// Grinder corrections say it in clicks or degrees; ground coffee only names the problem
const BY_DIAGNOSIS = {
  sour: 'hotter',
  bitter: 'cooler',
  thin: 'stronger',
  'under-concentrated': 'stronger',
  channeling: 'even',
  balanced: 'repeat'
};

function getAction({ clickDelta, tempDelta, diagnosis }) {
  if (clickDelta) return clickDelta < 0 ? 'finer' : 'coarser';
  if (tempDelta) return tempDelta > 0 ? 'hotter' : 'cooler';
  return BY_DIAGNOSIS[diagnosis] || null;
}

export function getTasteReaction(companionId, feedback, correction) {
  const action = getAction(correction || {});
  const taste = feedback?.taste;
  const face = taste === 'sour' || taste === 'bitter' ? taste : (action === 'repeat' ? 'balanced' : 'almost');
  const id = REACT[companionId] ? companionId : 'cat';
  return {
    action,
    mood: { balanced: 'delight', almost: 'happy' }[face] || face,
    line: [REACT[id][face], ADVISE[id][action]].filter(Boolean).join(' ')
  };
}
