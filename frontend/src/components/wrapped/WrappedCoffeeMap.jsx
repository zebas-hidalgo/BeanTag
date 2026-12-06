import React from 'react';

// Equirectangular projection into a 800x400 canvas, cropped via viewBox to frame the Coffee Belt
export function projectOriginPoint(lat, lon) {
  const safeLat = Math.max(-58, Math.min(72, Number(lat) || 0));
  const safeLon = Math.max(-175, Math.min(175, Number(lon) || 0));
  return {
    x: Number((((safeLon + 180) / 360) * 800).toFixed(1)),
    y: Number((((90 - safeLat) / 180) * 400).toFixed(1))
  };
}

// Clean editorial continent outlines projected in 800x400 world space
export const CONTINENT_PATHS = [
  // North & Central America
  'M 122 89 L 144 78 L 211 78 L 256 93 L 236 109 L 220 144 L 184 142 L 207 153 L 198 164 L 222 181 L 214 185 L 194 170 L 167 156 L 156 149 L 140 129 Z',
  // South America
  'M 227 187 L 231 178 L 262 178 L 322 213 L 304 251 L 280 278 L 249 320 L 238 293 L 229 227 L 220 204 Z',
  // Africa
  'M 369 140 L 380 124 L 422 118 L 471 131 L 496 173 L 513 173 L 491 207 L 478 253 L 442 276 L 431 249 L 427 213 L 418 191 L 382 189 L 362 167 Z',
  // Madagascar
  'M 509 227 L 511 244 L 500 256 L 498 238 Z',
  // Europe, Arabian Peninsula & Mainland Asia
  'M 380 118 L 391 93 L 422 71 L 462 53 L 556 62 L 700 84 L 687 122 L 669 133 L 642 173 L 631 197 L 622 184 L 613 164 L 600 151 L 572 182 L 551 147 L 524 144 L 531 151 L 500 171 L 480 138 L 462 118 L 433 116 L 389 120 Z',
  // Sumatra & Java
  'M 613 189 L 636 213 L 629 213 L 611 191 Z M 636 214 L 654 219 L 653 216 L 636 213 Z',
  // Borneo & Sulawesi
  'M 644 198 L 662 187 L 660 207 L 644 207 Z M 664 198 L 678 197 L 671 211 L 664 209 Z',
  // New Guinea
  'M 693 204 L 733 222 L 720 220 L 691 207 Z',
  // Australia
  'M 689 227 L 718 224 L 740 260 L 727 284 L 691 271 L 656 276 L 653 249 L 673 236 Z'
];

