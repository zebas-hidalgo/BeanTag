import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Sparkles, X, Share2, Download, Volume2, VolumeX, Pause, Play,
  RotateCcw, Star, ChevronLeft, ChevronRight
} from 'lucide-react';
import { computeWrappedStats } from '../utils/wrappedStats';
import { createWrappedAudioEngine } from '../utils/wrappedAudio';
import { generateWrappedStoryImage, WRAPPED_STORY_THEMES } from '../utils/cardGenerator';
import { shareImageNative, STICKER_HINTS } from '../utils/clipboard';
import WrappedStage3D from './wrapped/WrappedStage3D';
import WrappedCoffeeMap from './wrapped/WrappedCoffeeMap';

const TOTAL_SLIDES = 8;
const AUTO_ADVANCE_MS = 6500;

const SLIDE_THEMES = [
  // 0: Portada Obsidian + Aqua
  { isLight: false, bg: '#0B0F10', ink: '#F4EFE6', muted: 'rgba(244, 239, 230, 0.72)', accent: '#85CED1', accentInk: '#091315', hairline: 'rgba(244, 239, 230, 0.2)', trackBg: 'rgba(244, 239, 230, 0.22)', chromeBg: 'rgba(11, 15, 16, 0.45)' },
  // 1: Ritual & Volumen — Aqua Splash Pantone 2027 Full-Bleed
  { isLight: true, bg: '#85CED1', ink: '#091315', muted: 'rgba(9, 19, 21, 0.76)', accent: '#091315', accentInk: '#85CED1', hairline: 'rgba(9, 19, 21, 0.22)', trackBg: 'rgba(9, 19, 21, 0.18)', chromeBg: 'rgba(255, 255, 255, 0.24)' },
  // 2: Reloj Barista — Alabaster Cream Full-Bleed
  { isLight: true, bg: '#F4EFE6', ink: '#0B0F10', muted: 'rgba(11, 15, 16, 0.68)', accent: '#B93524', accentInk: '#F4EFE6', hairline: 'rgba(11, 15, 16, 0.18)', trackBg: 'rgba(11, 15, 16, 0.16)', chromeBg: 'rgba(11, 15, 16, 0.06)' },
  // 3: Método Rey — Cereza Roast Full-Bleed
  { isLight: false, bg: '#B93524', ink: '#F4EFE6', muted: 'rgba(244, 239, 230, 0.82)', accent: '#F4EFE6', accentInk: '#B93524', hairline: 'rgba(244, 239, 230, 0.26)', trackBg: 'rgba(244, 239, 230, 0.25)', chromeBg: 'rgba(60, 12, 7, 0.35)' },
  // 4: Mapa Mundial — Deep Ocean Obsidian
  { isLight: false, bg: '#081316', ink: '#ECF6F6', muted: 'rgba(236, 246, 246, 0.72)', accent: '#85CED1', accentInk: '#091315', hairline: 'rgba(133, 206, 209, 0.24)', trackBg: 'rgba(133, 206, 209, 0.22)', chromeBg: 'rgba(8, 19, 22, 0.55)' },
  // 5: ADN Sensorial — Alabaster Cream Full-Bleed
  { isLight: true, bg: '#F4EFE6', ink: '#0B0F10', muted: 'rgba(11, 15, 16, 0.68)', accent: '#B93524', accentInk: '#F4EFE6', hairline: 'rgba(11, 15, 16, 0.18)', trackBg: 'rgba(11, 15, 16, 0.16)', chromeBg: 'rgba(11, 15, 16, 0.06)' },
  // 6: Tu Mejor Taza — Gallery Obsidian
  { isLight: false, bg: '#0B0F10', ink: '#F4EFE6', muted: 'rgba(244, 239, 230, 0.74)', accent: '#E8B86D', accentInk: '#1A1106', hairline: 'rgba(232, 184, 109, 0.32)', trackBg: 'rgba(244, 239, 230, 0.22)', chromeBg: 'rgba(11, 15, 16, 0.55)' },
  // 7: Arquetipo & Share — Signature Obsidian
  { isLight: false, bg: '#0B0F10', ink: '#F4EFE6', muted: 'rgba(244, 239, 230, 0.74)', accent: '#85CED1', accentInk: '#091315', hairline: 'rgba(244, 239, 230, 0.22)', trackBg: 'rgba(244, 239, 230, 0.22)', chromeBg: 'rgba(11, 15, 16, 0.55)' }
];

function useCountUp(target, activeKey, duration = 850) {
  const numeric = Number(target) || 0;
  const isFloat = !Number.isInteger(numeric);
  const [val, setVal] = useState(0);

  useEffect(() => {
    const reduced = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduced || numeric === 0) {
      setVal(numeric);
      return undefined;
    }
    let raf = 0;
    const t0 = performance.now();
    const step = (now) => {
      const p = Math.min(1, (now - t0) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      const next = numeric * eased;
      setVal(isFloat ? Number(next.toFixed(1)) : Math.round(next));
      if (p < 1) raf = window.requestAnimationFrame(step);
    };
    setVal(0);
    raf = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(raf);
  }, [numeric, isFloat, activeKey, duration]);

  return val;
}

