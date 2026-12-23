// What the companion says when "Preparar" opens (no React). One true thing at a time, never guilt.

const TASTE_KEY = 'beantag-last-taste';
const DAY = 86400000;
const TASTE_LASTS_DAYS = 14;
const BACK_AFTER_DAYS = 7;

// How the last cup came out, on this device and for this account only
export function currentOwner() {
  try {
    return String(JSON.parse(localStorage.getItem('beantag-user') || 'null')?.id ?? 'guest');
  } catch {
    return 'guest';
  }
}

export function rememberTaste({ taste, action, method }) {
  try {
    localStorage.setItem(TASTE_KEY, JSON.stringify({ taste, action, method, at: Date.now(), owner: currentOwner() }));
  } catch { /* without storage it simply will not remember */ }
}

export function forgetTaste() {
  try { localStorage.removeItem(TASTE_KEY); } catch { /* nothing to forget */ }
}

export function readLastTaste() {
  try {
    const saved = JSON.parse(localStorage.getItem(TASTE_KEY) || 'null');
    return saved && saved.owner === currentOwner() ? saved : null;
  } catch {
    return null;
  }
}

// Always relative to that cup, so it holds even if the recipe on screen is already adjusted
const CHANGE = {
  finer: 'un poco más fino que entonces',
  coarser: 'un poco más grueso que entonces',
  hotter: 'con agua más caliente',
  cooler: 'con agua menos caliente',
  stronger: 'con un poco menos de agua',
  even: 'repartiendo mejor el café'
};
const RESULT = { sour: 'ácida', bitter: 'amarga', balanced: 'casi lista' };

const VOICE = {
  cat: {
    hello: ['Buenos días, en calma.', 'Buenas tardes, sin prisa.', 'Buenas noches, en silencio.'],
    fix: (r, c) => `La última quedó ${r}. Hoy, ${c}.`,
    good: 'La última quedó redonda. Repitamos, sin tocar nada.',
    streak: (n) => `${n} días seguidos de ritual. Con calma, otro más.`,
    today: 'El de hoy ya está. Otro, solo si apetece.',
    back: 'Qué bueno verte. La barra sigue en su sitio.'
  },
  fox: {
    hello: ['¡Buenos días! ¿Qué probamos?', '¡Buenas tardes! ¿Qué exploramos?', '¡Buenas noches! ¿Algo suave?'],
    fix: (r, c) => `¡Pista! La última salió ${r}. Probemos ${c}.`,
    good: '¡La última estuvo increíble! ¿La repetimos?',
    streak: (n) => `¡${n} días seguidos descubriendo sabores!`,
    today: 'Hoy ya cazamos una taza. ¿Vamos por otra nota?',
    back: '¡Volviste! Tengo ganas de oler algo nuevo.'
  },
  shiba: {
    hello: ['¡Buenos días! ¡Qué alegría!', '¡Buenas tardes! ¿Cafecito?', '¡Buenas noches! Aquí estoy.'],
    fix: (r, c) => `La última nos quedó ${r}. ¡Hoy, ${c}!`,
    good: '¡La última quedó riquísima! ¿Otra igualita?',
    streak: (n) => `¡Llevamos ${n} días seguidos juntos!`,
    today: '¡Hoy ya tomamos café juntos! Si quieres otro, voy.',
    back: '¡Eres tú! ¡Qué gusto verte otra vez!'
  },
  owl: {
    hello: ['Buenos días. Todo en orden.', 'Buenas tardes. Todo calibrado.', 'Buenas noches. Es mi hora.'],
    fix: (r, c) => `Registro anterior: taza ${r}. Corrección: ${c}.`,
    good: 'Registro anterior: equilibrada. Conviene repetir los valores.',
    streak: (n) => `${n} días consecutivos. Constancia medible.`,
    today: 'Taza de hoy registrada. Otra es opcional.',
    back: 'De vuelta en la barra. Tus valores siguen aquí.'
  },
  bear: {
    hello: ['Buenos días… ya voy.', 'Buenas tardes, ponte a gusto.', 'Buenas noches, abrígate.'],
    fix: (r, c) => `Mmm, la última salió ${r}. Vamos ${c}.`,
    good: 'La última me supo a gloria. Otra igual, ¿sí?',
    streak: (n) => `${n} días seguidos al calor de una taza.`,
    today: 'Ya tomamos el de hoy. Podemos quedarnos un rato.',
    back: 'Te guardé el sitio calentito.'
  },
  crow: {
    hello: ['Buenos días. Llegué primero.', 'Buenas tardes. Te vi llegar.', 'Buenas noches. Vista atenta.'],
    fix: (r, c) => `Lo anoté: la última, ${r}. Ahora, ${c}.`,
    good: 'Lo anoté: la última, impecable. Misma receta.',
    streak: (n) => `Conté ${n} días seguidos. Buen ritmo.`,
    today: 'Vi la taza de hoy. ¿Una segunda ronda?',
    back: 'Te reconocí desde lejos. ¿Empezamos?'
  }
};

const plain = (method) => String(method || '').replace(/\s*\(.*\)\s*$/, '').trim().toLowerCase();

export function getHostGreeting({ companionId, method, now = new Date(), stats, lastBrewAt, lastTaste }) {
  const voice = VOICE[companionId] || VOICE.cat;
  const hour = now.getHours();
  const title = voice.hello[hour >= 5 && hour < 12 ? 0 : hour >= 12 && hour < 20 ? 1 : 2];
  const say = (kind, line) => ({ title, kind, line });

  const remembered = lastTaste
    && plain(lastTaste.method) === plain(method)
    && now.getTime() - lastTaste.at < TASTE_LASTS_DAYS * DAY;
  if (remembered && CHANGE[lastTaste.action]) {
    return say('fix', voice.fix(RESULT[lastTaste.taste] || RESULT.balanced, CHANGE[lastTaste.action]));
  }
  if (stats?.brewedToday) return say('today', voice.today);
  if (stats?.currentStreakDays >= 2) return say('streak', voice.streak(stats.currentStreakDays));
  if (remembered && lastTaste.action === 'repeat') return say('good', voice.good);
  if (lastBrewAt && now.getTime() - lastBrewAt >= BACK_AFTER_DAYS * DAY) return say('back', voice.back);
  return say('hello', null);
}