export default function WrappedCoffeeMap({ originsList = [], accent = '#85CED1', secondary = '#F06449' }) {
  const safeOrigins = originsList.length > 0
    ? originsList
    : [{ name: 'Colombia', count: 1, lat: 2.5, lon: -75.5 }];

  const projected = safeOrigins.slice(0, 6).map((orig, idx) => {
    const pt = projectOriginPoint(orig.lat, orig.lon);
    return { ...orig, ...pt, isPrimary: idx === 0 };
  });

  const primary = projected[0];

  // Tropics & Equator coordinates in 800x400 space
  const yNorthTropic = 147.8; // 23.5°N
  const yEquator = 200;       // 0°
  const ySouthTropic = 252.2; // 23.5°S

  return (
    <div
      style={{
        position: 'relative',
        width: '100%',
        borderRadius: '20px',
        overflow: 'hidden',
        border: '1px solid rgba(133, 206, 209, 0.24)',
        background: 'rgba(5, 13, 15, 0.65)',
        boxShadow: '0 20px 50px rgba(0,0,0,0.38)'
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '8px 12px 0',
          fontSize: '10px',
          fontFamily: 'var(--font-mono)',
          letterSpacing: '0.08em',
          color: 'rgba(133, 206, 209, 0.78)'
        }}
      >
        <span>COFFEE BELT · 23.5°N – 23.5°S</span>
        <span>{projected.length} {projected.length === 1 ? 'ORIGEN' : 'ORÍGENES'}</span>
      </div>

      <svg
        viewBox="60 72 690 265"
        role="img"
        aria-label={`Mapa mundial de orígenes: ${projected.map((o) => o.name).join(', ')}`}
        style={{ width: '100%', height: 'auto', display: 'block' }}
      >
        {/* Subtle graticule grid */}
        <g stroke="rgba(133, 206, 209, 0.08)" strokeWidth="0.8">
          {[180, 290, 400, 510, 620].map((x) => (
            <line key={`v-${x}`} x1={x} y1="72" x2={x} y2="337" />
          ))}
          <line x1="60" y1={yEquator} x2="750" y2={yEquator} strokeDasharray="3 4" />
        </g>

        {/* Highlighted Coffee Belt band */}
        <rect
          x="60"
          y={yNorthTropic}
          width="690"
          height={ySouthTropic - yNorthTropic}
          fill="rgba(133, 206, 209, 0.065)"
        />
        <line
          x1="60"
          y1={yNorthTropic}
          x2="750"
          y2={yNorthTropic}
          stroke="rgba(133, 206, 209, 0.28)"
          strokeWidth="0.9"
          strokeDasharray="4 4"
        />
        <line
          x1="60"
          y1={ySouthTropic}
          x2="750"
          y2={ySouthTropic}
          stroke="rgba(133, 206, 209, 0.28)"
          strokeWidth="0.9"
          strokeDasharray="4 4"
        />

        {/* Continents */}
        <g
          fill="rgba(236, 246, 246, 0.14)"
          stroke="rgba(133, 206, 209, 0.42)"
          strokeWidth="1.05"
          strokeLinejoin="round"
        >
          {CONTINENT_PATHS.map((d, i) => (
            <path key={i} d={d} />
          ))}
        </g>

        {/* Curved trajectory arcs from primary origin to secondary origins */}
        {projected.slice(1).map((pt) => {
          const midX = (primary.x + pt.x) / 2;
          const dist = Math.hypot(pt.x - primary.x, pt.y - primary.y);
          const midY = Math.min(primary.y, pt.y) - Math.min(52, dist * 0.22);
          return (
            <path
              key={`arc-${pt.name}`}
              d={`M ${primary.x} ${primary.y} Q ${midX} ${midY} ${pt.x} ${pt.y}`}
              fill="none"
              stroke={accent}
              strokeWidth="1.35"
              strokeOpacity="0.6"
              strokeDasharray="4 3"
            />
          );
        })}

        {/* Origin Markers & Clean Labels */}
        {projected.map((pt, idx) => {
          const color = pt.isPrimary ? secondary : accent;
          const shortLabel = String(pt.name || '').split(',')[0].slice(0, 14);
          const placeRight = pt.x < 560;
          const labelYOffset = idx % 2 === 0 ? -9 : 13;
          return (
            <g key={`pin-${pt.name}`}>
              <circle
                cx={pt.x}
                cy={pt.y}
                r={pt.isPrimary ? 11 : 7}
                fill={color}
                fillOpacity="0.22"
                className="bt-wrapped-map-pulse"
              />
              <circle
                cx={pt.x}
                cy={pt.y}
                r={pt.isPrimary ? 5.2 : 3.8}
                fill={color}
                stroke="#071214"
                strokeWidth="1.5"
              />
              {idx < 4 && (
                <text
                  x={pt.x + (placeRight ? 9 : -9)}
                  y={pt.y + labelYOffset}
                  textAnchor={placeRight ? 'start' : 'end'}
                  fill="#ECF6F6"
                  fontSize="11"
                  fontWeight="700"
                  fontFamily="var(--font-mono)"
                  style={{ paintOrder: 'stroke', stroke: '#071214', strokeWidth: '3px' }}
                >
                  {shortLabel}
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}