function RadialClockDial({ peakHour = 9, ink = '#0B0F10', accent = '#B93524', hairline = 'rgba(11,15,16,0.18)' }) {
  const cx = 70;
  const cy = 70;
  const r = 50;
  const startH = peakHour - 1.5;
  const endH = peakHour + 1.5;
  const polar = (hr) => {
    const rad = ((hr / 24) * 360 - 90) * (Math.PI / 180);
    return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
  };
  const p1 = polar(startH);
  const p2 = polar(endH);

  return (
    <svg width="132" height="132" viewBox="0 0 140 140" role="img" aria-label={`Reloj 24 horas pico ${peakHour}:00`}>
      <circle cx={cx} cy={cy} r={r} fill="none" stroke={hairline} strokeWidth="6" />
      {Array.from({ length: 24 }).map((_, h) => {
        const a = ((h / 24) * 360 - 90) * (Math.PI / 180);
        const rIn = h % 6 === 0 ? 40 : 44;
        const rOut = 48;
        return (
          <line
            key={h}
            x1={cx + rIn * Math.cos(a)}
            y1={cy + rIn * Math.sin(a)}
            x2={cx + rOut * Math.cos(a)}
            y2={cy + rOut * Math.sin(a)}
            stroke={ink}
            strokeOpacity={h % 6 === 0 ? 0.55 : 0.22}
            strokeWidth={h % 6 === 0 ? 1.8 : 1}
          />
        );
      })}
      <path
        d={`M ${p1.x} ${p1.y} A ${r} ${r} 0 0 1 ${p2.x} ${p2.y}`}
        fill="none"
        stroke={accent}
        strokeWidth="8"
        strokeLinecap="round"
      />
      <text x={cx} y={cy + 5} textAnchor="middle" fill={ink} fontSize="22" fontWeight="800" fontFamily="var(--font-mono)">
        {String(peakHour).padStart(2, '0')}:00
      </text>
      <text x={cx} y={14} textAnchor="middle" fill={ink} opacity="0.5" fontSize="8.5" fontFamily="var(--font-mono)">00</text>
      <text x={129} y={cy + 3} textAnchor="middle" fill={ink} opacity="0.5" fontSize="8.5" fontFamily="var(--font-mono)">06</text>
      <text x={cx} y={134} textAnchor="middle" fill={ink} opacity="0.5" fontSize="8.5" fontFamily="var(--font-mono)">12</text>
      <text x={11} y={cy + 3} textAnchor="middle" fill={ink} opacity="0.5" fontSize="8.5" fontFamily="var(--font-mono)">18</text>
    </svg>
  );
}

