import React, { useEffect, useRef } from 'react';
import {
  m,
  useMotionTemplate,
  useMotionValue,
  useReducedMotion,
  useSpring,
  useTransform
} from 'framer-motion';
import { WRAPPED_STORY_THEMES } from '../../utils/cardGenerator';
import { SPRING_CARD_TILT } from './motionPresets';

/**
 * Collector's Passport Card for Slide 7.
 * Strictly separates outer 3D perspective & tilt (`transform-style: preserve-3d`)
 * from inner `overflow: hidden; isolation: isolate` surface so iOS Safari never
 * drops specular layers or flickers. Drives tilt via MotionValues (0 re-renders).
 */
export default function HolographicPassportCard({
  stats,
  themeId = 'aqua27',
  gyroEnabled = false
}) {
  const cardRef = useRef(null);
  const reduced = useReducedMotion();
  const palette = WRAPPED_STORY_THEMES[themeId] || WRAPPED_STORY_THEMES.aqua27;

  const rawX = useMotionValue(0); // -1..1 horizontal pointer/gyro
  const rawY = useMotionValue(0); // -1..1 vertical pointer/gyro

  const smoothX = useSpring(rawX, SPRING_CARD_TILT);
  const smoothY = useSpring(rawY, SPRING_CARD_TILT);

  const rotateY = useTransform(smoothX, [-1, 1], [-9, 9]);
  const rotateX = useTransform(smoothY, [-1, 1], [8, -8]);

  // Specular foil shifts smoothly ONLY when tilted or touched (no idle shimmer loop)
  const glareX = useTransform(smoothX, [-1, 1], [15, 85]);
  const glareY = useTransform(smoothY, [-1, 1], [15, 85]);
  const glareAngle = useTransform(smoothX, [-1, 1], [108, 148]);
  const specularBg = useMotionTemplate`radial-gradient(circle at ${glareX}% ${glareY}%, rgba(255,255,255,0.22) 0%, rgba(133,206,209,0.09) 34%, transparent 66%), linear-gradient(${glareAngle}deg, transparent 32%, rgba(244,239,230,0.08) 49%, transparent 66%)`;

  // Subtle internal content parallax without translateZ bugs on Safari
  const innerOffsetX = useTransform(smoothX, [-1, 1], [-4, 4]);
  const innerOffsetY = useTransform(smoothY, [-1, 1], [-3, 3]);

  useEffect(() => {
    if (!gyroEnabled || reduced || typeof window === 'undefined') return undefined;
    let baseBeta = null;
    let baseGamma = null;

    const handleOrientation = (ev) => {
      if (!Number.isFinite(ev.beta) || !Number.isFinite(ev.gamma)) return;
      if (baseBeta === null) {
        baseBeta = ev.beta;
        baseGamma = ev.gamma;
      }
      const dx = Math.max(-1, Math.min(1, (ev.gamma - baseGamma) / 24));
      const dy = Math.max(-1, Math.min(1, (ev.beta - baseBeta) / 24));
      rawX.set(dx);
      rawY.set(dy);
    };

    window.addEventListener('deviceorientation', handleOrientation);
    return () => window.removeEventListener('deviceorientation', handleOrientation);
  }, [gyroEnabled, reduced, rawX, rawY]);

  const handlePointerMove = (e) => {
    if (reduced || !cardRef.current) return;
    const rect = cardRef.current.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1;
    rawX.set(Math.max(-1, Math.min(1, nx)));
    rawY.set(Math.max(-1, Math.min(1, ny)));
  };

  const resetTilt = () => {
    rawX.set(0);
    rawY.set(0);
  };

  const plateThumb = `${import.meta.env.BASE_URL}wrapped/plate-01-obsidian-monolith.jpg`;

  return (
    <div
      style={{
        width: '100%',
        maxWidth: '372px',
        perspective: '1100px',
        touchAction: 'pan-y'
      }}
    >
      <m.div
        ref={cardRef}
        onPointerMove={handlePointerMove}
        onPointerLeave={resetTilt}
        onPointerUp={resetTilt}
        style={{
          rotateX: reduced ? 0 : rotateX,
          rotateY: reduced ? 0 : rotateY,
          transformStyle: 'preserve-3d',
          willChange: 'transform',
          borderRadius: '22px',
          boxShadow: '0 26px 64px rgba(0, 0, 0, 0.58), 0 0 0 1px rgba(244, 239, 230, 0.14)'
        }}
      >
        <div
          style={{
            position: 'relative',
            borderRadius: '22px',
            overflow: 'hidden',
            isolation: 'isolate',
            background: palette.bg,
            color: palette.ink
          }}
        >
          {/* Cropped studio monolith strip header */}
          <div
            style={{
              position: 'relative',
              height: '88px',
              overflow: 'hidden',
              borderBottom: `1px solid ${palette.border}`
            }}
          >
            <img
              src={plateThumb}
              alt=""
              aria-hidden="true"
              style={{
                width: '100%',
                height: '220px',
                objectFit: 'cover',
                objectPosition: '50% 62%',
                filter: themeId === 'cereza'
                  ? 'sepia(0.35) hue-rotate(-22deg) saturate(1.15) contrast(1.05)'
                  : themeId === 'noir'
                    ? 'sepia(0.45) contrast(1.06)'
                    : 'contrast(1.06)',
                opacity: 0.88
              }}
            />
            <div
              aria-hidden="true"
              style={{
                position: 'absolute',
                inset: 0,
                background: `linear-gradient(180deg, rgba(9,13,14,0.22) 0%, ${palette.bg} 100%)`
              }}
            />
            <div
              style={{
                position: 'relative',
                zIndex: 2,
                height: '100%',
                padding: '12px 16px',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                <span
                  style={{
                    fontFamily: 'var(--font-mono)',
                    fontSize: '9.5px',
                    letterSpacing: '0.16em',
                    fontWeight: 700,
                    color: palette.accent
                  }}
                >
                  PASAPORTE BARISTA
                </span>
                <span
                  style={{
                    fontFamily: 'var(--font-mono)',
                    fontSize: '9.5px',
                    letterSpacing: '0.1em',
                    color: palette.muted
                  }}
                >
                  {stats?.passportCode || `BT-${stats?.targetYear || 2026}`}
                </span>
              </div>
              <div
                style={{
                  fontFamily: 'var(--font-mono)',
                  fontSize: '10px',
                  letterSpacing: '0.14em',
                  color: palette.muted,
                  textTransform: 'uppercase'
                }}
              >
                {stats?.archetype?.tag || 'ESPECIALIDAD · EDICIÓN ANUAL'}
              </div>
            </div>
          </div>

          {/* Core Passport Typography & Metrics */}
          <m.div
            style={{
              position: 'relative',
              zIndex: 2,
              padding: '14px 16px 16px',
              x: reduced ? 0 : innerOffsetX,
              y: reduced ? 0 : innerOffsetY
            }}
          >
            <div
              style={{
                fontFamily: 'var(--font-display)',
                fontSize: '1.52rem',
                fontWeight: 800,
                lineHeight: 1.06,
                letterSpacing: '-0.025em',
                color: palette.ink
              }}
            >
              {stats?.archetype?.title || 'Barista de Autor'}
            </div>
            <p
              style={{
                margin: '6px 0 0',
                fontFamily: 'var(--font-editorial)',
                fontStyle: 'italic',
                fontSize: '1.02rem',
                lineHeight: 1.24,
                color: palette.muted
              }}
            >
              {stats?.archetype?.subtitle}
            </p>

            {/* Hairline 2x2 Passport Ledger */}
            <div
              style={{
                marginTop: '14px',
                display: 'grid',
                gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                borderTop: `1px solid ${palette.border}`,
                borderLeft: `1px solid ${palette.border}`
              }}
            >
              {[
                { k: 'TAZAS', v: `${stats?.totalBrews || 0}` },
                { k: 'ORIGEN', v: stats?.topOrigin?.name || 'Especialidad' },
                { k: 'MÉTODO', v: stats?.topMethod?.name || 'V60' },
                { k: 'CAFÉ', v: stats?.coffeeDisplay || `${stats?.totalCoffeeGrams || 0} g` }
              ].map((cell) => (
                <div
                  key={cell.k}
                  style={{
                    padding: '9px 10px',
                    borderRight: `1px solid ${palette.border}`,
                    borderBottom: `1px solid ${palette.border}`,
                    background: palette.surface
                  }}
                >
                  <div
                    style={{
                      fontFamily: 'var(--font-mono)',
                      fontSize: '9px',
                      letterSpacing: '0.12em',
                      color: palette.accent,
                      fontWeight: 700
                    }}
                  >
                    {cell.k}
                  </div>
                  <div
                    style={{
                      marginTop: '2px',
                      fontFamily: 'var(--font-mono)',
                      fontSize: '0.86rem',
                      fontWeight: 700,
                      color: palette.ink,
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis'
                    }}
                  >
                    {cell.v}
                  </div>
                </div>
              ))}
            </div>

            {stats?.topFlavorNotes?.length > 0 && (
              <div
                style={{
                  marginTop: '11px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '8px',
                  fontFamily: 'var(--font-mono)',
                  fontSize: '10px',
                  color: palette.muted
                }}
              >
                <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {stats.topFlavorNotes.slice(0, 3).join(' / ')}
                </span>
                <span style={{ color: palette.secondary, fontWeight: 700, flexShrink: 0 }}>
                  {stats.periodLabel}
                </span>
              </div>
            )}
          </m.div>

          {/* Reactive Specular Foil Overlay (idle invisible, activates cleanly on tilt) */}
          {!reduced && (
            <m.div
              aria-hidden="true"
              style={{
                position: 'absolute',
                inset: 0,
                pointerEvents: 'none',
                zIndex: 4,
                background: specularBg,
                mixBlendMode: 'screen'
              }}
            />
          )}
        </div>
      </m.div>
    </div>
  );
}
