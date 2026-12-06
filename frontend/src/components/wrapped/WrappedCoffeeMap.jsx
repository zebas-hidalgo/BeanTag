import React, { useMemo } from 'react';
import { m } from 'framer-motion';
import {
  CONTINENT_PATHS,
  computeAdaptiveViewBox,
  formatCoordLabel,
  generateHalftonePathStrings,
  projectOriginPoint
} from '../../utils/coffeeMapGeo';
import { EASE_APPLE } from './motionPresets';

export { formatCoordLabel };

/**
 * Full-bleed edge-to-edge editorial cartography of the user's coffee belt.
 * Optimized to render ~800 halftone dots via just 2 `<path>` elements + Framer `pathLength` arcs.
 */
const WrappedCoffeeMap = React.memo(function WrappedCoffeeMap({
  originsList = [],
  accent = '#85CED1',
  secondary = '#F06449'
}) {
  const geoOrigins = useMemo(() => {
    const matched = (Array.isArray(originsList) ? originsList : []).filter(
      (o) => o && o.isGeoMatched !== false && Number.isFinite(Number(o.lat)) && Number.isFinite(Number(o.lon))
    );
    return matched.length > 0
      ? matched
      : [{ name: 'Colombia · Especialidad', count: 1, lat: 2.5, lon: -75.5, isGeoMatched: true }];
  }, [originsList]);

  const vb = useMemo(() => computeAdaptiveViewBox(geoOrigins), [geoOrigins]);
  const { beltPath, worldPath } = useMemo(() => generateHalftonePathStrings(vb), [vb]);

  const projected = useMemo(
    () =>
      geoOrigins.slice(0, 6).map((orig, idx) => {
        const pt = projectOriginPoint(orig.lat, orig.lon);
        return { ...orig, ...pt, isPrimary: idx === 0 };
      }),
    [geoOrigins]
  );

  const primary = projected[0];
  const strokeWidthDot = vb.w <= 280 ? 2.1 : vb.w <= 460 ? 2.6 : 3.2;

  // Hairline callout placement around primary pin preventing viewport-edge clipping
  const callout = useMemo(() => {
    if (!primary) return null;
    const text = String(primary.name || 'Origen').slice(0, 22);
    const boxW = Math.min(vb.w * 0.48, Math.max(82, text.length * (vb.w <= 280 ? 4.4 : 6.4) + 22));
    const boxH = vb.w <= 280 ? 18 : 22;
    const preferRight = primary.x < vb.x + vb.w * 0.62;
    const bx = preferRight
      ? Math.min(vb.x + vb.w - boxW - 6, primary.x + (vb.w <= 280 ? 14 : 22))
      : Math.max(vb.x + 6, primary.x - boxW - (vb.w <= 280 ? 14 : 22));
    const by = primary.y > vb.y + vb.h * 0.68
      ? Math.max(vb.y + 8, primary.y - boxH - 10)
      : Math.min(vb.y + vb.h - boxH - 8, primary.y + 8);
    const elbowX = preferRight ? bx : bx + boxW;
    const elbowY = by + boxH * 0.5;
    return { text, boxW, boxH, bx, by, elbowX, elbowY, fontSize: vb.w <= 280 ? 7.6 : 10.5 };
  }, [primary, vb]);

  const yNorthTropic = 147.8; // 23.5°N
  const yEquator = 200; // 0°
  const ySouthTropic = 252.2; // 23.5°S

  return (
    <div style={{ position: 'relative', width: '100%' }}>
      {/* Editorial telemetry caption above hairline */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '0 2px 6px',
          borderBottom: '1px solid rgba(133, 206, 209, 0.22)',
          fontSize: '9.5px',
          fontFamily: 'var(--font-mono)',
          letterSpacing: '0.11em',
          color: 'rgba(236, 246, 246, 0.72)'
        }}
      >
        <span>{vb.label}</span>
        <span style={{ color: accent, fontWeight: 700 }}>
          {primary ? formatCoordLabel(primary.lat, primary.lon) : 'COSECHA GLOBAL'}
        </span>
      </div>

      <svg
        viewBox={`${vb.x} ${vb.y} ${vb.w} ${vb.h}`}
        width="100%"
        role="img"
        aria-label="Mapa editorial de orígenes de café"
        style={{ display: 'block', height: 'auto', maxHeight: '220px', overflow: 'visible' }}
      >
        <defs>
          <radialGradient id="btMapHalo" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor={secondary} stopOpacity="0.62" />
            <stop offset="100%" stopColor={secondary} stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* Equator & Tropic Hairlines */}
        <line x1={vb.x} y1={yNorthTropic} x2={vb.x + vb.w} y2={yNorthTropic} stroke="rgba(133, 206, 209, 0.2)" strokeWidth="0.7" strokeDasharray="3 4" />
        <line x1={vb.x} y1={yEquator} x2={vb.x + vb.w} y2={yEquator} stroke="rgba(255, 255, 255, 0.2)" strokeWidth="0.85" strokeDasharray="2 3" />
        <line x1={vb.x} y1={ySouthTropic} x2={vb.x + vb.w} y2={ySouthTropic} stroke="rgba(133, 206, 209, 0.2)" strokeWidth="0.7" strokeDasharray="3 4" />

        {/* Subtle landmass contour outlines */}
        <g fill="rgba(133, 206, 209, 0.05)" stroke="rgba(133, 206, 209, 0.22)" strokeWidth="0.8">
          {CONTINENT_PATHS.map((d, i) => (
            <path key={i} d={d} />
          ))}
        </g>

        {/* High-density halftone matrix collapsed into just 2 GPU path nodes */}
        {worldPath && (
          <path
            d={worldPath}
            fill="none"
            stroke="rgba(236, 246, 246, 0.22)"
            strokeWidth={strokeWidthDot}
            strokeLinecap="round"
          />
        )}
        {beltPath && (
          <path
            d={beltPath}
            fill="none"
            stroke="rgba(133, 206, 209, 0.56)"
            strokeWidth={strokeWidthDot}
            strokeLinecap="round"
          />
        )}

        {/* Animated route arcs from primary origin to secondary origins */}
        {projected.length > 1 && primary && projected.slice(1).map((pt, idx) => {
          const midX = (primary.x + pt.x) / 2;
          const arcLift = Math.max(16, Math.abs(pt.x - primary.x) * 0.16);
          const midY = Math.min(primary.y, pt.y) - arcLift;
          const d = `M ${primary.x} ${primary.y} Q ${midX.toFixed(1)} ${midY.toFixed(1)} ${pt.x} ${pt.y}`;
          return (
            <m.path
              key={`${pt.name}-${idx}`}
              d={d}
              fill="none"
              stroke={accent}
              strokeOpacity="0.82"
              strokeWidth={vb.w <= 280 ? 1.15 : 1.5}
              strokeDasharray="3 3"
              initial={{ pathLength: 0, opacity: 0 }}
              animate={{ pathLength: 1, opacity: 0.85 }}
              transition={{ duration: 0.9, delay: 0.14 + idx * 0.09, ease: EASE_APPLE }}
            />
          );
        })}

        {/* Origin beacons */}
        {projected.map((pt, idx) => {
          const pinScale = vb.w <= 280 ? 0.68 : vb.w <= 460 ? 0.86 : 1;
          return (
            <m.g
              key={pt.name + idx}
              initial={{ opacity: 0, scale: 0.2 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ type: 'spring', stiffness: 420, damping: 24, delay: 0.18 + idx * 0.08 }}
            >
              {pt.isPrimary ? (
                <>
                  <circle cx={pt.x} cy={pt.y} r={16 * pinScale} fill="url(#btMapHalo)" />
                  <circle
                    cx={pt.x}
                    cy={pt.y}
                    r={9.5 * pinScale}
                    fill="none"
                    stroke={secondary}
                    strokeWidth={1.1 * pinScale}
                    className="bt-wrapped-map-pulse"
                  />
                  <circle cx={pt.x} cy={pt.y} r={4.2 * pinScale} fill={secondary} stroke="#071215" strokeWidth={1.3 * pinScale} />
                </>
              ) : (
                <>
                  <circle cx={pt.x} cy={pt.y} r={7.5 * pinScale} fill={accent} fillOpacity="0.22" />
                  <circle cx={pt.x} cy={pt.y} r={3.2 * pinScale} fill={accent} stroke="#071215" strokeWidth={1 * pinScale} />
                </>
              )}
            </m.g>
          );
        })}

        {/* Aeronautical hairline callout for origin #1 */}
        {callout && primary && (
          <m.g
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.45, delay: 0.35 }}
          >
            <path
              d={`M ${primary.x} ${primary.y} L ${callout.elbowX} ${callout.elbowY}`}
              fill="none"
              stroke={secondary}
              strokeWidth={vb.w <= 280 ? 0.8 : 1}
              strokeOpacity="0.88"
            />
            <rect
              x={callout.bx}
              y={callout.by}
              width={callout.boxW}
              height={callout.boxH}
              rx={4}
              fill="rgba(7, 18, 21, 0.88)"
              stroke="rgba(133, 206, 209, 0.45)"
              strokeWidth="0.7"
            />
            <text
              x={callout.bx + callout.boxW / 2}
              y={callout.by + callout.boxH * 0.66}
              textAnchor="middle"
              fill="#ECF6F6"
              fontSize={callout.fontSize}
              fontFamily="JetBrains Mono, monospace"
              fontWeight="700"
            >
              {callout.text}
            </text>
          </m.g>
        )}
      </svg>
    </div>
  );
});

export default WrappedCoffeeMap;