export default function Wrapped2026Modal({ isOpen, onClose, recipes = [], batches = [] }) {
  const [slide, setSlide] = useState(0);
  const [periodMode, setPeriodMode] = useState('auto'); // 'auto' | 'year' | 'all'
  const [storyTheme, setStoryTheme] = useState('aqua27');
  const [storyPng, setStoryPng] = useState(null);
  const [generating, setGenerating] = useState(false);
  const [status, setStatus] = useState('');

  const [paused, setPaused] = useState(false);
  const [holding, setHolding] = useState(false);
  const [progress, setProgress] = useState(0);

  const [audioReady, setAudioReady] = useState(false);
  const [muted, setMuted] = useState(false);
  const audioRef = useRef(null);
  const tiltRef = useRef({ x: 0, y: 0 });
  const pointerStateRef = useRef({ startX: 0, startY: 0, holdTimer: null, wasHold: false });

  const [cardTilt, setCardTilt] = useState({ rx: 0, ry: 0, gx: 50, gy: 35 });

  const stats = useMemo(
    () => computeWrappedStats(recipes, batches, { targetYear: 2026, mode: periodMode }),
    [recipes, batches, periodMode]
  );

  const getAudio = useCallback(() => {
    if (!audioRef.current) {
      audioRef.current = createWrappedAudioEngine();
    }
    return audioRef.current;
  }, []);

  const getEnergy = useCallback(() => {
    return audioRef.current ? audioRef.current.getEnergy() : 0.14;
  }, []);

  useEffect(() => {
    if (!isOpen) return undefined;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    setSlide(0);
    setPeriodMode('auto');
    setPaused(false);
    setHolding(false);
    setProgress(0);
    setStatus('');
    return () => {
      document.body.style.overflow = prevOverflow;
      if (audioRef.current) {
        audioRef.current.stop();
        audioRef.current = null;
      }
      setAudioReady(false);
    };
  }, [isOpen]);

  useEffect(() => {
    setStoryPng(null);
  }, [stats, storyTheme]);

  useEffect(() => {
    if (!isOpen || slide !== 7 || storyPng || stats.isEmpty) return undefined;
    let alive = true;
    setGenerating(true);
    generateWrappedStoryImage(stats, storyTheme)
      .then((url) => { if (alive) setStoryPng(url); })
      .catch(() => {})
      .finally(() => { if (alive) setGenerating(false); });
    return () => { alive = false; };
  }, [isOpen, slide, storyPng, stats, storyTheme]);

  useEffect(() => {
    if (!isOpen || !audioRef.current) return;
    audioRef.current.setSlide(slide);
    if (audioReady) {
      if (slide === TOTAL_SLIDES - 1) audioRef.current.playRevealSparkle();
      else if (slide > 0) audioRef.current.playSlideChime(slide);
    }
  }, [isOpen, slide, audioReady]);

  useEffect(() => {
    if (!isOpen || typeof window === 'undefined') return undefined;
    const onOrient = (e) => {
      if (typeof e.gamma !== 'number' || typeof e.beta !== 'number') return;
      tiltRef.current = {
        x: Math.max(-1, Math.min(1, e.gamma / 32)),
        y: Math.max(-1, Math.min(1, (e.beta - 35) / 32))
      };
    };
    window.addEventListener('deviceorientation', onOrient, true);
    return () => window.removeEventListener('deviceorientation', onOrient, true);
  }, [isOpen]);

  const goToSlide = useCallback((nextIdx) => {
    const clamped = Math.max(0, Math.min(TOTAL_SLIDES - 1, nextIdx));
    setProgress(0);
    setSlide(clamped);
  }, []);

  const handleNext = useCallback(() => {
    if (slide < TOTAL_SLIDES - 1) goToSlide(slide + 1);
  }, [slide, goToSlide]);

  const handlePrev = useCallback(() => {
    if (slide > 0) goToSlide(slide - 1);
  }, [slide, goToSlide]);

  useEffect(() => {
    if (!isOpen || stats.isEmpty || slide === 0 || slide >= TOTAL_SLIDES - 1 || paused || holding) {
      return undefined;
    }
    let raf = 0;
    let last = performance.now();
    let accum = progress * AUTO_ADVANCE_MS;

    const tick = (now) => {
      const dt = Math.min(80, now - last);
      last = now;
      accum += dt;
      const pct = Math.min(1, accum / AUTO_ADVANCE_MS);
      setProgress(pct);
      if (pct >= 1) {
        setProgress(0);
        setSlide((s) => Math.min(TOTAL_SLIDES - 1, s + 1));
        return;
      }
      raf = window.requestAnimationFrame(tick);
    };
    raf = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(raf);
  }, [isOpen, stats.isEmpty, slide, paused, holding]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
      else if (e.key === 'ArrowRight') handleNext();
      else if (e.key === 'ArrowLeft') handlePrev();
      else if (e.key === ' ' && slide > 0 && slide < TOTAL_SLIDES - 1) {
        e.preventDefault();
        setPaused((p) => !p);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, slide, onClose, handleNext, handlePrev]);

  const handleStartStory = async (withSound = true) => {
    if (withSound) {
      const engine = getAudio();
      engine.setMuted(false);
      setMuted(false);
      const ok = await engine.start();
      setAudioReady(ok);
      if (ok) engine.playSlideChime(1);
    } else {
      setMuted(true);
      if (audioRef.current) audioRef.current.setMuted(true);
    }
    goToSlide(1);
  };

  const handleToggleMute = async () => {
    const engine = getAudio();
    if (!audioReady) {
      const ok = await engine.start();
      engine.setSlide(slide);
      engine.setMuted(false);
      setAudioReady(ok);
      setMuted(!ok);
      return;
    }
    const nextMuted = !muted;
    engine.setMuted(nextMuted);
    setMuted(nextMuted);
  };

  const handleShare = async () => {
    setStatus('');
    try {
      const url = storyPng || await generateWrappedStoryImage(stats, storyTheme);
      setStoryPng(url);
      const how = await shareImageNative(url, {
        filename: `BeanTag_${stats.periodLabel.replace(/\s+/g, '_')}_${storyTheme}.png`,
        title: `Mi ${stats.periodLabel} en BeanTag`
      });
      if (how === 'shared') setStatus(STICKER_HINTS.shared);
      else if (how === 'downloaded') setStatus(STICKER_HINTS.downloaded);
    } catch (_) {
      setStatus('No se pudo compartir la story.');
    }
  };

  const handleDownload = async () => {
    setStatus('');
    try {
      const url = storyPng || await generateWrappedStoryImage(stats, storyTheme);
      setStoryPng(url);
      const a = document.createElement('a');
      a.href = url;
      a.download = `BeanTag_${stats.periodLabel.replace(/\s+/g, '_')}_${storyTheme}.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setStatus('Imagen descargada.');
    } catch (_) {
      setStatus('No se pudo descargar la imagen.');
    }
  };

  const onStagePointerDown = (e) => {
    if (e.target.closest('[data-wrapped-interactive]')) return;
    const p = pointerStateRef.current;
    p.startX = e.clientX;
    p.startY = e.clientY;
    p.wasHold = false;
    if (p.holdTimer) clearTimeout(p.holdTimer);
    p.holdTimer = window.setTimeout(() => {
      p.wasHold = true;
      setHolding(true);
    }, 180);
  };

  const onStagePointerMove = (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      tiltRef.current = {
        x: ((e.clientX - rect.left) / rect.width - 0.5) * 2,
        y: ((e.clientY - rect.top) / rect.height - 0.5) * 2
      };
    }
  };

  const onStagePointerUp = (e) => {
    const p = pointerStateRef.current;
    if (p.holdTimer) {
      clearTimeout(p.holdTimer);
      p.holdTimer = null;
    }
    setHolding(false);
    if (e.target.closest('[data-wrapped-interactive]')) return;
    if (p.wasHold) return;

    const dx = e.clientX - p.startX;
    const dy = e.clientY - p.startY;
    if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.2) {
      if (dx < 0) handleNext();
      else handlePrev();
      return;
    }
    if (slide === 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = (e.clientX - rect.left) / Math.max(1, rect.width);
    if (relX < 0.3) handlePrev();
    else handleNext();
  };

  const onCardPointerMove = (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
    const py = Math.max(0, Math.min(1, (e.clientY - rect.top) / Math.max(1, rect.height)));
    setCardTilt({
      rx: (0.5 - py) * 15,
      ry: (px - 0.5) * 18,
      gx: Math.round(px * 100),
      gy: Math.round(py * 100)
    });
  };

  const animKey = `${slide}-${periodMode}-${stats.totalBrews}`;
  const brewsCount = useCountUp(stats.totalBrews, animKey);
  const gramsCount = useCountUp(stats.totalCoffeeGrams, animKey);
  const litersCount = useCountUp(stats.totalWaterLiters, animKey);
  const streakCount = useCountUp(stats.longestStreakDays, animKey);
  const minutesCount = useCountUp(stats.totalBrewMinutes, animKey);
  const methodPctCount = useCountUp(stats.topMethodPct, animKey);

  if (!isOpen || typeof document === 'undefined') return null;

  const theme = SLIDE_THEMES[slide] || SLIDE_THEMES[0];
  const activeCardTheme = WRAPPED_STORY_THEMES[storyTheme] || WRAPPED_STORY_THEMES.aqua27;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="wrapped-stage-title"
      onPointerDown={onStagePointerDown}
      onPointerMove={onStagePointerMove}
      onPointerUp={onStagePointerUp}
      onPointerCancel={() => {
        if (pointerStateRef.current.holdTimer) clearTimeout(pointerStateRef.current.holdTimer);
        setHolding(false);
      }}
      style={{
        position: 'fixed',
        inset: 0,
        width: '100vw',
        height: '100dvh',
        zIndex: 'calc(var(--z-modal) + 20)',
        overflow: 'hidden',
        display: 'flex',
        flexDirection: 'column',
        background: theme.bg,
        color: theme.ink,
        transition: 'background 500ms ease, color 300ms ease',
        touchAction: 'pan-y',
        userSelect: 'none',
        boxSizing: 'border-box',
        paddingTop: 'calc(12px + env(safe-area-inset-top, 0px))',
        paddingBottom: 'calc(16px + env(safe-area-inset-bottom, 0px))'
      }}
    >
      {/* Custom GLSL Liquid Silk WebGL Stage */}
      <WrappedStage3D slide={slide} getEnergy={getEnergy} tiltRef={tiltRef} />

      {/* Adaptive Editorial HUD */}
      <header
        style={{
          position: 'relative',
          zIndex: 3,
          width: '100%',
          maxWidth: '500px',
          margin: '0 auto',
          padding: '0 20px',
          boxSizing: 'border-box'
        }}
      >
        <div style={{ display: 'flex', gap: '5px', marginBottom: '10px' }} data-wrapped-interactive="true">
          {Array.from({ length: TOTAL_SLIDES }).map((_, idx) => {
            const fillPct = idx < slide ? 100 : (idx === slide ? (slide === TOTAL_SLIDES - 1 ? 100 : Math.round(progress * 100)) : 0);
            return (
              <button
                key={idx}
                type="button"
                aria-label={`Ir a lámina ${idx + 1} de ${TOTAL_SLIDES}`}
                onClick={() => goToSlide(idx)}
                style={{
                  flex: 1,
                  minHeight: '30px',
                  background: 'transparent',
                  border: 'none',
                  padding: '12px 0',
                  cursor: 'pointer'
                }}
              >
                <span style={{
                  display: 'block',
                  width: '100%',
                  height: '3px',
                  borderRadius: '999px',
                  background: theme.trackBg,
                  overflow: 'hidden'
                }}>
                  <span style={{
                    display: 'block',
                    height: '100%',
                    width: `${fillPct}%`,
                    background: theme.ink,
                    borderRadius: '999px',
                    transition: idx === slide ? 'none' : 'width 200ms ease'
                  }} />
                </span>
              </button>
            );
          })}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }} data-wrapped-interactive="true">
          <span style={{
            fontSize: '11px',
            fontFamily: 'var(--font-mono)',
            fontWeight: 700,
            letterSpacing: '0.08em',
            textTransform: 'uppercase',
            color: theme.ink,
            opacity: 0.85
          }}>
            BEANTAG · {stats.periodLabel.toUpperCase()}
          </span>

          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <button
              type="button"
              aria-label={muted || !audioReady ? 'Activar música' : 'Silenciar música'}
              onClick={handleToggleMute}
              style={{
                minWidth: '44px',
                minHeight: '44px',
                padding: '0 12px',
                borderRadius: '999px',
                border: `1px solid ${theme.hairline}`,
                background: theme.chromeBg,
                backdropFilter: 'blur(10px)',
                color: theme.ink,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '6px',
                cursor: 'pointer'
              }}
            >
              {audioReady && !muted ? (
                <>
                  <Volume2 size={16} aria-hidden="true" />
                  <span style={{ display: 'inline-flex', alignItems: 'flex-end', gap: '2px', height: '12px' }} aria-hidden="true">
                    <span className="bt-wrapped-eq-bar" style={{ animationDelay: '0s' }} />
                    <span className="bt-wrapped-eq-bar" style={{ animationDelay: '0.2s' }} />
                    <span className="bt-wrapped-eq-bar" style={{ animationDelay: '0.38s' }} />
                  </span>
                </>
              ) : (
                <VolumeX size={16} aria-hidden="true" />
              )}
            </button>

            {slide > 0 && slide < TOTAL_SLIDES - 1 && !stats.isEmpty && (
              <button
                type="button"
                aria-label={paused ? 'Reanudar historia' : 'Pausar historia'}
                onClick={() => setPaused((p) => !p)}
                style={{
                  minWidth: '44px',
                  minHeight: '44px',
                  borderRadius: '999px',
                  border: `1px solid ${theme.hairline}`,
                  background: theme.chromeBg,
                  backdropFilter: 'blur(10px)',
                  color: theme.ink,
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer'
                }}
              >
                {paused ? <Play size={16} fill="currentColor" aria-hidden="true" /> : <Pause size={16} aria-hidden="true" />}
              </button>
            )}

            <button
              type="button"
              aria-label="Cerrar BeanTag Wrapped"
              onClick={onClose}
              style={{
                minWidth: '44px',
                minHeight: '44px',
                borderRadius: '999px',
                border: `1px solid ${theme.hairline}`,
                background: theme.chromeBg,
                backdropFilter: 'blur(10px)',
                color: theme.ink,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer'
              }}
            >
              <X size={18} aria-hidden="true" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Editorial Poster Stage */}
      <main
        style={{
          position: 'relative',
          zIndex: 2,
          flex: 1,
          width: '100%',
          maxWidth: '500px',
          margin: '0 auto',
          padding: '12px 24px',
          boxSizing: 'border-box',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
          overflowY: 'auto'
        }}
      >
        {stats.isEmpty ? (
          <div className="bt-wrapped-enter" data-wrapped-interactive="true" style={{ textAlign: 'left', paddingTop: '20px', borderTop: `1px solid ${theme.hairline}` }}>
            <h2 id="wrapped-stage-title" style={{ margin: '0 0 10px 0', fontSize: '2rem', fontFamily: 'var(--font-heading)', lineHeight: 1.05 }}>
              Aún no hay tazas en {periodMode === 'year' ? '2026' : 'tu bitácora'}.
            </h2>
            <p style={{ margin: '0 0 22px 0', fontSize: '15px', color: theme.muted, lineHeight: 1.5 }}>
              Registra tus primeras extracciones para revelar tu mapa de orígenes, reloj barista y tarjeta compartible.
            </p>
            {stats.allCount > 0 && periodMode === 'year' && (
              <button
                type="button"
                onClick={() => setPeriodMode('all')}
                style={{
                  minHeight: '48px',
                  padding: '0 22px',
                  borderRadius: '999px',
                  border: 'none',
                  background: theme.accent,
                  color: theme.accentInk,
                  fontWeight: 800,
                  fontSize: '14px',
                  cursor: 'pointer'
                }}
              >
                Ver todo el histórico ({stats.allCount} tazas)
              </button>
            )}
          </div>
        ) : (
          <div key={slide} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            {/* SLIDE 0: PORTADA */}
            {slide === 0 && (
              <div className="bt-wrapped-enter" style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                <div style={{ fontSize: '11px', fontFamily: 'var(--font-mono)', fontWeight: 700, letterSpacing: '0.12em', color: theme.accent }}>
                  08 CAPÍTULOS · PANTONE 2027 EDITION
                </div>
                <div style={{
                  fontFamily: 'var(--font-heading)',
                  fontWeight: 800,
                  fontSize: 'clamp(4.4rem, 19vw, 6.4rem)',
                  lineHeight: 0.88,
                  letterSpacing: '-0.04em',
                  color: theme.accent
                }}>
                  {stats.activeMode === 'year' ? '2026' : 'HIST'}
                </div>
                <h2 id="wrapped-stage-title" style={{
                  margin: 0,
                  fontFamily: 'var(--font-heading)',
                  fontSize: 'clamp(1.75rem, 6.5vw, 2.35rem)',
                  lineHeight: 1.08,
                  fontWeight: 700
                }}>
                  Tu año servido gota a gota.
                </h2>
                <p style={{ margin: 0, fontSize: '14.5px', lineHeight: 1.5, color: theme.muted, maxWidth: '34ch' }}>
                  Orígenes reales en mapa, ritual horario y tu arquetipo barista con música lo-fi original.
                </p>

                {/* Period selector */}
                <div data-wrapped-interactive="true" style={{ display: 'inline-flex', gap: '6px', paddingTop: '6px' }}>
                  {[
                    { id: 'year', label: `2026 · ${stats.yearCount}`, disabled: !stats.hasYearData },
                    { id: 'all', label: `Histórico · ${stats.allCount}`, disabled: false }
                  ].map((opt) => {
                    const active = stats.activeMode === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        disabled={opt.disabled}
                        onClick={() => setPeriodMode(opt.id)}
                        style={{
                          minHeight: '44px',
                          padding: '0 14px',
                          borderRadius: '999px',
                          border: active ? `1.5px solid ${theme.accent}` : `1px solid ${theme.hairline}`,
                          background: active ? theme.accent : 'transparent',
                          color: active ? theme.accentInk : (opt.disabled ? 'rgba(255,255,255,0.28)' : theme.ink),
                          fontSize: '12px',
                          fontFamily: 'var(--font-mono)',
                          fontWeight: 700,
                          cursor: opt.disabled ? 'not-allowed' : 'pointer'
                        }}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>

                <div data-wrapped-interactive="true" style={{ display: 'flex', flexDirection: 'column', gap: '8px', paddingTop: '10px', borderTop: `1px solid ${theme.hairline}` }}>
                  <button
                    type="button"
                    onClick={() => handleStartStory(true)}
                    style={{
                      minHeight: '52px',
                      padding: '0 22px',
                      borderRadius: '999px',
                      border: 'none',
                      background: theme.accent,
                      color: theme.accentInk,
                      fontSize: '15px',
                      fontWeight: 800,
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '10px',
                      cursor: 'pointer'
                    }}
                  >
                    <Play size={17} fill="currentColor" aria-hidden="true" />
                    <span>Comenzar con música</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleStartStory(false)}
                    style={{
                      minHeight: '44px',
                      background: 'transparent',
                      border: 'none',
                      color: theme.muted,
                      fontSize: '13px',
                      fontWeight: 600,
                      cursor: 'pointer'
                    }}
                  >
                    Explorar sin audio
                  </button>
                </div>
              </div>
            )}

            {/* SLIDE 1: RITUAL & VOLUMEN — AQUA SPLASH POSTER */}
            {slide === 1 && (
              <div className="bt-wrapped-enter" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                <div style={{ fontSize: '11px', fontFamily: 'var(--font-mono)', fontWeight: 700, letterSpacing: '0.1em' }}>
                  01 · VOLUMEN ANUAL
                </div>
                <div style={{
                  fontFamily: 'var(--font-heading)',
                  fontVariantNumeric: 'tabular-nums',
                  fontSize: 'clamp(4.8rem, 22vw, 7.2rem)',
                  fontWeight: 800,
                  lineHeight: 0.88,
                  letterSpacing: '-0.04em'
                }}>
                  {brewsCount}
                </div>
                <h2 id="wrapped-stage-title" style={{ margin: 0, fontSize: 'clamp(1.6rem, 6vw, 2.2rem)', fontFamily: 'var(--font-heading)', lineHeight: 1.08 }}>
                  tazas servidas con precisión.
                </h2>
                <div className="bt-wrapped-enter-delay" style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
                  gap: '12px',
                  paddingTop: '16px',
                  borderTop: `1px solid ${theme.hairline}`
                }}>
                  {[
                    { val: `${gramsCount}g`, label: 'Café molido' },
                    { val: `${litersCount}L`, label: 'Extracción' },
                    { val: `${stats.uniqueBatches}`, label: 'Lotes en cava' }
                  ].map((item) => (
                    <div key={item.label}>
                      <div style={{ fontFamily: 'var(--font-mono)', fontWeight: 800, fontSize: '22px', lineHeight: 1.1 }}>{item.val}</div>
                      <div style={{ fontSize: '12px', color: theme.muted, marginTop: '4px' }}>{item.label}</div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* SLIDE 2: RELOJ BARISTA — ALABASTER CREAM POSTER */}
            {slide === 2 && (
              <div className="bt-wrapped-enter" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                <div style={{ fontSize: '11px', fontFamily: 'var(--font-mono)', fontWeight: 700, letterSpacing: '0.1em' }}>
                  02 · TU RELOJ BARISTA
                </div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '4px 0' }}>
                  <RadialClockDial peakHour={stats.peakHour} ink={theme.ink} accent={theme.accent} hairline={theme.hairline} />
                </div>
                <h2 id="wrapped-stage-title" style={{ margin: 0, fontSize: 'clamp(2rem, 8vw, 2.8rem)', fontFamily: 'var(--font-heading)', lineHeight: 1.02 }}>
                  {stats.peakWindowLabel}
                </h2>
                <p style={{ margin: 0, fontSize: '15px', lineHeight: 1.48, color: theme.muted }}>
                  Tu hora favorita frente a la báscula son las <strong style={{ color: theme.ink }}>{String(stats.peakHour).padStart(2, '0')}:00</strong>, con predilección por los <strong style={{ color: theme.accent }}>{stats.favoriteWeekday}</strong>.
                </p>
                <div className="bt-wrapped-enter-delay" style={{
                  display: 'grid',
                  gridTemplateColumns: '1fr 1fr',
                  gap: '14px',
                  paddingTop: '14px',
                  borderTop: `1px solid ${theme.hairline}`
                }}>
                  <div>
                    <div style={{ fontFamily: 'var(--font-mono)', fontSize: '26px', fontWeight: 800, color: theme.accent }}>{streakCount} días</div>
                    <div style={{ fontSize: '12px', color: theme.muted }}>Racha máxima</div>
                  </div>
                  <div>
                    <div style={{ fontFamily: 'var(--font-mono)', fontSize: '26px', fontWeight: 800 }}>{minutesCount} min</div>
                    <div style={{ fontSize: '12px', color: theme.muted }}>Dedicados · {stats.busiestMonth}</div>
                  </div>
                </div>
              </div>
            )}

            {/* SLIDE 3: MÉTODO REY — CEREZA ROAST POSTER */}
            {slide === 3 && (
              <div className="bt-wrapped-enter" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                <div style={{ fontSize: '11px', fontFamily: 'var(--font-mono)', fontWeight: 700, letterSpacing: '0.1em' }}>
                  03 · FIRMA EN BARRA
                </div>
                <h2 id="wrapped-stage-title" style={{
                  margin: 0,
                  fontSize: 'clamp(2.4rem, 9vw, 3.4rem)',
                  fontFamily: 'var(--font-heading)',
                  lineHeight: 0.98,
                  letterSpacing: '-0.02em'
                }}>
                  {stats.topMethod?.name || 'V60'}
                </h2>
                <p style={{ margin: 0, fontSize: '15.5px', color: theme.muted, lineHeight: 1.45 }}>
                  Dominó el <strong style={{ color: theme.ink, fontFamily: 'var(--font-mono)' }}>{methodPctCount}%</strong> de tus extracciones ({stats.topMethod?.count || 0} tazas).
                </p>

                <div className="bt-wrapped-enter-delay" style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '12px',
                  paddingTop: '16px',
                  borderTop: `1px solid ${theme.hairline}`
                }}>
                  {stats.methodsBreakdown.map((item, idx) => (
                    <div key={item.name} style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', fontSize: '13.5px', fontWeight: 700 }}>
                        <span>
                          <small style={{ fontFamily: 'var(--font-mono)', opacity: 0.65, marginRight: '8px' }}>0{idx + 1}</small>
                          {item.name}
                        </span>
                        <span style={{ fontFamily: 'var(--font-mono)' }}>{item.pct}%</span>
                      </div>
                      <div style={{ height: '3px', background: theme.hairline, borderRadius: '999px', overflow: 'hidden' }}>
                        <div style={{ width: `${Math.max(8, item.pct)}%`, height: '100%', background: theme.ink, borderRadius: '999px' }} />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* SLIDE 4: MAPA MUNDIAL DEL CINTURÓN CAFETERO */}
            {slide === 4 && (
              <div className="bt-wrapped-enter" style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                <div style={{ fontSize: '11px', fontFamily: 'var(--font-mono)', fontWeight: 700, letterSpacing: '0.1em', color: theme.accent }}>
                  04 · MAPA DE ORÍGENES
                </div>

                <WrappedCoffeeMap originsList={stats.originsList} accent={theme.accent} secondary="#F06449" />

                <h2 id="wrapped-stage-title" style={{ margin: '2px 0 0 0', fontSize: 'clamp(1.85rem, 7vw, 2.5rem)', fontFamily: 'var(--font-heading)', lineHeight: 1.04 }}>
                  {stats.topOrigin?.name || 'Especialidad'}
                </h2>
                <p style={{ margin: 0, fontSize: '14px', color: theme.muted, lineHeight: 1.45 }}>
                  {stats.topRoaster
                    ? <>Tostador protagonista: <strong style={{ color: theme.ink }}>{stats.topRoaster.name}</strong> ({stats.topRoaster.count} tazas).</>
                    : <>Tus granos viajaron desde {Math.max(1, stats.uniqueOrigins)} {stats.uniqueOrigins === 1 ? 'origen' : 'orígenes'} hasta tu molino.</>}
                </p>

                <div className="bt-wrapped-enter-delay" style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  gap: '8px 16px',
                  paddingTop: '12px',
                  borderTop: `1px solid ${theme.hairline}`,
                  fontSize: '12.5px',
                  fontFamily: 'var(--font-mono)'
                }}>
                  {(stats.originsList.length > 0 ? stats.originsList : [{ name: 'Especialidad', count: stats.totalBrews }]).map((orig, idx) => (
                    <span key={orig.name} style={{ color: idx === 0 ? theme.accent : theme.ink, fontWeight: idx === 0 ? 700 : 500 }}>
                      {orig.name} <span style={{ opacity: 0.6 }}>×{orig.count}</span>
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* SLIDE 5: ADN SENSORIAL — ALABASTER CREAM POSTER */}
            {slide === 5 && (
              <div className="bt-wrapped-enter" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                <div style={{ fontSize: '11px', fontFamily: 'var(--font-mono)', fontWeight: 700, letterSpacing: '0.1em' }}>
                  05 · ADN SENSORIAL
                </div>
                <h2 id="wrapped-stage-title" style={{ margin: 0, fontSize: 'clamp(2rem, 7.5vw, 2.75rem)', fontFamily: 'var(--font-heading)', lineHeight: 1.04 }}>
                  {stats.dominantProfile}
                </h2>
                <div className="bt-wrapped-enter-delay" style={{ display: 'flex', flexWrap: 'wrap', gap: '9px' }}>
                  {(stats.topFlavorNotes.length > 0 ? stats.topFlavorNotes : ['Dulzor limpio', 'Caramelo', 'Cítricos', 'Cacao']).map((note, idx) => {
                    const styles = [
                      { bg: '#0B0F10', fg: '#F4EFE6', border: 'none' },
                      { bg: '#85CED1', fg: '#091315', border: 'none' },
                      { bg: '#B93524', fg: '#F4EFE6', border: 'none' },
                      { bg: 'transparent', fg: '#0B0F10', border: `1.5px solid ${theme.ink}` }
                    ];
                    const st = styles[idx % styles.length];
                    return (
                      <span
                        key={note}
                        style={{
                          padding: '10px 16px',
                          borderRadius: '999px',
                          background: st.bg,
                          color: st.fg,
                          border: st.border,
                          fontSize: '14px',
                          fontWeight: 800
                        }}
                      >
                        {note}
                      </span>
                    );
                  })}
                </div>
                <div style={{
                  display: 'grid',
                  gridTemplateColumns: '1fr 1fr',
                  gap: '14px',
                  paddingTop: '14px',
                  borderTop: `1px solid ${theme.hairline}`
                }}>
                  <div>
                    <div style={{ fontFamily: 'var(--font-mono)', fontSize: '24px', fontWeight: 800, color: theme.accent }}>{stats.avgRating || 5.0} / 5</div>
                    <div style={{ fontSize: '12px', color: theme.muted }}>Calificación promedio</div>
                  </div>
                  <div>
                    <div style={{ fontFamily: 'var(--font-mono)', fontSize: '24px', fontWeight: 800 }}>{stats.avgDoseG} g</div>
                    <div style={{ fontSize: '12px', color: theme.muted }}>Dosis media por taza</div>
                  </div>
                </div>
              </div>
            )}

            {/* SLIDE 6: TU MEJOR TAZA — GALLERY OBSIDIAN */}
            {slide === 6 && (
              <div className="bt-wrapped-enter" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                <div style={{ fontSize: '11px', fontFamily: 'var(--font-mono)', fontWeight: 700, letterSpacing: '0.1em', color: theme.accent }}>
                  06 · CUMBRE DEL AÑO
                </div>
                <div style={{
                  padding: '22px 18px',
                  borderRadius: '18px',
                  border: `1px solid ${theme.hairline}`,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '12px'
                }}>
                  {stats.bestCup?.isFavorite && (
                    <span style={{
                      alignSelf: 'flex-start',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '5px',
                      padding: '4px 10px',
                      borderRadius: '999px',
                      background: theme.accent,
                      color: theme.accentInk,
                      fontSize: '10.5px',
                      fontFamily: 'var(--font-mono)',
                      fontWeight: 800
                    }}>
                      <Star size={11} fill="currentColor" aria-hidden="true" />
                      <span>RECETA OFICIAL</span>
                    </span>
                  )}
                  <h2 id="wrapped-stage-title" style={{ margin: 0, fontSize: 'clamp(1.8rem, 7vw, 2.4rem)', fontFamily: 'var(--font-heading)', lineHeight: 1.06 }}>
                    {stats.bestCup?.name || 'Cosecha de Especialidad'}
                  </h2>
                  <p style={{ margin: 0, fontSize: '14px', color: theme.muted }}>
                    {[stats.bestCup?.origin, stats.bestCup?.method, stats.bestCup?.grind].filter(Boolean).join(' · ')}
                  </p>
                  <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', paddingTop: '12px', borderTop: `1px solid ${theme.hairline}` }}>
                    <span style={{ fontFamily: 'var(--font-mono)', fontSize: '28px', fontWeight: 800, color: theme.accent }}>
                      {stats.bestCup?.sca ? `SCA ${stats.bestCup.sca}` : `${stats.bestCup?.rating || 5}/5`}
                    </span>
                    <span style={{ fontFamily: 'var(--font-mono)', fontSize: '12px', color: theme.muted }}>
                      {stats.bestCup?.brew_time || 'Calibración estrella'}
                    </span>
                  </div>
                </div>
              </div>
            )}

            {/* SLIDE 7: ARQUETIPO + TARJETA 3D COMPARTIBLE */}
            {slide === 7 && (
              <div className="bt-wrapped-enter" style={{ display: 'flex', flexDirection: 'column', gap: '12px' }} data-wrapped-interactive="true">
                <div style={{ fontSize: '11px', fontFamily: 'var(--font-mono)', fontWeight: 700, letterSpacing: '0.1em', color: theme.accent }}>
                  07 · TU ARQUETIPO {stats.activeMode === 'year' ? '2026' : ''}
                </div>

                {/* Tiltable Holographic 3D Card */}
                <div
                  onPointerMove={onCardPointerMove}
                  onPointerLeave={() => setCardTilt({ rx: 0, ry: 0, gx: 50, gy: 35 })}
                  style={{ perspective: '900px' }}
                >
                  <div
                    style={{
                      position: 'relative',
                      overflow: 'hidden',
                      padding: '20px',
                      borderRadius: '20px',
                      background: `linear-gradient(155deg, ${activeCardTheme.surface} 0%, ${activeCardTheme.bg} 100%)`,
                      border: `1.5px solid ${activeCardTheme.highlightBorder}`,
                      color: activeCardTheme.ink,
                      transform: `rotateX(${cardTilt.rx}deg) rotateY(${cardTilt.ry}deg)`,
                      transition: 'transform 140ms ease-out',
                      boxShadow: '0 24px 60px rgba(0,0,0,0.45)'
                    }}
                  >
                    <div
                      aria-hidden="true"
                      style={{
                        position: 'absolute',
                        inset: 0,
                        background: `radial-gradient(circle at ${cardTilt.gx}% ${cardTilt.gy}%, rgba(255,255,255,0.18), transparent 55%)`,
                        pointerEvents: 'none'
                      }}
                    />
                    <div style={{ position: 'relative', zIndex: 1, display: 'flex', flexDirection: 'column', gap: '10px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                        <span style={{
                          padding: '3px 9px',
                          borderRadius: '999px',
                          background: activeCardTheme.accent,
                          color: activeCardTheme.accentInk,
                          fontSize: '10px',
                          fontFamily: 'var(--font-mono)',
                          fontWeight: 800
                        }}>
                          {stats.periodLabel.toUpperCase()}
                        </span>
                        <Sparkles size={14} style={{ color: activeCardTheme.accent }} aria-hidden="true" />
                      </div>

                      <h2 id="wrapped-stage-title" style={{ margin: 0, fontSize: '1.65rem', fontFamily: 'var(--font-heading)', lineHeight: 1.06 }}>
                        {stats.archetype?.title || 'Barista de Autor'}
                      </h2>
                      <p style={{ margin: 0, fontSize: '13px', color: activeCardTheme.muted, lineHeight: 1.45 }}>
                        {stats.archetype?.subtitle}
                      </p>

                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '10px', paddingTop: '10px', borderTop: `1px solid ${activeCardTheme.border}` }}>
                        {[
                          { k: 'TAZAS', v: `${stats.totalBrews}` },
                          { k: 'MÉTODO', v: stats.topMethod?.name || 'V60' },
                          { k: 'ORIGEN', v: stats.topOrigin?.name || 'Especial' }
                        ].map((m) => (
                          <div key={m.k}>
                            <div style={{ fontSize: '9.5px', fontFamily: 'var(--font-mono)', color: activeCardTheme.accent, fontWeight: 700 }}>{m.k}</div>
                            <div style={{ fontSize: '13.5px', fontWeight: 800, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', marginTop: '2px' }}>{m.v}</div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Story PNG Theme Selector */}
                <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                  {Object.values(WRAPPED_STORY_THEMES).map((th) => {
                    const active = storyTheme === th.id;
                    return (
                      <button
                        key={th.id}
                        type="button"
                        onClick={() => setStoryTheme(th.id)}
                        style={{
                          flex: '1 1 0',
                          minHeight: '44px',
                          padding: '0 10px',
                          borderRadius: '999px',
                          border: active ? `1.5px solid ${th.accent}` : `1px solid ${theme.hairline}`,
                          background: active ? th.surface : 'transparent',
                          color: active ? th.accent : theme.muted,
                          fontSize: '12px',
                          fontWeight: 700,
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: '6px',
                          cursor: 'pointer'
                        }}
                      >
                        <span style={{ width: '9px', height: '9px', borderRadius: '50%', background: th.accent }} />
                        <span>{th.label}</span>
                      </button>
                    );
                  })}
                </div>

                {/* Share & Download Actions */}
                <div style={{ display: 'flex', gap: '8px' }}>
                  <button
                    type="button"
                    disabled={generating}
                    onClick={handleShare}
                    style={{
                      flex: 1,
                      minHeight: '48px',
                      borderRadius: '999px',
                      border: 'none',
                      background: activeCardTheme.accent,
                      color: activeCardTheme.accentInk,
                      fontWeight: 800,
                      fontSize: '14px',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '8px',
                      cursor: 'pointer'
                    }}
                  >
                    <Share2 size={17} aria-hidden="true" />
                    <span>{generating ? 'Renderizando 9:16…' : 'Compartir Story'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={generating}
                    aria-label="Descargar PNG 9:16"
                    onClick={handleDownload}
                    style={{
                      minWidth: '48px',
                      minHeight: '48px',
                      padding: '0 14px',
                      borderRadius: '999px',
                      border: `1px solid ${theme.hairline}`,
                      background: theme.chromeBg,
                      color: theme.ink,
                      fontWeight: 700,
                      fontSize: '13px',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '6px',
                      cursor: 'pointer'
                    }}
                  >
                    <Download size={17} aria-hidden="true" />
                    <span>PNG</span>
                  </button>
                  <button
                    type="button"
                    aria-label="Repetir historia"
                    onClick={() => goToSlide(0)}
                    style={{
                      minWidth: '48px',
                      minHeight: '48px',
                      borderRadius: '999px',
                      border: `1px solid ${theme.hairline}`,
                      background: theme.chromeBg,
                      color: theme.ink,
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      cursor: 'pointer'
                    }}
                  >
                    <RotateCcw size={17} aria-hidden="true" />
                  </button>
                </div>

                {status && (
                  <p role="status" style={{ margin: 0, fontSize: '12px', color: activeCardTheme.accent, textAlign: 'center', fontWeight: 600 }}>
                    {status}
                  </p>
                )}
              </div>
            )}
          </div>
        )}
      </main>

      {/* Bottom Adaptive Navigation (slides 1..6) */}
      {!stats.isEmpty && slide > 0 && slide < TOTAL_SLIDES - 1 && (
        <footer
          data-wrapped-interactive="true"
          style={{
            position: 'relative',
            zIndex: 3,
            width: '100%',
            maxWidth: '500px',
            margin: '0 auto',
            padding: '0 20px',
            boxSizing: 'border-box',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '8px'
          }}
        >
          <button
            type="button"
            aria-label="Lámina anterior"
            onClick={handlePrev}
            style={{
              minWidth: '44px',
              minHeight: '44px',
              padding: '0 12px',
              borderRadius: '999px',
              border: `1px solid ${theme.hairline}`,
              background: theme.chromeBg,
              color: theme.ink,
              fontSize: '12.5px',
              fontWeight: 600,
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px',
              cursor: 'pointer'
            }}
          >
            <ChevronLeft size={16} aria-hidden="true" />
            <span>Atrás</span>
          </button>

          <span style={{ fontSize: '11.5px', color: theme.muted, fontFamily: 'var(--font-mono)' }}>
            {holding ? 'Pausado' : `${slide + 1} / ${TOTAL_SLIDES}`}
          </span>

          <button
            type="button"
            aria-label="Siguiente lámina"
            onClick={handleNext}
            style={{
              minWidth: '44px',
              minHeight: '44px',
              padding: '0 12px',
              borderRadius: '999px',
              border: `1px solid ${theme.hairline}`,
              background: theme.chromeBg,
              color: theme.ink,
              fontSize: '12.5px',
              fontWeight: 700,
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px',
              cursor: 'pointer'
            }}
          >
            <span>Siguiente</span>
            <ChevronRight size={16} aria-hidden="true" />
          </button>
        </footer>
      )}
    </div>,
    document.body
  );
}
