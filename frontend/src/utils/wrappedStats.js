/**
 * Computes annual & historical coffee summary statistics ("BeanTag Wrapped 2026").
 * Pure helper; works offline from recipes + batches lists.
 */

import { haversineKm } from './coffeeMapGeo.js';

const WEEKDAYS_ES = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
const MONTHS_ES = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'
];

// Country-first geo registry: Pass 1 checks `countryKeys` with word boundaries,
// Pass 2 checks unambiguous `regionKeys`. Prevents ambiguous micro-terms (like "Volcán")
// from colliding across LatAm origins.
const ORIGIN_CATALOG = [
  { code: 'CO', name: 'Colombia', lat: 2.5, lon: -75.5,
    countryKeys: ['colombia'],
    regionKeys: ['huila', 'cauca', 'narino', 'tolima', 'quindio', 'antioquia', 'caldas', 'risaralda', 'santander', 'sierra nevada', 'pitalito', 'salento', 'inza', 'acevedo', 'urrao'] },
  { code: 'ET', name: 'Etiopía', lat: 7.0, lon: 38.5,
    countryKeys: ['etiopia', 'ethiopia'],
    regionKeys: ['yirgacheffe', 'guji', 'sidamo', 'sidama', 'gedeb', 'harrar', 'kaffa', 'limu'] },
  { code: 'KE', name: 'Kenia', lat: -0.5, lon: 37.1,
    countryKeys: ['kenia', 'kenya'],
    regionKeys: ['nyeri', 'kirinyaga', 'muranga', 'embu', 'kiambu'] },
  { code: 'PA', name: 'Panamá', lat: 8.78, lon: -82.43,
    countryKeys: ['panama'],
    regionKeys: ['boquete', 'chiriqui', 'volcan baru', 'renacimiento', 'alto quiel'] },
  { code: 'CR', name: 'Costa Rica', lat: 9.65, lon: -84.0,
    countryKeys: ['costa rica'],
    regionKeys: ['tarrazu', 'valle central', 'brunca', 'chirripo', 'naranjo', 'tres rios'] },
  { code: 'GT', name: 'Guatemala', lat: 15.1, lon: -91.3,
    countryKeys: ['guatemala'],
    regionKeys: ['antigua', 'huehuetenango', 'atitlan', 'coban', 'acatenango', 'fraijanes'] },
  { code: 'BR', name: 'Brasil', lat: -19.5, lon: -46.5,
    countryKeys: ['brasil', 'brazil'],
    regionKeys: ['mantiqueira', 'cerrado', 'mogiana', 'sul de minas', 'caparao', 'bahia', 'minas gerais', 'matas de minas'] },
  { code: 'PE', name: 'Perú', lat: -7.1, lon: -78.5,
    countryKeys: ['peru'],
    regionKeys: ['cajamarca', 'jaen', 'san ignacio', 'villa rica', 'chanchamayo', 'oxapampa', 'cusco', 'junin', 'puno', 'quillabamba'] },
  { code: 'HN', name: 'Honduras', lat: 14.5, lon: -88.2,
    countryKeys: ['honduras'],
    regionKeys: ['copan', 'marcala', 'santa barbara', 'intibuca', 'comayagua', 'ocotepeque'] },
  { code: 'SV', name: 'El Salvador', lat: 13.85, lon: -89.6,
    countryKeys: ['el salvador'],
    regionKeys: ['santa ana', 'ahuachapan', 'chalatenango', 'apaneque', 'ilamatepec', 'balsamo'] },
  { code: 'RW', name: 'Ruanda', lat: -2.0, lon: 29.8,
    countryKeys: ['ruanda', 'rwanda'],
    regionKeys: ['nyamasheke', 'kivu', 'huye', 'gakenke', 'nyamagabe'] },
  { code: 'BI', name: 'Burundi', lat: -3.2, lon: 29.7,
    countryKeys: ['burundi'],
    regionKeys: ['kayanza', 'ngozi', 'kirundo'] },
  { code: 'YE', name: 'Yemen', lat: 15.3, lon: 43.9,
    countryKeys: ['yemen'],
    regionKeys: ['haraz', 'mokha', 'hayma', 'bani matar'] },
  { code: 'ID', name: 'Indonesia', lat: 3.5, lon: 98.6,
    countryKeys: ['indonesia'],
    regionKeys: ['sumatra', 'java', 'sulawesi', 'aceh', 'gayo', 'toraja', 'flores bajawa', 'kintamani'] },
  { code: 'MX', name: 'México', lat: 16.7, lon: -93.1,
    countryKeys: ['mexico'],
    regionKeys: ['chiapas', 'oaxaca', 'veracruz', 'coatepec', 'pluma hidalgo'] },
  { code: 'BO', name: 'Bolivia', lat: -15.8, lon: -67.5,
    countryKeys: ['bolivia'],
    regionKeys: ['caranavi', 'yungas', 'samaipata'] },
  { code: 'EC', name: 'Ecuador', lat: -3.9, lon: -79.2,
    countryKeys: ['ecuador'],
    regionKeys: ['loja', 'pichincha', 'chiriboga', 'vilcabamba', 'galapagos', 'imbabura'] },
  { code: 'NI', name: 'Nicaragua', lat: 13.1, lon: -85.9,
    countryKeys: ['nicaragua'],
    regionKeys: ['jinotega', 'matagalpa', 'nueva segovia', 'dipilto'] },
  { code: 'UG', name: 'Uganda', lat: 1.1, lon: 34.2,
    countryKeys: ['uganda'],
    regionKeys: ['bugisu', 'rwenzori', 'sipi falls'] },
  { code: 'TZ', name: 'Tanzania', lat: -3.3, lon: 37.3,
    countryKeys: ['tanzania'],
    regionKeys: ['kilimanjaro', 'mbeya', 'arusha', 'ngorongoro'] },
  { code: 'PG', name: 'Papúa Nueva Guinea', lat: -6.1, lon: 145.4,
    countryKeys: ['papua', 'new guinea', 'png'],
    regionKeys: ['wahgi', 'goroka', 'eastern highlands'] },
  { code: 'IN', name: 'India', lat: 13.3, lon: 75.8,
    countryKeys: ['india'],
    regionKeys: ['chikmagalur', 'coorg', 'nilgiris', 'bababudangiri'] },
  { code: 'JM', name: 'Jamaica', lat: 18.05, lon: -76.58,
    countryKeys: ['jamaica'],
    regionKeys: ['blue mountain'] },
  { code: 'US-HI', name: 'Hawái', lat: 19.6, lon: -155.9,
    countryKeys: ['hawaii', 'hawai'],
    regionKeys: ['kona', 'kauai'] },
  { code: 'CN', name: 'China', lat: 24.4, lon: 99.8,
    countryKeys: ['china'],
    regionKeys: ['yunnan', 'baoshan', 'puer', 'menglian'] },
  { code: 'VN', name: 'Vietnam', lat: 11.9, lon: 108.4,
    countryKeys: ['vietnam'],
    regionKeys: ['da lat', 'lam dong', 'cau dat'] },
  { code: 'TH', name: 'Tailandia', lat: 19.4, lon: 99.0,
    countryKeys: ['tailandia', 'thailand'],
    regionKeys: ['chiang rai', 'chiang mai', 'doi chaang'] },
  { code: 'DO', name: 'Rep. Dominicana', lat: 19.1, lon: -70.6,
    countryKeys: ['republica dominicana', 'dominican republic'],
    regionKeys: ['barahona', 'jarabacoa'] },
  { code: 'VE', name: 'Venezuela', lat: 8.6, lon: -71.1,
    countryKeys: ['venezuela'],
    regionKeys: ['merida', 'trujillo', 'tachira'] },
  { code: 'CU', name: 'Cuba', lat: 20.0, lon: -76.5,
    countryKeys: ['cuba'],
    regionKeys: ['sierra maestra', 'escambray'] },
  { code: 'PR', name: 'Puerto Rico', lat: 18.2, lon: -66.8,
    countryKeys: ['puerto rico'],
    regionKeys: ['yauco', 'utuado'] },
  { code: 'CD', name: 'RD Congo', lat: -1.6, lon: 29.0,
    countryKeys: ['congo'],
    regionKeys: ['south kivu', 'north kivu'] },
  { code: 'MW', name: 'Malaui', lat: -11.4, lon: 33.9,
    countryKeys: ['malaui', 'malawi'],
    regionKeys: ['misuku', 'mzuzu'] },
  { code: 'TL', name: 'Timor Oriental', lat: -8.8, lon: 125.6,
    countryKeys: ['timor'],
    regionKeys: ['ermera', 'maubisse'] }
];

