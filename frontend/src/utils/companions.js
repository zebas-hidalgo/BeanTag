/**
 * BeanTag Companion System — A1 Bold 2D Vector Barista Companions.
 * Architecture ready to plug in future companions (e.g., bear, crow) seamlessly.
 */

const COMPANION_KEY = 'beantag-companion';
export const COMPANION_EVENT = 'beantag-companion-changed';

function buildMethodTips({ method, isMoka, isEspresso, grinderMode }, voice) {
  const thirdTip = grinderMode === 'specialty'
    ? (isEspresso ? voice.espressoAdjust : voice.grindAdjust)
    : voice.pregroundAdjust;

  if (isMoka) {
    return [voice.moka1, voice.moka2, thirdTip];
  }
  if (method === 'Prensa Francesa') {
    return [voice.french1, voice.french2, thirdTip];
  }
  if (isEspresso) {
    return [voice.espresso1, voice.espresso2, thirdTip];
  }
  if (method === 'Cafetera de Goteo') {
    return [voice.drip1, voice.drip2, thirdTip];
  }
  return [voice.pour1, voice.pour2, thirdTip];
}

export const COMPANIONS = [
  {
    id: 'cat',
    name: 'Kuro',
    species: 'Gato',
    trait: 'Sereno y metódico',
    tagline: 'Pausa, agua limpia y buen criterio de barra.',
    accent: '#0F6B70',
    imageFile: 'companion-cat.webp',
    blinkFile: 'companion-cat-blink.webp',
    curiousFile: 'companion-cat-curious.webp',
    happyFile: 'companion-cat-happy.webp',
    emptyTitle: 'Kuro te espera con la barra lista',
    streakNote: 'El ritual tranquilo es el que perdura.',
    getGreeting: ({ method, grinderName, grinderMode }) => (
      grinderMode === 'specialty'
        ? `Calma y buen pulso. Ajusto ${method} en ${grinderName}.`
        : `Sin apuro. Preparamos ${method} con tus medidas de casa.`
    ),
    getLoadingLine: ({ method }) => `Afinando ${method} en silencio…`,
    getReadyLine: () => 'Listo en barra. Sigue el reloj y disfruta el aroma.',
    getTips: (ctx) => buildMethodTips(ctx, {
      moka1: 'Llena la base con agua ya caliente hasta justo debajo de la válvula.',
      moka2: 'Nivela el café al ras sin prensar y cocina siempre a fuego bajo.',
      french1: 'Deja reposar en calma: no agites antes de servir y evitarás sedimento.',
      french2: 'A los 4 minutos rompe la costra suave y baja el émbolo despacio.',
      espresso1: 'Precalienta taza y portafiltro para que el shot mantenga dulzor.',
      espresso2: 'Apunta a un clásico 1:2 (18 g → 36 g) en unos 25–30 segundos.',
      drip1: 'Usa agua limpia y repite siempre la misma proporción para conocer tu taza.',
      drip2: 'Retira la jarra pronto de la placa caliente para evitar sabor cocido.',
      pour1: 'Empapa parejo todo el café en el primer vertido y espera medio minuto.',
      pour2: 'Vierte despacio en círculos suaves, sin lavar los bordes del filtro.',
      espressoAdjust: '¿Muy ácido o veloz? Cierra 1–2 clicks y vuelve a probar.',
      grindAdjust: 'Ácido → cierra 2 clicks. Amargo → abre 2 clicks. Un cambio a la vez.',
      pregroundAdjust: 'Si quedó muy intenso, suma un chorrito de agua caliente al servir.'
    })
  },
  {
    id: 'fox',
    name: 'Ren',
    species: 'Zorro',
    trait: 'Curioso y sensorial',
    tagline: 'Caza notas florales, tuestes claros y claridad en taza.',
    accent: '#C23B22',
    imageFile: 'companion-fox.webp',
    blinkFile: 'companion-fox-blink.webp',
    curiousFile: 'companion-fox-curious.webp',
    happyFile: 'companion-fox-happy.webp',
    emptyTitle: 'Ren busca el próximo origen',
    streakNote: 'Cada taza revela una nota distinta.',
    getGreeting: ({ method, grinderName, grinderMode }) => (
      grinderMode === 'specialty'
        ? `Exploremos ${method} en ${grinderName} buscando claridad y aroma.`
        : `Probemos qué notas esconde hoy tu ${method}.`
    ),
    getLoadingLine: ({ method }) => `Explorando aromas para ${method}…`,
    getReadyLine: () => 'Todo listo para descubrir las notas de esta taza.',
    getTips: (ctx) => buildMethodTips(ctx, {
      moka1: 'Agua caliente desde el inicio resalta el dulzor y evita notas quemadas.',
      moka2: 'Corta el fuego apenas asome el primer borboteo para guardar los aromáticos.',
      french1: 'Rompe la costra suavemente y huele: ahí aparece el perfil del grano.',
      french2: 'Deja decantar unos segundos tras presionar para una taza más limpia.',
      espresso1: 'En tuestes claros, un poco más de temperatura despierta la fruta.',
      espresso2: 'Observa el color del chorro y prueba el shot antes de mezclarlo.',
      drip1: 'Si usas filtros de papel, enjuágalos antes para eliminar sabor a celulosa.',
      drip2: 'Mueve ligeramente la jarra al final para unificar dulzor y acidez.',
      pour1: 'Un bloom generoso (2x–3x la dosis) abre notas florales y frutales.',
      pour2: 'Un vertido central suave mantiene la cama plana y la taza más brillante.',
      espressoAdjust: '¿Taza plana o ácida? Cierra 1–2 clicks para exprimir más dulzor.',
      grindAdjust: '¿Falta brillo? Ajusta un poco más fino. ¿Áspero al final? Abre 2 clicks.',
      pregroundAdjust: 'Sube 2°C si sabe ácido o baja 2°C si tapa el dulzor con amargor.'
    })
  },
  {
    id: 'shiba',
    name: 'Mochi',
    species: 'Shiba',
    trait: 'Cálido y constante',
    tagline: 'Tu ritual diario de café, simple y sin estrés.',
    accent: '#C88A55',
    imageFile: 'companion-shiba.webp',
    blinkFile: 'companion-shiba-blink.webp',
    curiousFile: 'companion-shiba-curious.webp',
    happyFile: 'companion-shiba-happy.webp',
    emptyTitle: 'Mochi guarda sitio para tu primer café',
    streakNote: 'Un buen hábito empieza con una sola taza.',
    getGreeting: ({ method, grinderName, grinderMode }) => (
      grinderMode === 'specialty'
        ? `¡Buen día! Preparamos ${method} con ${grinderName} sin complicarnos.`
        : `¡Vamos por tu taza! Te acompaño paso a paso en ${method}.`
    ),
    getLoadingLine: ({ method }) => `Preparando tu receta fácil de ${method}…`,
    getReadyLine: () => '¡Receta lista! Toca Empezar y yo llevo el ritmo contigo.',
    getTips: (ctx) => buildMethodTips(ctx, {
      moka1: 'Usa agua caliente y baja el fuego: es el secreto más simple de la Moka.',
      moka2: 'Cuando empiece a sonar, retírala y enfría un poco la base con agua.',
      french1: 'Pon agua, espera 4 minutos y sirve al tiro en tu taza favorita.',
      french2: 'Usar la misma cucharada todos los días te dará consistencia al instante.',
      espresso1: 'No cambies todo a la vez: mantén la misma dosis para pillarle el punto.',
      espresso2: 'Una taza tibia hace una diferencia enorme en el primer sorbo.',
      drip1: 'Tu cafetera hace magia con agua fresca y un filtro bien puesto.',
      drip2: 'Mejor preparar lo que vas a tomar ahora que recalentar después.',
      pour1: 'No hace falta ser perfecto: vierte tranquilo y disfruta el ritual.',
      pour2: 'Si el reloj se atrasa unos segundos, no pasa nada; sigue tu ritmo.',
      espressoAdjust: '¿Muy fuerte o rápido? Ajusta apenas 1 click y anota cómo salió.',
      grindAdjust: '¿Quedó agrio? Un poco más fino. ¿Muy amargo? Un poco más grueso.',
      pregroundAdjust: 'Si quedó muy cargado, agrega un chorrito de agua tibia y listo.'
    })
  },
  {
    id: 'owl',
    name: 'Noctis',
    species: 'Búho',
    trait: 'Preciso y técnico',
    tagline: 'Temperatura estable, tiempos exactos y cada click medido.',
    accent: '#3E2720',
    imageFile: 'companion-owl.webp',
    blinkFile: 'companion-owl-blink.webp',
    curiousFile: 'companion-owl-curious.webp',
    happyFile: 'companion-owl-happy.webp',
    emptyTitle: 'Sin registros todavía en la barra',
    streakNote: 'Consistencia térmica, resultado repetible.',
    getGreeting: ({ method, grinderName, grinderMode }) => (
      grinderMode === 'specialty'
        ? `Parámetros cargados para ${method} en ${grinderName}.`
        : `Control de tiempo y temperatura listo para ${method}.`
    ),
    getLoadingLine: ({ method }) => `Calculando curva de extracción para ${method}…`,
    getReadyLine: () => 'Curva calculada. Ejecuta cada tramo siguiendo el cronómetro.',
    getTips: (ctx) => buildMethodTips(ctx, {
      moka1: 'Arranca con agua caliente (~85–90°C) bajo la válvula para evitar sobre-extracción.',
      moka2: 'Retira al aparecer flujo rubio/espumoso y detén la presión enfriando la cámara.',
      french1: 'Controla el tiempo exacto de inmersión: 4:00 min + 1–2 min de decantación.',
      french2: 'Un vertido uniforme minimiza agitación turbulenta y finos en suspensión.',
      espresso1: 'Controla primero la relación masa/tiempo (1:2 en 25–30 s) antes de tocar temperatura.',
      espresso2: 'Distribución pareja del puck reduce canalización y acidez desequilibrada.',
      drip1: 'Mide siempre agua y dosis constantes para aislar cualquier desvío de sabor.',
      drip2: 'Si la infusión queda seca o amarga, reduce ligeramente la dosis o el tiempo.',
      pour1: 'Divide el agua en pulsos consistentes para estabilizar la temperatura del lecho.',
      pour2: 'Un drawdown demasiado rápido apunta a sub-extracción; registra tiempo total.',
      espressoAdjust: 'Flujo veloz/ácido → cierra 1–2 clicks. Flujo lento/amargo → abre 1–2 clicks.',
      grindAdjust: 'Modifica una sola variable por tanda: molienda primero, temperatura después.',
      pregroundAdjust: 'Sin molino, calibra extracción variando ±2°C y ±20 s de contacto.'
    })
  },
  {
    id: 'bear',
    name: 'Kuma',
    species: 'Oso',
    trait: 'Pausado y profundo',
    tagline: 'Amante del cuerpo denso, tuestes medios y mañanas sin prisa.',
    accent: '#6D4C3D',
    imageFile: 'companion-bear.webp',
    blinkFile: 'companion-bear-blink.webp',
    curiousFile: 'companion-bear-curious.webp',
    happyFile: 'companion-bear-happy.webp',
    emptyTitle: 'Kuma calienta el agua mientras llegan tus granos',
    streakNote: 'Paciencia y fuego bajo dan la mejor taza.',
    getGreeting: ({ method, grinderName, grinderMode }) => (
      grinderMode === 'specialty'
        ? `Tomémonos un momento. Calibro ${method} en ${grinderName} para cuerpo y dulzor.`
        : `Calma ante todo. Preparamos ${method} con textura rica y redonda.`
    ),
    getLoadingLine: ({ method }) => `Buscando cuerpo y dulzor para ${method}…`,
    getReadyLine: () => 'Receta lista. Respira hondo, sirve despacio y disfruta el calor.',
    getTips: (ctx) => buildMethodTips(ctx, {
      moka1: 'Fuego muy suave y agua tibia-caliente: así logras crema espesa sin amargor.',
      moka2: 'No presiones el café en el embudo; basta nivelarlo con calma al ras.',
      french1: 'Una molienda firme y 4 minutos enteros entregan textura achocolatada.',
      french2: 'Retira la espuma de arriba antes de bajar el émbolo para una taza limpia.',
      espresso1: 'En tuestes medios, un ratio 1:1.8–1:2 resalta caramelo y cacao.',
      espresso2: 'Mantén una dosis constante y deja calentar bien el portafiltro.',
      drip1: 'Proporción clásica 1:15.5–1:16 para una taza con presencia y calidez.',
      drip2: 'Sirve en taza gruesa precalentada para sostener el cuerpo por más tiempo.',
      pour1: 'Dos vertidos amplios y pausados entregan más dulzor y textura que muchos pulsos.',
      pour2: 'Un ligero remolino al final nivela la cama y evita sabores secos.',
      espressoAdjust: '¿Muy ligero o ácido? Cierra 1–2 clicks para ganar peso en boca.',
      grindAdjust: '¿Falta cuerpo? Cierra 1–2 clicks. ¿Pesado o seco? Abre 2 clicks.',
      pregroundAdjust: 'Si la taza se siente corta, usa un poco más de café o agua 2°C más caliente.'
    })
  },
  {
    id: 'crow',
    name: 'Sora',
    species: 'Cuervo',
    trait: 'Ágil y observador',
    tagline: 'Detallista con la molienda, el aroma en seco y el primer sorbo.',
    accent: '#2B414D',
    imageFile: 'companion-crow.webp',
    blinkFile: 'companion-crow-blink.webp',
    curiousFile: 'companion-crow-curious.webp',
    happyFile: 'companion-crow-happy.webp',
    emptyTitle: 'Sora vigila la barra esperando tu próximo lote',
    streakNote: 'El ojo atento nota lo que el apuro esconde.',
    getGreeting: ({ method, grinderName, grinderMode }) => (
      grinderMode === 'specialty'
        ? `Todo despejado. Ajusto ${method} en ${grinderName} al detalle.`
        : `Mira el aroma en seco. Arrancamos ${method} paso a paso.`
    ),
    getLoadingLine: ({ method }) => `Revisando cada variable de ${method}…`,
    getReadyLine: () => 'Todo alineado. Sigue los tiempos y anota lo que sientas en taza.',
    getTips: (ctx) => buildMethodTips(ctx, {
      moka1: 'Revisa que la junta y el filtro estén limpios antes de cargar la base.',
      moka2: 'Vigila el sonido del flujo: retira apenas cambie a un borboteo claro.',
      french1: 'Oler el café seco y húmedo te avisa pronto si necesita ajustar temperatura.',
      french2: 'Anota tu minuto exacto de servicio; los finos siguen extrayendo si esperas.',
      espresso1: 'Observa los primeros segundos: si gotea desigual, mejora la distribución.',
      espresso2: 'Compara tiempo y peso en taza juntos; una cifra sola engaña.',
      drip1: 'Acomoda el filtro húmedo para que el agua pase por el centro, no por la pared.',
      drip2: 'Si gotea demasiado lento, abre la molienda o revisa si hay exceso de finos.',
      pour1: 'Mira cómo sube el lecho en el bloom: si no libera gas, el tueste es más viejo.',
      pour2: 'Un chorro vertical y constante agita menos que verter desde muy alto.',
      espressoAdjust: 'Tiempos cortos → cierra 1–2 clicks. Canalización → mejora distribución.',
      grindAdjust: 'Observa el tiempo total de drenado antes de cambiar clicks o temperatura.',
      pregroundAdjust: 'Controla el orden del vertido y el tiempo de contacto para afinar claridad.'
    })
  }
];

export const DEFAULT_COMPANION_ID = 'cat';

export function getCompanionById(id) {
  return COMPANIONS.find((c) => c.id === id) || COMPANIONS[0];
}

export function getActiveCompanionId() {
  if (typeof localStorage === 'undefined') return DEFAULT_COMPANION_ID;
  try {
    const raw = localStorage.getItem(COMPANION_KEY);
    if (raw && COMPANIONS.some((c) => c.id === raw)) return raw;
    return DEFAULT_COMPANION_ID;
  } catch {
    return DEFAULT_COMPANION_ID;
  }
}

export function getActiveCompanion() {
  return getCompanionById(getActiveCompanionId());
}

export function setActiveCompanionId(id) {
  const safeId = COMPANIONS.some((c) => c.id === id) ? id : DEFAULT_COMPANION_ID;
  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem(COMPANION_KEY, safeId);
    } catch {}
  }
  if (typeof window !== 'undefined') {
    try {
      window.dispatchEvent(new CustomEvent(COMPANION_EVENT, { detail: { id: safeId } }));
    } catch {}
  }
  return safeId;
}
