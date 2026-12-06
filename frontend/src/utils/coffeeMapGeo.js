/**
 * coffeeMapGeo.js — Pure JS cartographic math & Coffee Belt halftone generator
 * Zero React dependencies so it can be shared safely between WrappedCoffeeMap.jsx
 * and Node/Canvas cardGenerator.js verification scripts.
 */

// Equirectangular projection into an 800x400 world grid
export function projectOriginPoint(lat, lon) {
  const safeLat = Math.max(-58, Math.min(72, Number(lat) || 0));
  const safeLon = Math.max(-175, Math.min(175, Number(lon) || 0));
  return {
    x: Number((((safeLon + 180) / 360) * 800).toFixed(1)),
    y: Number((((90 - safeLat) / 180) * 400).toFixed(1))
  };
}

export function formatCoordLabel(lat, lon) {
  const nLat = Number(lat) || 0;
  const nLon = Number(lon) || 0;
  const la = `${Math.abs(nLat).toFixed(1)}°${nLat >= 0 ? 'N' : 'S'}`;
  const lo = `${Math.abs(nLon).toFixed(1)}°${nLon >= 0 ? 'E' : 'W'}`;
  return `${la} · ${lo}`;
}

// Haversine great-circle distance in km
export function haversineKm(lat1, lon1, lat2, lon2) {
  const R = 6371;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad((Number(lat2) || 0) - (Number(lat1) || 0));
  const dLon = toRad((Number(lon2) || 0) - (Number(lon1) || 0));
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(Number(lat1) || 0)) *
      Math.cos(toRad(Number(lat2) || 0)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  return Math.round(2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

// Unified polygon rings for halftone dot-matrix sampling, SVG outlines, and Canvas 2D rendering
export const CONTINENT_POLYGONS = [
  // North & Central America
  [[122,89],[144,78],[211,78],[256,93],[244,104],[236,109],[222,126],[220,144],[202,140],[184,142],[207,153],[198,164],[216,175],[222,181],[214,185],[194,170],[167,156],[156,149],[140,129]],
  // South America
  [[227,187],[231,178],[262,178],[292,193],[322,213],[315,235],[304,251],[280,278],[264,300],[249,320],[238,293],[229,227],[220,204]],
  // Africa
  [[369,140],[380,124],[422,118],[471,131],[486,154],[496,173],[513,173],[498,196],[491,207],[478,253],[461,268],[442,276],[431,249],[427,213],[418,191],[382,189],[362,167]],
  // Madagascar
  [[509,227],[511,244],[500,256],[498,238]],
  // Europe, Arabian Peninsula & Mainland Asia
  [[380,118],[391,93],[422,71],[462,53],[556,62],[700,84],[687,122],[669,133],[654,154],[642,173],[631,197],[622,184],[613,164],[600,151],[585,168],[572,182],[561,164],[551,147],[524,144],[531,151],[506,169],[500,171],[480,138],[462,118],[433,116],[408,120],[389,120]],
  // Sumatra
  [[611,188],[622,194],[638,213],[630,215],[611,194]],
  // Java
  [[634,213],[656,216],[656,222],[634,219]],
  // Borneo
  [[644,196],[662,187],[662,208],[644,208]],
  // Sulawesi
  [[664,196],[679,195],[674,213],[664,210]],
  // New Guinea
  [[690,203],[734,221],[722,226],[690,209]],
  // Australia
  [[689,227],[718,224],[740,260],[727,284],[691,271],[656,276],[653,249],[673,236]]
];

export const CONTINENT_PATHS = CONTINENT_POLYGONS.map(
  (ring) => `${ring.map(([x, y], idx) => `${idx === 0 ? 'M' : 'L'} ${x} ${y}`).join(' ')} Z`
);

export function pointInRing(px, py, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    const intersect = (yi > py) !== (yj > py) && px < ((xj - xi) * (py - yi)) / (yj - yi + 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

// Adaptive framing centered on the user's actual coffee regions
export function computeAdaptiveViewBox(origins = []) {
  const valid = (Array.isArray(origins) ? origins : []).filter(
    (o) => o && Number.isFinite(Number(o.lat)) && Number.isFinite(Number(o.lon)) && o.isGeoMatched !== false
  );
  if (valid.length === 0) {
    return { x: 60, y: 72, w: 690, h: 265, label: 'COFFEE BELT · 23.5°N – 23.5°S', step: 7.5 };
  }

  let minLon = Infinity;
  let maxLon = -Infinity;
  valid.forEach((o) => {
    const lon = Number(o.lon);
    if (lon < minLon) minLon = lon;
    if (lon > maxLon) maxLon = lon;
  });

  if (maxLon < -30 && minLon < -30) {
    return { x: 118, y: 108, w: 250, h: 185, label: 'AMÉRICAS · CINTURÓN ANDINO', step: 5.5 };
  }
  if (maxLon < 62 && minLon >= -118) {
    return { x: 130, y: 96, w: 435, h: 224, label: 'ATLÁNTICO CAFETERO', step: 6.5 };
  }
  return { x: 60, y: 72, w: 690, h: 265, label: 'COFFEE BELT · 23.5°N – 23.5°S', step: 7.5 };
}

/**
 * Collapses ~800 halftone circles into just 2 SVG `<path>` `d` strings
 * (`M x y L x y`) rendered with `strokeLinecap="round"`, eliminating ~99% of SVG DOM nodes.
 */
export function generateHalftonePathStrings(viewBox) {
  const vb = viewBox || { x: 60, y: 72, w: 690, h: 265, step: 7.5 };
  const step = vb.step || 7.5;
  const xMin = Math.max(60, vb.x - 10);
  const xMax = Math.min(745, vb.x + vb.w + 10);
  const yMin = Math.max(76, vb.y - 8);
  const yMax = Math.min(334, vb.y + vb.h + 8);

  const beltSegments = [];
  const worldSegments = [];
  let dotCount = 0;

  for (let y = yMin; y <= yMax; y += step) {
    const rowShift = Math.round(y / step) % 2 === 0 ? 0 : step * 0.5;
    const inBelt = y >= 147.8 && y <= 252.2;
    for (let x = xMin + rowShift; x <= xMax; x += step) {
      if (CONTINENT_POLYGONS.some((ring) => pointInRing(x, y, ring))) {
        const px = Number(x.toFixed(1));
        const py = Number(y.toFixed(1));
        const seg = `M${px} ${py}L${px} ${py}`;
        if (inBelt) beltSegments.push(seg);
        else worldSegments.push(seg);
        dotCount += 1;
      }
    }
  }

  return {
    beltPath: beltSegments.join(' '),
    worldPath: worldSegments.join(' '),
    dotCount
  };
}
