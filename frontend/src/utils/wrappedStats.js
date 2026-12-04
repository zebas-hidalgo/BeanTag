/**
 * Computes annual coffee summary statistics ("BeanTag Wrapped 2026").
 * Pure helper; works offline from recipes + batches lists.
 */

function parseNumber(val, fallback = 0) {
  const n = parseFloat(val);
  return Number.isFinite(n) ? n : fallback;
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

export function computeWrappedStats(recipes = [], batches = [], targetYear = 2026) {
  const allRecipes = Array.isArray(recipes) ? recipes : [];
  const allBatches = Array.isArray(batches) ? batches : [];
  const batchById = new Map(allBatches.map((b) => [b.id, b]));

  const yearRecipes = allRecipes.filter((r) => {
    if (!r?.created_at) return false;
    const d = new Date(r.created_at);
    return !Number.isNaN(d.getTime()) && d.getFullYear() === targetYear;
  });

  const useYear = yearRecipes.length >= 2;
  const scoped = useYear ? yearRecipes : allRecipes;
  const periodLabel = useYear ? `Wrapped ${targetYear}` : 'Tu Año en Café';

  let totalCoffeeGrams = 0;
  let totalWaterGrams = 0;
  let ratingSum = 0;
  let ratingCount = 0;

  const batchIds = new Set();
  const originCounts = new Map();
  const roasterCounts = new Map();
  const methodCounts = new Map();

  let bestCup = null;

  for (const r of scoped) {
    const linkedBatch = batchById.get(r.batch_id) || {};
    const dose = parseNumber(r.dose_in_g, parseNumber(r.batch_dose_weight || linkedBatch.dose_weight, 16));
    totalCoffeeGrams += dose;
    totalWaterGrams += estimateWaterGrams(r);

    if (r.batch_id) batchIds.add(r.batch_id);

    const origin = (r.batch_origin || linkedBatch.origin || '').trim();
    if (origin) originCounts.set(origin, (originCounts.get(origin) || 0) + 1);

    const roaster = (r.batch_roaster || linkedBatch.roaster || '').trim();
    if (roaster) roasterCounts.set(roaster, (roasterCounts.get(roaster) || 0) + 1);

    const method = normalizeMethodLabel(r.method);
    methodCounts.set(method, (methodCounts.get(method) || 0) + 1);

    const rating = parseNumber(r.rating, 0);
    if (rating > 0) {
      ratingSum += rating;
      ratingCount += 1;
    }

    const batchName = r.batch_name || linkedBatch.name || 'Café de Especialidad';
    const sca = parseNumber(r.batch_sca_score ?? linkedBatch.sca_score, 0);
    const rankScore = (rating * 100) + sca;
    if (!bestCup || rankScore > bestCup._score) {
      bestCup = {
        name: batchName,
        origin: origin || 'Origen Especialidad',
        roaster: roaster || '',
        method,
        rating: rating || 5,
        sca: sca > 0 ? sca : null,
        grind: r.grind || '',
        brew_time: r.brew_time || '',
        _score: rankScore
      };
    }
  }

  const totalBrews = scoped.length;
  const topMethod = topEntry(methodCounts);
  const topMethodPct = topMethod && totalBrews > 0 ? Math.round((topMethod.count / totalBrews) * 100) : 0;
  const topOrigin = topEntry(originCounts);
  const topRoaster = topEntry(roasterCounts);
  const avgRating = ratingCount > 0 ? Number((ratingSum / ratingCount).toFixed(1)) : null;

  const uniqueBatches = Math.max(batchIds.size, allBatches.length > 0 && totalBrews === 0 ? allBatches.length : batchIds.size);
  const archetype = computeArchetype({ topMethod, avgRating, totalBrews, uniqueBatches });

  return {
    targetYear,
    periodLabel,
    isEmpty: totalBrews === 0,
    totalBrews,
    totalCoffeeGrams: Math.round(totalCoffeeGrams),
    totalWaterLiters: Number((totalWaterGrams / 1000).toFixed(1)),
    uniqueBatches,
    topOrigin,
    topRoaster,
    topMethod,
    topMethodPct,
    avgRating,
    bestCup: bestCup ? { ...bestCup, _score: undefined } : null,
    archetype
  };
}
