// What the companion does and says at each moment of the brew guide (no React).

// Moment of the brew → mood of TagoCompanion
export const GUIDE_MOODS = {
  ready: 'idle',
  pour: 'pouring',
  wait: 'idle',
  hands: 'thinking',
  press: 'pressing',
  soon: 'alert',
  paused: 'sleepy',
  done: 'happy'
};

// Methods where the machine moves the water, so the person is not pouring
const MACHINE = /moka|italiana|goteo|drip|espresso/;
const WARN_SECONDS = 5;

export function getGuideAct({ started, isActive, done, isPouring, stage, remaining, method }) {
  if (done) return 'done';
  if (!started && !isActive) return 'ready';
  if (!isActive) return 'paused';

  const phase = String(stage?.phase_type || '').toLowerCase();
  if (phase === 'press') return 'press';
  if (phase === 'agitation' || phase === 'ice_prep') return 'hands';
  if (isPouring && stage?.water_g > 0) {
    if (!MACHINE.test(String(method || '').toLowerCase())) return 'pour';
    if (phase === 'pour') return 'hands'; // filling the tank or the moka base
  }
  if (remaining <= WARN_SECONDS && stage?.duration >= 15) return 'soon';
  return 'wait';
}

// Short on purpose: the step card gives the instruction, the companion only keeps company.
const LINES = {
  cat: {
    ready: 'Cuando quieras. Sin prisa.',
    pour: 'Despacio, en silencio.',
    wait: 'Ahora trabaja el café.',
    hands: 'Con calma y buen pulso.',
    press: 'Suave. Sin forzar.',
    soon: 'Ya casi. Ojo al reloj.',
    paused: 'Descanso contigo.',
    done: 'Bien hecho. Respira el aroma.'
  },
  fox: {
    ready: '¿Qué notas saldrán hoy?',
    pour: '¡Mira cómo se abre!',
    wait: '¿Hueles eso?',
    hands: 'Esto cambia la taza, fíjate.',
    press: 'Escucha: el siseo avisa.',
    soon: '¡Ya viene lo siguiente!',
    paused: 'Guardo el rastro.',
    done: '¡A descubrir qué salió!'
  },
  shiba: {
    ready: '¡Vamos! Estoy contigo.',
    pour: '¡Así, vas muy bien!',
    wait: 'Esperamos juntos.',
    hands: 'Tú puedes, es facilito.',
    press: 'Poquito a poco…',
    soon: '¡Prepárate, ya casi!',
    paused: 'Aquí te espero.',
    done: '¡Lo lograste! Qué rico huele.'
  },
  owl: {
    ready: 'Todo medido. Tú das la señal.',
    pour: 'Flujo constante.',
    wait: 'Extracción en curso.',
    hands: 'Un gesto preciso basta.',
    press: 'Presión uniforme.',
    soon: 'Siguiente paso en segundos.',
    paused: 'Cronómetro detenido.',
    done: 'Tiempo cumplido. A catar.'
  },
  bear: {
    ready: 'Respira hondo y empezamos.',
    pour: 'Lento, que tome cuerpo.',
    wait: 'La paciencia endulza.',
    hands: 'Firme y sin apuro.',
    press: 'Con peso, no con fuerza.',
    soon: 'Ya casi, con calma.',
    paused: 'Una siestecita, entonces.',
    done: 'Listo. Sirve y disfruta el calor.'
  },
  crow: {
    ready: 'Barra despejada. Adelante.',
    pour: 'Ojo al centro.',
    wait: 'Observo cada cambio.',
    hands: 'Cuida el detalle.',
    press: 'Parejo, hasta el final.',
    soon: 'Ojo, viene un cambio.',
    paused: 'Vigilo mientras tanto.',
    done: 'Impecable. Anota lo que notes.'
  }
};

export function getGuideLine(companionId, act) {
  return (LINES[companionId] || LINES.cat)[act] || '';
}

// The closing scene. Grounds are dark enough for the cream text on top.
export const CELEBRATIONS = {
  cat: { title: 'El ritual está completo.', ground: '#0F6B70', scene: 'steam' },
  fox: { title: '¡A descubrir sus notas!', ground: '#B5331C', scene: 'petals' },
  shiba: { title: '¡Lo hicimos juntos!', ground: '#8A4F24', scene: 'beans' },
  owl: { title: 'Extracción completa.', ground: '#3E2720', scene: 'dial' },
  bear: { title: 'Hora de disfrutar el calor.', ground: '#5E4033', scene: 'cherries' },
  crow: { title: 'Hasta la última gota.', ground: '#2B414D', scene: 'feathers' }
};

// Only a brew that got to its last step, near its time. Stopping halfway goes straight to the rating.
export function shouldCelebrate({ elapsed, total, stageIndex, stageCount }) {
  return total > 0 && stageIndex >= stageCount - 1 && elapsed >= total * 0.75;
}
