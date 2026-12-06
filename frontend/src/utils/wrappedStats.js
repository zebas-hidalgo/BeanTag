/**
 * Computes annual & historical coffee summary statistics ("BeanTag Wrapped 2026").
 * Pure helper; works offline from recipes + batches lists.
 */

const WEEKDAYS_ES = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
const MONTHS_ES = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'
];

const ORIGIN_COORDS = [
  { keys: ['colombia', 'huila', 'cauca', 'narino', 'nariño', 'tolima', 'quindio', 'antioquia'], lat: 2.5, lon: -75.5 },
  { keys: ['etiopia', 'etiopía', 'ethiopia', 'yirgacheffe', 'guji', 'sidamo', 'sidama', 'gedeb'], lat: 7.0, lon: 38.5 },
  { keys: ['kenia', 'kenya', 'nyeri', 'kirinyaga', 'muranga'], lat: -0.5, lon: 37.1 },
  { keys: ['panama', 'panamá', 'boquete', 'chiriqui', 'volcan'], lat: 8.78, lon: -82.43 },
  { keys: ['costa rica', 'tarrazu', 'tarrazú', 'valle central'], lat: 9.65, lon: -84.0 },
  { keys: ['guatemala', 'antigua', 'huehuetenango', 'atitlan'], lat: 15.1, lon: -91.3 },
  { keys: ['brasil', 'brazil', 'minas', 'cerrado', 'mogiana', 'sul de minas'], lat: -19.5, lon: -46.5 },
  { keys: ['peru', 'perú', 'cajamarca', 'cusco', 'junin', 'amazonas'], lat: -7.1, lon: -78.5 },
  { keys: ['honduras', 'copan', 'marcala', 'santa barbara'], lat: 14.5, lon: -88.2 },
  { keys: ['el salvador', 'santa ana', 'ahuachapan'], lat: 13.85, lon: -89.6 },
  { keys: ['ruanda', 'rwanda', 'nyamasheke', 'kivu'], lat: -2.0, lon: 29.8 },
  { keys: ['burundi', 'kayanza', 'ngozi'], lat: -3.2, lon: 29.7 },
  { keys: ['yemen', 'haraz', 'mokha'], lat: 15.3, lon: 43.9 },
  { keys: ['indonesia', 'sumatra', 'java', 'sulawesi', 'aceh', 'gayo'], lat: 3.5, lon: 98.6 },
  { keys: ['mexico', 'méxico', 'chiapas', 'oaxaca', 'veracruz'], lat: 16.7, lon: -93.1 },
  { keys: ['bolivia', 'caranavi', 'yungas'], lat: -15.8, lon: -67.5 },
  { keys: ['ecuador', 'loja', 'pichincha', 'chiriboga'], lat: -3.9, lon: -79.2 },
  { keys: ['nicaragua', 'jinotega', 'matagalpa'], lat: 13.1, lon: -85.9 },
  { keys: ['uganda', 'bugisu', 'rwenzori'], lat: 1.1, lon: 34.2 },
  { keys: ['tanzania', 'kilimanjaro', 'mbeya'], lat: -3.3, lon: 37.3 },
  { keys: ['papua', 'png', 'new guinea'], lat: -6.1, lon: 145.4 },
  { keys: ['india', 'chikmagalur', 'coorg', 'nilgiris'], lat: 13.3, lon: 75.8 },
  { keys: ['jamaica', 'blue mountain'], lat: 18.05, lon: -76.58 },
  { keys: ['hawaii', 'kona'], lat: 19.6, lon: -155.9 }
];