function stripAccents(str) {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function escapeRegExp(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function hasWord(normText, keyword) {
  const k = stripAccents(keyword);
  if (!k) return false;
  const re = new RegExp(`(?:^|[^a-z0-9])${escapeRegExp(k)}(?:$|[^a-z0-9])`, 'i');
  return re.test(normText);
}

// Non-producing free-text phrases (blends, house bags, roasting country tags)
const NON_GEO_RE = /^(blend|house blend|casa|desconocido|varios|mix|chile)$/i;

export function resolveOriginGeo(originName) {
  const norm = stripAccents(originName);
  if (!norm || NON_GEO_RE.test(norm) || /\bblend\b/i.test(norm)) {
    return { countryCode: null, countryName: null, lat: null, lon: null, isGeoMatched: false };
  }
  // Pass 1: Explicit country names
  for (const entry of ORIGIN_CATALOG) {
    if (entry.countryKeys.some((k) => hasWord(norm, k))) {
      return {
        countryCode: entry.code,
        countryName: entry.name,
        lat: entry.lat,
        lon: entry.lon,
        isGeoMatched: true
      };
    }
  }
  // Pass 2: Unambiguous specialty regions
  for (const entry of ORIGIN_CATALOG) {
    if (entry.regionKeys.some((k) => hasWord(norm, k))) {
      return {
        countryCode: entry.code,
        countryName: entry.name,
        lat: entry.lat,
        lon: entry.lon,
        isGeoMatched: true
      };
    }
  }
  return { countryCode: null, countryName: null, lat: null, lon: null, isGeoMatched: false };
}

function parseNumber(val, fallback = 0) {
  const n = parseFloat(val);
  return Number.isFinite(n) ? n : fallback;
}

function parseBrewSeconds(brewTimeStr, methodLabel) {
  const s = String(brewTimeStr || '').trim().toLowerCase();
  if (s) {
    const mmss = s.match(/(\d+)\s*:\s*(\d{1,2})/);
    if (mmss) {
      return Math.max(10, parseInt(mmss[1], 10) * 60 + parseInt(mmss[2], 10));
    }
    const minsAndSecs = s.match(/(\d+)\s*m(?:in)?(?:\s*(\d+)\s*s)?/);
    if (minsAndSecs) {
      return Math.max(10, parseInt(minsAndSecs[1], 10) * 60 + (minsAndSecs[2] ? parseInt(minsAndSecs[2], 10) : 0));
    }
    const secsOnly = s.match(/(\d+(?:\.\d+)?)\s*s/);
    if (secsOnly) {
      return Math.max(10, Math.round(parseFloat(secsOnly[1])));
    }
  }
  return String(methodLabel || '').toLowerCase().includes('espresso') ? 30 : 180;
}

function estimateWaterGrams(r) {
  const out = parseNumber(r.dose_out_g, 0);
  if (out > 0) return out;
  const dose = parseNumber(r.dose_in_g, 0);
  const m = String(r.ratio || '').match(/1\s*:\s*([\d.]+)/);
  if (dose > 0 && m) {
    const ratioNum = parseNumber(m[1], 15);
    return Math.round(dose * ratioNum);
  }
  return dose > 0 ? Math.round(dose * 15) : 0;
}

export function normalizeMethodLabel(method) {
  const clean = String(method || 'Filtro').replace(/\s*\(.*\)\s*$/, '').trim();
  const n = stripAccents(clean);
  if (!n) return 'Filtro';
  if (n.includes('v60')) return 'V60';
  if (n.includes('pulsar')) return 'Pulsar';
  if (n.includes('switch')) return 'Switch';
  if (n.includes('chemex')) return 'Chemex';
  if (n.includes('kalita')) return 'Kalita';
  if (n.includes('origami')) return 'Origami';
  if (n.includes('aeropress')) return 'AeroPress';
  if (n.includes('moka') || n.includes('italiana')) return 'Moka';
  if (n.includes('prensa') || n.includes('french')) return 'Prensa Francesa';
  if (n.includes('espresso')) return 'Espresso';
  return clean;
}

function topEntry(map) {
  let bestKey = null;
  let bestCount = 0;
  for (const [k, count] of map.entries()) {
    if (count > bestCount) {
      bestKey = k;
      bestCount = count;
    }
  }
  return bestKey ? { name: bestKey, count: bestCount } : null;
}

function getPeakWindowLabel(hour) {
  if (!Number.isFinite(hour)) return 'Ritual matinal';
  if (hour >= 5 && hour <= 8) return 'Mañana temprana';
  if (hour >= 9 && hour <= 11) return 'Ritual matinal';
  if (hour >= 12 && hour <= 15) return 'Sobremesa';
  if (hour >= 16 && hour <= 19) return 'Tarde barista';
  return 'Noctámbulo';
}

function computeLongestStreak(dayStringsSet) {
  if (!dayStringsSet || dayStringsSet.size === 0) return 0;
  const sortedMs = [...dayStringsSet]
    .sort()
    .map((ymd) => {
      const [y, m, d] = ymd.split('-').map(Number);
      return Date.UTC(y, m - 1, d);
    });
  let best = 1;
  let current = 1;
  for (let i = 1; i < sortedMs.length; i += 1) {
    const diff = sortedMs[i] - sortedMs[i - 1];
    if (diff === 86400000) {
      current += 1;
      if (current > best) best = current;
    } else if (diff > 86400000) {
      current = 1;
    }
  }
  return best;
}

const FLAVOR_BUCKETS = [
  {
    label: 'Floral & Aromático',
    regex: /\b(jazmin|flor|floral|azahar|rosa|lavanda|bergamota|te negro|te blanco|hibisco|flor de cafe|manzanilla)\b/g
  },
  {
    label: 'Frutal & Jugoso',
    regex: /\b(frambuesa|fresa|frutilla|arandano|cereza|guinda|durazno|melocoton|damasco|mango|maracuya|mora|uva|ciruela|berry|frutos rojos|pina|guayaba|lichi|fermento|licoroso)\b/g
  },
  {
    label: 'Cítrico & Brillante',
    regex: /\b(limon|naranja|mandarina|pomelo|toronja|citrico|lima|yuzu|acidez brillante)\b/g
  },
  {
    label: 'Dulce & Chocolatoso',
    regex: /\b(chocolate|cacao|caramelo|panela|chancaca|manjar|dulce de leche|azucar|avellana|almendra|nuez|miel|vainilla|toffee|praline)\b/g
  }
];

function classifyFlavorProfile(noteWeightsEntries) {
  if (!Array.isArray(noteWeightsEntries) || noteWeightsEntries.length === 0) {
    return 'Balanceado de Especialidad';
  }
  const scores = {
    'Floral & Aromático': 0,
    'Frutal & Jugoso': 0,
    'Cítrico & Brillante': 0,
    'Dulce & Chocolatoso': 0
  };
  for (const [rawNote, weight] of noteWeightsEntries) {
    const text = stripAccents(rawNote);
    const w = Number(weight) || 1;
    for (const bucket of FLAVOR_BUCKETS) {
      const hits = text.match(bucket.regex);
      if (hits && hits.length > 0) {
        scores[bucket.label] += w * hits.length;
      }
    }
  }
  let topLabel = 'Balanceado de Especialidad';
  let topScore = 0;
  for (const [label, sc] of Object.entries(scores)) {
    if (sc > topScore) {
      topScore = sc;
      topLabel = label;
    }
  }
  return topScore > 0 ? topLabel : 'Balanceado de Especialidad';
}

function computeArchetype({ topMethod, avgRating, totalBrews, uniqueBatches, peakHour, topProcess, dominantProfile }) {
  const m = String(topMethod?.name || '').toLowerCase();
  const p = stripAccents(topProcess || '');
  const prof = stripAccents(dominantProfile || '');

  if (m.includes('espresso')) {
    return {
      title: 'Arquitecto de la Crema',
      subtitle: 'Precisión milimétrica, presión constante y extracciones con cuerpo denso.',
      tag: 'ESPRESSO · CUERPO'
    };
  }
  if (m.includes('v60')) {
    return {
      title: 'Purista del Pour-Over',
      subtitle: 'Vertido en espiral, lecho parejo y tazas que revelan hasta el último matiz.',
      tag: 'POUR-OVER · CLARIDAD'
    };
  }
  if (m.includes('pulsar')) {
    return {
      title: 'Científico No-Bypass',
      subtitle: 'Control de válvula al milímetro y tazas con claridad cristalina.',
      tag: 'NO-BYPASS · PRECISIÓN'
    };
  }
  if (m.includes('switch')) {
    return {
      title: 'Maestro del Híbrido',
      subtitle: 'Domina percolación e inmersión para lograr dulzor redondo y nitidez.',
      tag: 'HÍBRIDO · BALANCE'
    };
  }
  if (m.includes('chemex')) {
    return {
      title: 'Anfitrión del Filtro',
      subtitle: 'Claridad sedosa, decantación lenta y café pensado para compartir en mesa.',
      tag: 'FILTRO · ELEGANCIA'
    };
  }
  if (m.includes('kalita')) {
    return {
      title: 'Orfebre del Balance',
      subtitle: 'Cama plana estable y extracciones uniformes llenas de textura.',
      tag: 'FLAT BED · TEXTURA'
    };
  }
  if (m.includes('origami')) {
    return {
      title: 'Escultor de Claridad',
      subtitle: 'Flujo veloz entre estrías para resaltar acidez limpia y notas florales.',
      tag: 'FILTRO · FLORAL'
    };
  }
  if (m.includes('moka')) {
    return {
      title: 'Clásico de Sobremesa',
      subtitle: 'Fuego bajo, aroma que llena la cocina y carácter intenso sin rodeos.',
      tag: 'MOKA · CARÁCTER'
    };
  }
  if (m.includes('aeropress') || m.includes('prensa') || m.includes('french')) {
    return {
      title: 'Alquimista de Inmersión',
      subtitle: 'Dulzor envolvente, consistencia diaria y textura sedosa en cada taza.',
      tag: 'INMERSIÓN · DULZOR'
    };
  }
  if (p.includes('anaerob') || p.includes('macer') || (prof.includes('frutal') && uniqueBatches >= 3)) {
    return {
      title: 'Cazador de Fermentos',
      subtitle: 'Paladar aventurero en busca de procesos experimentales y fruta vibrante.',
      tag: 'EXPERIMENTAL · FRUTAL'
    };
  }
  if (Number.isFinite(peakHour) && (peakHour >= 20 || peakHour <= 4)) {
    return {
      title: 'Barista Noctámbulo',
      subtitle: 'Molienda tranquila cuando baja la ciudad y la barra se vuelve refugio.',
      tag: 'NOCTURNO · RITUAL'
    };
  }
  if (uniqueBatches >= 8) {
    return {
      title: 'Explorador de Terroirs',
      subtitle: 'Paladar inquieto recorriendo orígenes, procesos y tuestes de especialidad.',
      tag: 'ORÍGENES · TERROIR'
    };
  }
  if (avgRating && avgRating >= 4.4 && totalBrews >= 10) {
    return {
      title: 'Curador de Dulzor',
      subtitle: 'Calibración paciente hasta clavar el punto exacto de cada cosecha.',
      tag: 'CALIBRACIÓN · DULZOR'
    };
  }
  return {
    title: 'Barista de Autor',
    subtitle: 'Ritual diario de molienda, agua limpia y extracción consciente.',
    tag: 'AUTOR · ESPECIALIDAD'
  };
}

function buildHourStoryCopy(peakHour) {
  if (peakHour >= 5 && peakHour <= 8) return 'El silencio de la madrugada es tuyo: agua caliente antes de que despierte la ciudad.';
  if (peakHour >= 9 && peakHour <= 11) return 'Tu ritual encuentra su pulso en la media mañana, cuando el aroma ordena el día.';
  if (peakHour >= 12 && peakHour <= 15) return 'Extracciones de sobremesa: pausa deliberada entre la molienda y el resto de la tarde.';
  if (peakHour >= 16 && peakHour <= 19) return 'El sol cae y tu balanza sigue firme: tarde de barra calma y tazas redondas.';
  return 'Barra nocturna: cada goteo marca tu propio huso horario lejos del ruido.';
}

function buildVolumeStoryCopy({ bags250g, servers500ml, coffeeDisplay }) {
  if (bags250g <= 0) return 'Cada gramo medido construye tu memoria sensorial taza a taza.';
  return `${coffeeDisplay} calibrados: equivalente a ${bags250g} bolsas de 250 g y ${servers500ml || 1} decantadores completos de especialidad.`;
}

function buildFlavorStoryCopy(dominantProfile, topProcess) {
  const procTxt = topProcess ? ` con firma de proceso ${topProcess}` : '';
  if (dominantProfile.includes('Floral')) {
    return `Extracciones delicadas orientadas al aroma floral y la claridad en taza${procTxt}.`;
  }
  if (dominantProfile.includes('Frutal')) {
    return `Paladar vivo guiado por fruta madura, acidez jugosa y dulzor vibrante${procTxt}.`;
  }
  if (dominantProfile.includes('Cítrico')) {
    return `Tazas luminosas de acidez cítrica definida y final limpio y refrescante${procTxt}.`;
  }
  if (dominantProfile.includes('Dulce')) {
    return `Búsqueda de cuerpo envolvente, notas de cacao, panela y textura sedosa${procTxt}.`;
  }
  return `Balance clásico entre dulzor limpio, aroma nítido y cuerpo redondo${procTxt}.`;
}

export function computeWrappedStats(recipes = [], batches = [], targetYearOrOpts = 2026) {
  const isOpts = typeof targetYearOrOpts === 'object' && targetYearOrOpts !== null;
  const targetYear = isOpts ? (targetYearOrOpts.targetYear || 2026) : (Number(targetYearOrOpts) || 2026);
  const requestedMode = isOpts ? (targetYearOrOpts.mode || 'auto') : 'auto';

  const allRecipes = Array.isArray(recipes) ? recipes : [];
  const allBatches = Array.isArray(batches) ? batches : [];
  const batchById = new Map(allBatches.map((b) => [b.id, b]));

  const yearRecipes = allRecipes.filter((r) => {
    if (!r?.created_at) return false;
    const d = new Date(r.created_at);
    return !Number.isNaN(d.getTime()) && d.getFullYear() === targetYear;
  });

  let activeMode;
  if (requestedMode === 'year') activeMode = 'year';
  else if (requestedMode === 'all') activeMode = 'all';
  else activeMode = yearRecipes.length >= 2 ? 'year' : 'all';

  const scoped = activeMode === 'year' ? yearRecipes : allRecipes;
  const periodLabel = activeMode === 'year' ? `Wrapped ${targetYear}` : 'Histórico Café';

  let totalCoffeeGrams = 0;
  let totalWaterGrams = 0;
  let totalBrewSeconds = 0;
  let ratingSum = 0;
  let ratingCount = 0;

  const batchIds = new Set();
  // Group geo-matched origins by countryCode so "Colombia, Huila" + "Huila, Colombia" merge cleanly
  const originBucketMap = new Map();
  const roasterCounts = new Map();
  const methodCounts = new Map();
  const processCounts = new Map();
  const varietyCounts = new Map();
  const hourCounts = new Map();
  const weekdayCounts = new Map();
  const monthCounts = new Map();
  const dayStrings = new Set();
  const noteCounts = new Map();
  const noteDisplay = new Map();

  let bestCup = null;

  for (const r of scoped) {
    const linkedBatch = batchById.get(r.batch_id) || {};
    const dose = parseNumber(r.dose_in_g, parseNumber(r.batch_dose_weight || linkedBatch.dose_weight, 16));
    totalCoffeeGrams += dose;
    totalWaterGrams += estimateWaterGrams(r);

    const method = normalizeMethodLabel(r.method);
    methodCounts.set(method, (methodCounts.get(method) || 0) + 1);
    totalBrewSeconds += parseBrewSeconds(r.brew_time, method);

    if (r.batch_id) batchIds.add(r.batch_id);

    const rawOrigin = (r.batch_origin || linkedBatch.origin || '').trim();
    if (rawOrigin) {
      const geo = resolveOriginGeo(rawOrigin);
      const bucketKey = geo.isGeoMatched && geo.countryCode
        ? `geo:${geo.countryCode}`
        : `raw:${stripAccents(rawOrigin)}`;
      const existing = originBucketMap.get(bucketKey);
      if (existing) {
        existing.count += 1;
        existing.labelVotes.set(rawOrigin, (existing.labelVotes.get(rawOrigin) || 0) + 1);
      } else {
        const labelVotes = new Map([[rawOrigin, 1]]);
        originBucketMap.set(bucketKey, {
          key: bucketKey,
          countryCode: geo.countryCode,
          countryName: geo.countryName,
          lat: geo.lat,
          lon: geo.lon,
          isGeoMatched: geo.isGeoMatched,
          count: 1,
          labelVotes
        });
      }
    }

    const roaster = (r.batch_roaster || linkedBatch.roaster || '').trim();
    if (roaster) roasterCounts.set(roaster, (roasterCounts.get(roaster) || 0) + 1);

    const process = String(r.batch_process || linkedBatch.process || '').trim();
    if (process) processCounts.set(process, (processCounts.get(process) || 0) + 1);

    const variety = String(r.batch_variety || linkedBatch.variety || '').trim();
    if (variety) varietyCounts.set(variety, (varietyCounts.get(variety) || 0) + 1);

    const rawNotes = r.batch_roaster_notes || linkedBatch.roaster_notes || '';
    if (rawNotes) {
      const parts = String(rawNotes)
        .split(/[,·/|;]+|\s+y\s+/i)
        .map((n) => n.trim().replace(/^[•\-–\s]+|[.\s]+$/g, ''))
        .filter((n) => n.length >= 2 && n.length <= 28);
      for (const n of parts) {
        const nKey = stripAccents(n);
        if (!noteDisplay.has(nKey)) {
          noteDisplay.set(nKey, n.charAt(0).toUpperCase() + n.slice(1));
        }
        noteCounts.set(nKey, (noteCounts.get(nKey) || 0) + 1);
      }
    }

    if (r.created_at) {
      const d = new Date(r.created_at);
      if (!Number.isNaN(d.getTime())) {
        const hr = d.getHours();
        hourCounts.set(hr, (hourCounts.get(hr) || 0) + 1);
        const wd = WEEKDAYS_ES[d.getDay()];
        weekdayCounts.set(wd, (weekdayCounts.get(wd) || 0) + 1);
        const mo = MONTHS_ES[d.getMonth()];
        monthCounts.set(mo, (monthCounts.get(mo) || 0) + 1);
        const ymd = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        dayStrings.add(ymd);
      }
    }

    const rating = parseNumber(r.rating, 0);
    if (rating > 0) {
      ratingSum += rating;
      ratingCount += 1;
    }

    const batchName = r.batch_name || linkedBatch.name || 'Café de Especialidad';
    const sca = parseNumber(r.batch_sca_score ?? linkedBatch.sca_score, 0);
    const isFav = Boolean(r.is_favorite);
    const rankScore = (isFav ? 500 : 0) + (rating * 100) + sca;
    if (!bestCup || rankScore > bestCup._score) {
      bestCup = {
        name: batchName,
        origin: rawOrigin || 'Origen Especialidad',
        roaster: roaster || '',
        process: process || '',
        variety: variety || '',
        method,
        rating: rating || 5,
        sca: sca > 0 ? sca : null,
        grind: r.grind || '',
        brew_time: r.brew_time || '',
        isFavorite: isFav,
        _score: rankScore
      };
    }
  }

  const totalBrews = scoped.length;
  const topMethod = topEntry(methodCounts);
  const topMethodPct = topMethod && totalBrews > 0 ? Math.round((topMethod.count / totalBrews) * 100) : 0;

  const methodsBreakdown = [...methodCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4)
    .map(([name, count]) => ({
      name,
      count,
      pct: totalBrews > 0 ? Math.round((count / totalBrews) * 100) : 0
    }));

  const sortedOriginBuckets = [...originBucketMap.values()].sort((a, b) => b.count - a.count);
  const originsList = sortedOriginBuckets.slice(0, 6).map((bucket) => {
    // Pick best representative label (longest specific / most voted)
    let bestLabel = bucket.countryName || 'Origen';
    let bestVotes = -1;
    for (const [lbl, v] of bucket.labelVotes.entries()) {
      if (v > bestVotes || (v === bestVotes && lbl.length > bestLabel.length)) {
        bestVotes = v;
        bestLabel = lbl;
      }
    }
    return {
      name: bestLabel,
      countryCode: bucket.countryCode,
      countryName: bucket.countryName,
      count: bucket.count,
      lat: bucket.lat,
      lon: bucket.lon,
      isGeoMatched: bucket.isGeoMatched
    };
  });

  const geoOrigins = originsList.filter((o) => o.isGeoMatched);
  let coffeeRouteKm = 0;
  if (geoOrigins.length >= 2) {
    for (let i = 0; i < geoOrigins.length - 1; i += 1) {
      coffeeRouteKm += haversineKm(geoOrigins[i].lat, geoOrigins[i].lon, geoOrigins[i + 1].lat, geoOrigins[i + 1].lon);
    }
  } else if (geoOrigins.length === 1) {
    // Distance from Santiago Coffee Hub (-33.45, -70.66) to the single origin
    coffeeRouteKm = haversineKm(-33.45, -70.66, geoOrigins[0].lat, geoOrigins[0].lon);
  }

  const topOrigin = originsList.length > 0 ? { name: originsList[0].name, count: originsList[0].count } : null;

  const roastersList = [...roasterCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([name, count]) => ({ name, count }));
  const topRoaster = roastersList.length > 0 ? roastersList[0] : null;

  const topProcess = topEntry(processCounts)?.name || null;
  const topVariety = topEntry(varietyCounts)?.name || null;

  const weightedNotes = [...noteCounts.entries()].sort((a, b) => b[1] - a[1]);
  const topFlavorNotes = weightedNotes.slice(0, 5).map(([k]) => noteDisplay.get(k));
  const dominantProfile = classifyFlavorProfile(weightedNotes);

  const peakHourEntry = topEntry(hourCounts);
  const peakHour = peakHourEntry ? Number(peakHourEntry.name) : 9;
  const peakWindowLabel = getPeakWindowLabel(peakHour);
  const favoriteWeekday = topEntry(weekdayCounts)?.name || 'Sábado';
  const busiestMonth = topEntry(monthCounts)?.name || MONTHS_ES[new Date().getMonth()];
  const activeDays = dayStrings.size;
  const longestStreakDays = computeLongestStreak(dayStrings);

  const avgRating = ratingCount > 0 ? Number((ratingSum / ratingCount).toFixed(1)) : null;
  const roundedCoffeeGrams = Math.round(totalCoffeeGrams);
  const avgDoseG = totalBrews > 0 ? Number((totalCoffeeGrams / totalBrews).toFixed(1)) : 0;
  const totalBrewMinutes = Math.max(totalBrews > 0 ? 1 : 0, Math.round(totalBrewSeconds / 60));
  const frozenBatchesCount = allBatches.filter((b) => b?.freeze_date && String(b.freeze_date).trim() !== '').length;

  const bags250g = Number((roundedCoffeeGrams / 250).toFixed(1));
  const servers500ml = totalWaterGrams > 0 ? Math.max(1, Math.round(totalWaterGrams / 500)) : 0;
  const coffeeDisplay = roundedCoffeeGrams >= 1000
    ? `${(roundedCoffeeGrams / 1000).toFixed(2).replace(/\.?0+$/, '')} kg`
    : `${roundedCoffeeGrams} g`;
  const brewTimeHuman = totalBrewMinutes >= 60
    ? `${Math.floor(totalBrewMinutes / 60)}h ${totalBrewMinutes % 60}m`
    : `${totalBrewMinutes} min`;
  const albumsEquivalent = Number((totalBrewMinutes / 42).toFixed(1));

  const uniqueBatches = Math.max(batchIds.size, allBatches.length > 0 && totalBrews === 0 ? allBatches.length : batchIds.size);
  const uniqueOrigins = originBucketMap.size;
  const methodLoyaltyLabel = topMethodPct >= 70
    ? `Fidelidad absoluta (${topMethodPct}%)`
    : topMethodPct >= 45
      ? `Columna vertebral de tu barra`
      : `Rotación curiosa entre métodos`;

  const archetype = computeArchetype({
    topMethod,
    avgRating,
    totalBrews,
    uniqueBatches,
    peakHour,
    topProcess,
    dominantProfile
  });

  const passportCode = `BT-${String(targetYear).slice(-2)} · ${totalBrews}T·${uniqueOrigins}O`;

  return {
    targetYear,
    activeMode,
    hasYearData: yearRecipes.length > 0,
    yearCount: yearRecipes.length,
    allCount: allRecipes.length,
    periodLabel,
    isEmpty: totalBrews === 0,
    totalBrews,
    totalCoffeeGrams: roundedCoffeeGrams,
    coffeeDisplay,
    totalWaterLiters: Number((totalWaterGrams / 1000).toFixed(1)),
    bags250g,
    servers500ml,
    avgDoseG,
    totalBrewMinutes,
    brewTimeHuman,
    albumsEquivalent,
    coffeeRouteKm,
    uniqueBatches,
    uniqueOrigins,
    uniqueRoasters: roasterCounts.size,
    frozenBatchesCount,
    peakHour,
    peakWindowLabel,
    favoriteWeekday,
    busiestMonth,
    activeDays,
    longestStreakDays,
    topOrigin,
    originsList,
    topRoaster,
    roastersList,
    topProcess,
    topVariety,
    topMethod,
    topMethodPct,
    methodLoyaltyLabel,
    methodsBreakdown,
    topFlavorNotes,
    dominantProfile,
    hourStoryCopy: buildHourStoryCopy(peakHour),
    volumeStoryCopy: buildVolumeStoryCopy({ bags250g, servers500ml, coffeeDisplay }),
    flavorStoryCopy: buildFlavorStoryCopy(dominantProfile, topProcess),
    passportCode,
    avgRating,
    bestCup: bestCup ? { ...bestCup, _score: undefined } : null,
    archetype
  };
}
