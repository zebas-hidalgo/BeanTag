import React, { useMemo } from 'react';

// Equirectangular projection into a 800x400 canvas, cropped via viewBox to frame the Coffee Belt
export function projectOriginPoint(lat, lon) {
  const safeLat = Math.max(-58, Math.min(72, Number(lat) || 0));
  const safeLon = Math.max(-175, Math.min(175, Number(lon) || 0));
  return {
    x: Number((((safeLon + 180) / 360) * 800).toFixed(1)),
    y: Number((((90 - safeLat) / 180) * 400).toFixed(1))
  };
}

export function formatCoordLabel(lat, lon) {
  const la = `${Math.abs(Number(lat) || 0).toFixed(1)}°${Number(lat) >= 0 ? 'N' : 'S'}`;
  const lo = `${Math.abs(Number(lon) || 0).toFixed(1)}°${Number(lon) >= 0 ? 'E' : 'W'}`;
  return `${la} · ${lo}`;
}

// Unified polygon rings for both halftone dot-matrix sampling and delicate coastline silhouette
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

export function generateHalftoneDots(step = 8) {
  const dots = [];
  for (let y = 78; y <= 332; y += step) {
    const rowShift = Math.round(y / step) % 2 === 0 ? 0 : step * 0.5;
    for (let x = 66 + rowShift; x <= 744; x += step) {
      if (CONTINENT_POLYGONS.some((ring) => pointInRing(x, y, ring))) {
        dots.push({ x: Number(x.toFixed(1)), y: Number(y.toFixed(1)) });
      }
    }
  }
  return dots;
}