function stripAccents(str) {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function resolveOriginCoords(originName, fallbackIndex = 0) {
  const norm = stripAccents(originName);
  for (const entry of ORIGIN_COORDS) {
    if (entry.keys.some((k) => norm.includes(stripAccents(k)))) {
      return { lat: entry.lat, lon: entry.lon };
    }
  }
  const spread = [-75, 38, -90, -47, 98, -80];
  return {
    lat: ((fallbackIndex % 3) - 1) * 11,
    lon: spread[fallbackIndex % spread.length]
  };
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

function normalizeMethodLabel(method) {
  const raw = String(method || 'Filtro').replace(/\s*\(.*\)\s*$/, '').trim();
  return raw || 'Filtro';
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

function classifyFlavorProfile(notesList) {
  const joined = stripAccents(notesList.join(' '));
  if (!joined) return 'Balanceado de Especialidad';
  if (/(jazmin|flor|azahar|rosa|lavanda|bergamota|te negro|hibisco)/.test(joined)) {
    return 'Floral & Aromático';
  }
  if (/(frambuesa|fresa|arandano|cereza|durazno|melocoton|mango|maracuya|mora|uva|ciruela|berry|fruta|piña|guayaba)/.test(joined)) {
    return 'Frutal & Jugoso';
  }
  if (/(limon|naranja|mandarina|pomelo|toronja|citrico|lima)/.test(joined)) {
    return 'Cítrico & Brillante';
  }
  if (/(chocolate|cacao|caramelo|panela|azucar|avellana|almendra|nuez|miel|vainilla|toffee)/.test(joined)) {
    return 'Dulce & Chocolatoso';
  }
  return 'Balanceado de Especialidad';
}

function computeArchetype({ topMethod, avgRating, totalBrews, uniqueBatches }) {
  const m = String(topMethod?.name || '').toLowerCase();
  if (m.includes('espresso')) {
    return {
      title: 'Arquitecto de la Crema',
      subtitle: 'Precisión milimétrica, presión constante y extracciones con cuerpo denso.'
    };
  }
  if (m.includes('pulsar')) {
    return {
      title: 'Científico No-Bypass',
      subtitle: 'Control de válvula al milímetro y tazas con claridad cristalina.'
    };
  }
  if (m.includes('switch')) {
    return {
      title: 'Maestro del Híbrido',
      subtitle: 'Domina percolación e inmersión para lograr dulzor redondo y nitidez.'
    };
  }
  if (m.includes('kalita')) {
    return {
      title: 'Orfebre del Balance',
      subtitle: 'Cama plana estable y extracciones uniformes llenas de textura.'
    };
  }
  if (m.includes('origami')) {
    return {
      title: 'Escultor de Claridad',
      subtitle: 'Flujo veloz entre estrías para resaltar acidez limpia y notas florales.'
    };
  }
  if (m.includes('aeropress') || m.includes('prensa') || m.includes('french')) {
    return {
      title: 'Alquimista de Inmersión',
      subtitle: 'Dulzor envolvente, consistencia diaria y textura sedosa en cada taza.'
    };
  }
  if (uniqueBatches >= 8) {
    return {
      title: 'Explorador de Terroirs',
      subtitle: 'Paladar inquieto recorriendo orígenes, procesos y tuestes de especialidad.'
    };
  }
  if (avgRating && avgRating >= 4.4 && totalBrews >= 10) {
    return {
      title: 'Curador de Dulzor',
      subtitle: 'Calibración paciente hasta clavar el punto exacto de cada cosecha.'
    };
  }
  return {
    title: 'Barista de Autor',
    subtitle: 'Ritual diario de molienda, agua limpia y extracción consciente.'
  };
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
  const originCounts = new Map();
  const originDisplay = new Map();
  const roasterCounts = new Map();
  const methodCounts = new Map();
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
      const oKey = stripAccents(rawOrigin);
      if (!originDisplay.has(oKey)) originDisplay.set(oKey, rawOrigin);
      originCounts.set(oKey, (originCounts.get(oKey) || 0) + 1);
    }

    const roaster = (r.batch_roaster || linkedBatch.roaster || '').trim();
    if (roaster) roasterCounts.set(roaster, (roasterCounts.get(roaster) || 0) + 1);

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

  const originsList = [...originCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([oKey, count], idx) => {
      const display = originDisplay.get(oKey) || oKey;
      const coords = resolveOriginCoords(display, idx);
      return { name: display, count, lat: coords.lat, lon: coords.lon };
    });

  const topOrigin = originsList.length > 0 ? { name: originsList[0].name, count: originsList[0].count } : null;

  const roastersList = [...roasterCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([name, count]) => ({ name, count }));
  const topRoaster = roastersList.length > 0 ? roastersList[0] : null;

  const topFlavorNotes = [...noteCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([k]) => noteDisplay.get(k));

  const dominantProfile = classifyFlavorProfile(topFlavorNotes);

  const peakHourEntry = topEntry(hourCounts);
  const peakHour = peakHourEntry ? Number(peakHourEntry.name) : 9;
  const peakWindowLabel = getPeakWindowLabel(peakHour);
  const favoriteWeekday = topEntry(weekdayCounts)?.name || 'Sábado';
  const busiestMonth = topEntry(monthCounts)?.name || MONTHS_ES[new Date().getMonth()];
  const activeDays = dayStrings.size;
  const longestStreakDays = computeLongestStreak(dayStrings);

  const avgRating = ratingCount > 0 ? Number((ratingSum / ratingCount).toFixed(1)) : null;
  const avgDoseG = totalBrews > 0 ? Number((totalCoffeeGrams / totalBrews).toFixed(1)) : 0;
  const totalBrewMinutes = Math.max(totalBrews > 0 ? 1 : 0, Math.round(totalBrewSeconds / 60));
  const frozenBatchesCount = allBatches.filter((b) => b?.freeze_date && String(b.freeze_date).trim() !== '').length;

  const uniqueBatches = Math.max(batchIds.size, allBatches.length > 0 && totalBrews === 0 ? allBatches.length : batchIds.size);
  const archetype = computeArchetype({ topMethod, avgRating, totalBrews, uniqueBatches });

  return {
    targetYear,
    activeMode,
    hasYearData: yearRecipes.length > 0,
    yearCount: yearRecipes.length,
    allCount: allRecipes.length,
    periodLabel,
    isEmpty: totalBrews === 0,
    totalBrews,
    totalCoffeeGrams: Math.round(totalCoffeeGrams),
    totalWaterLiters: Number((totalWaterGrams / 1000).toFixed(1)),
    avgDoseG,
    totalBrewMinutes,
    uniqueBatches,
    uniqueOrigins: originCounts.size,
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
    topMethod,
    topMethodPct,
    methodsBreakdown,
    topFlavorNotes,
    dominantProfile,
    avgRating,
    bestCup: bestCup ? { ...bestCup, _score: undefined } : null,
    archetype
  };
}