export default function WrappedCoffeeMap({ originsList = [], accent = '#85CED1', secondary = '#F06449' }) {
  const safeOrigins = originsList.length > 0
    ? originsList
    : [{ name: 'Colombia', count: 1, lat: 2.5, lon: -75.5 }];

  const projected = safeOrigins.slice(0, 6).map((orig, idx) => {
    const pt = projectOriginPoint(orig.lat, orig.lon);
    return { ...orig, ...pt, isPrimary: idx === 0 };
  });

  const dots = useMemo(() => generateHalftoneDots(8), []);
  const primary = projected[0];

  const yNorthTropic = 147.8; // 23.5°N
  const yEquator = 200;       // 0°
  const ySouthTropic = 252.2; // 23.5°S

  return (
    <div
      style={{
        position: 'relative',
        width: '100%',
        borderRadius: '18px',
        overflow: 'hidden',
        border: '1px solid rgba(133, 206, 209, 0.24)',
        background: 'linear-gradient(180deg, rgba(5, 13, 16, 0.72) 0%, rgba(4, 10, 12, 0.88) 100%)',
        boxShadow: '0 24px 56px rgba(0, 0, 0, 0.44)'
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '10px 14px 2px',
          fontSize: '10px',
          fontFamily: 'var(--font-mono)',
          letterSpacing: '0.09em',
          color: 'rgba(133, 206, 209, 0.82)'
        }}
      >
        <span>COFFEE BELT · 23.5°N – 23.5°S</span>
        <span>{formatCoordLabel(primary.lat, primary.lon)}</span>
      </div>

      <svg
        viewBox="60 72 690 265"
        role="img"
        aria-label={`Mapa halftone de orígenes: ${projected.map((o) => o.name).join(', ')}`}
        style={{ width: '100%', height: 'auto', display: 'block' }}
      >
        {/* Subtle graticule hairlines */}
        <g stroke="rgba(133, 206, 209, 0.07)" strokeWidth="0.7">
          {[180, 290, 400, 510, 620].map((x) => (
            <line key={`v-${x}`} x1={x} y1="72" x2={x} y2="337" />
          ))}
          <line x1="60" y1={yEquator} x2="750" y2={yEquator} strokeDasharray="3 4" />
        </g>

        {/* Highlighted Coffee Belt Tropic Band */}
        <rect
          x="60"
          y={yNorthTropic}
          width="690"
          height={ySouthTropic - yNorthTropic}
          fill="rgba(133, 206, 209, 0.06)"
        />
        <line x1="60" y1={yNorthTropic} x2="750" y2={yNorthTropic} stroke="rgba(133, 206, 209, 0.3)" strokeWidth="0.85" strokeDasharray="3 4" />
        <line x1="60" y1={ySouthTropic} x2="750" y2={ySouthTropic} stroke="rgba(133, 206, 209, 0.3)" strokeWidth="0.85" strokeDasharray="3 4" />

        {/* Delicate landmass fill under halftone dots for continuous island readability */}
        <g fill="rgba(133, 206, 209, 0.07)" stroke="rgba(133, 206, 209, 0.16)" strokeWidth="0.7" strokeLinejoin="round">
          {CONTINENT_PATHS.map((d, i) => (
            <path key={i} d={d} />
          ))}
        </g>

        {/* Luxury Halftone Dot-Matrix World Continents */}
        <g>
          {dots.map((d, i) => {
            const inBelt = d.y >= yNorthTropic && d.y <= ySouthTropic;
            return (
              <circle
                key={i}
                cx={d.x}
                cy={d.y}
                r={inBelt ? 1.65 : 1.25}
                fill={inBelt ? accent : '#ECF6F6'}
                fillOpacity={inBelt ? 0.56 : 0.24}
              />
            );
          })}
        </g>

        {/* Self-drawing animated trajectory arcs from primary origin */}
        {projected.slice(1).map((pt) => {
          const midX = (primary.x + pt.x) / 2;
          const dist = Math.hypot(pt.x - primary.x, pt.y - primary.y);
          const midY = Math.min(primary.y, pt.y) - Math.min(54, dist * 0.22);
          return (
            <path
              key={`arc-${pt.name}`}
              d={`M ${primary.x} ${primary.y} Q ${midX} ${midY} ${pt.x} ${pt.y}`}
              fill="none"
              stroke={accent}
              strokeWidth="1.4"
              strokeOpacity="0.75"
              className="bt-wrapped-arc-draw"
            />
          );
        })}

        {/* Origin Markers & Dark Glass Pill Labels */}
        {projected.map((pt, idx) => {
          const color = pt.isPrimary ? secondary : accent;
          const shortLabel = String(pt.name || '').split(',')[0].slice(0, 14);
          const placeRight = pt.x < 540;
          const yOff = idx % 2 === 0 ? -15 : 9;
          const labelW = Math.max(44, shortLabel.length * 6.8 + 14);
          const boxX = placeRight ? pt.x + 8 : pt.x - 8 - labelW;
          const boxY = pt.y + yOff - 9;

          return (
            <g key={`pin-${pt.name}`}>
              <circle
                cx={pt.x}
                cy={pt.y}
                r={pt.isPrimary ? 13 : 8.5}
                fill={color}
                fillOpacity="0.25"
                className="bt-wrapped-map-pulse"
              />
              <circle
                cx={pt.x}
                cy={pt.y}
                r={pt.isPrimary ? 5.2 : 3.8}
                fill={color}
                stroke="#071215"
                strokeWidth="1.6"
              />
              {idx < 4 && (
                <g>
                  <rect
                    x={boxX}
                    y={boxY}
                    width={labelW}
                    height="17"
                    rx="8.5"
                    fill="rgba(7, 18, 21, 0.88)"
                    stroke={color}
                    strokeWidth="0.9"
                    strokeOpacity="0.75"
                  />
                  <text
                    x={boxX + labelW / 2}
                    y={boxY + 11.5}
                    textAnchor="middle"
                    fill="#ECF6F6"
                    fontSize="9.5"
                    fontWeight="700"
                    fontFamily="var(--font-mono)"
                  >
                    {shortLabel}
                  </text>
                </g>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}
