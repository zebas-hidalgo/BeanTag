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
import WrappedCoffeeMap, { formatCoordLabel } from './wrapped/WrappedCoffeeMap';

const TOTAL_SLIDES = 8;
const AUTO_ADVANCE_MS = 6500;

const SLIDE_THEMES = [
  // 0: Portada Obsidian Velvet + Aqua
  { isLight: false, bg: '#090D0E', ink: '#F4EFE6', muted: 'rgba(244, 239, 230, 0.72)', accent: '#85CED1', accentInk: '#091315', hairline: 'rgba(244, 239, 230, 0.2)', trackBg: 'rgba(244, 239, 230, 0.22)', chromeBg: 'rgba(9, 13, 14, 0.48)' },
  // 1: Ritual & Volumen — Aqua Splash Pantone 2027 Full-Bleed
  { isLight: true, bg: '#85CED1', ink: '#091315', muted: 'rgba(9, 19, 21, 0.76)', accent: '#091315', accentInk: '#85CED1', hairline: 'rgba(9, 19, 21, 0.22)', trackBg: 'rgba(9, 19, 21, 0.18)', chromeBg: 'rgba(255, 255, 255, 0.28)' },
  // 2: Reloj Barista — Alabaster Cream Full-Bleed
  { isLight: true, bg: '#F4EFE6', ink: '#0B0F10', muted: 'rgba(11, 15, 16, 0.68)', accent: '#B93524', accentInk: '#F4EFE6', hairline: 'rgba(11, 15, 16, 0.18)', trackBg: 'rgba(11, 15, 16, 0.16)', chromeBg: 'rgba(11, 15, 16, 0.06)' },
  // 3: Método Rey — Cereza Roast Full-Bleed
  { isLight: false, bg: '#B33020', ink: '#F4EFE6', muted: 'rgba(244, 239, 230, 0.84)', accent: '#F4EFE6', accentInk: '#B33020', hairline: 'rgba(244, 239, 230, 0.28)', trackBg: 'rgba(244, 239, 230, 0.25)', chromeBg: 'rgba(60, 12, 7, 0.35)' },
  // 4: Mapa Mundial — Deep Ocean Obsidian
  { isLight: false, bg: '#071215', ink: '#ECF6F6', muted: 'rgba(236, 246, 246, 0.72)', accent: '#85CED1', accentInk: '#091315', hairline: 'rgba(133, 206, 209, 0.24)', trackBg: 'rgba(133, 206, 209, 0.22)', chromeBg: 'rgba(7, 18, 21, 0.58)' },
  // 5: ADN Sensorial — Alabaster Cream Full-Bleed
  { isLight: true, bg: '#F4EFE6', ink: '#0B0F10', muted: 'rgba(11, 15, 16, 0.68)', accent: '#B93524', accentInk: '#F4EFE6', hairline: 'rgba(11, 15, 16, 0.18)', trackBg: 'rgba(11, 15, 16, 0.16)', chromeBg: 'rgba(11, 15, 16, 0.06)' },
  // 6: Tu Mejor Taza — Gallery Obsidian
  { isLight: false, bg: '#090D0E', ink: '#F4EFE6', muted: 'rgba(244, 239, 230, 0.74)', accent: '#E8B86D', accentInk: '#1A1106', hairline: 'rgba(232, 184, 109, 0.32)', trackBg: 'rgba(244, 239, 230, 0.22)', chromeBg: 'rgba(9, 13, 14, 0.58)' },
  // 7: Arquetipo & Share — Collector Obsidian
  { isLight: false, bg: '#090D0E', ink: '#F4EFE6', muted: 'rgba(244, 239, 230, 0.74)', accent: '#85CED1', accentInk: '#091315', hairline: 'rgba(244, 239, 230, 0.22)', trackBg: 'rgba(244, 239, 230, 0.22)', chromeBg: 'rgba(9, 13, 14, 0.58)' }
];

const SERIF_ITALIC = 'Georgia, "Times New Roman", serif';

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

function CoverOrbitalEmblem({ color = '#85CED1' }) {
  return (
    <svg width="86" height="86" viewBox="0 0 100 100" aria-hidden="true" className="bt-wrapped-slow-spin" style={{ opacity: 0.88 }}>
      <circle cx="50" cy="50" r="46" fill="none" stroke={color} strokeWidth="0.9" strokeDasharray="3 4" strokeOpacity="0.65" />
      <circle cx="50" cy="50" r="34" fill="none" stroke={color} strokeWidth="1" strokeOpacity="0.45" />
      <ellipse cx="50" cy="50" rx="18" ry="28" transform="rotate(-24 50 50)" fill="none" stroke={color} strokeWidth="1.2" />
      <path d="M 41 31 Q 53 49 59 69" fill="none" stroke={color} strokeWidth="1.2" strokeLinecap="round" />
      <circle cx="50" cy="4" r="2.8" fill={color} />
    </svg>
  );
}

function RadialClockDial({ peakHour = 9, ink = '#0B0F10', accent = '#B93524', hairline = 'rgba(11,15,16,0.18)' }) {
  const cx = 75;
  const cy = 75;
  const r = 52;
  const startH = peakHour - 1.5;
  const endH = peakHour + 1.5;
  const polar = (hr, radius = r) => {
    const rad = ((hr / 24) * 360 - 90) * (Math.PI / 180);
    return { x: cx + radius * Math.cos(rad), y: cy + radius * Math.sin(rad) };
  };
  const p1 = polar(startH);
  const p2 = polar(endH);
  const pMid = polar(peakHour);

  return (
    <svg width="146" height="146" viewBox="0 0 150 150" role="img" aria-label={`Reloj horológico 24 horas pico ${peakHour}:00`}>
      <circle cx={cx} cy={cy} r={62} fill="none" stroke={hairline} strokeWidth="0.8" />
      <circle cx={cx} cy={cy} r={r} fill="none" stroke={hairline} strokeWidth="5.5" />
      {Array.from({ length: 48 }).map((_, idx) => {
        const a = ((idx / 48) * 360 - 90) * (Math.PI / 180);
        const major = idx % 12 === 0;
        const mid = idx % 4 === 0;
        const rIn = major ? 40 : (mid ? 43 : 45.5);
        const rOut = 48.5;
        return (
          <line
            key={idx}
            x1={cx + rIn * Math.cos(a)}
            y1={cy + rIn * Math.sin(a)}
            x2={cx + rOut * Math.cos(a)}
            y2={cy + rOut * Math.sin(a)}
            stroke={ink}
            strokeOpacity={major ? 0.72 : (mid ? 0.35 : 0.16)}
            strokeWidth={major ? 1.6 : 0.85}
          />
        );
      })}
      <path
        d={`M ${p1.x} ${p1.y} A ${r} ${r} 0 0 1 ${p2.x} ${p2.y}`}
        fill="none"
        stroke={accent}
        strokeWidth="8"
        strokeLinecap="round"
        className="bt-wrapped-arc-draw"
      />
      <circle cx={pMid.x} cy={pMid.y} r="4" fill="#F4EFE6" stroke={accent} strokeWidth="2.5" />
      <text x={cx} y={cy + 6} textAnchor="middle" fill={ink} fontSize="22" fontWeight="800" fontFamily="var(--font-mono)">
        {String(peakHour).padStart(2, '0')}:00
      </text>
      <text x={cx} y={24} textAnchor="middle" fill={ink} opacity="0.55" fontSize="8" fontWeight="700" fontFamily="var(--font-mono)">00</text>
      <text x={127} y={cy + 3} textAnchor="middle" fill={ink} opacity="0.55" fontSize="8" fontWeight="700" fontFamily="var(--font-mono)">06</text>
      <text x={cx} y={132} textAnchor="middle" fill={ink} opacity="0.55" fontSize="8" fontWeight="700" fontFamily="var(--font-mono)">12</text>
      <text x={23} y={cy + 3} textAnchor="middle" fill={ink} opacity="0.55" fontSize="8" fontWeight="700" fontFamily="var(--font-mono)">18</text>
    </svg>
  );
}

function PourVesselSvg({ totalBrews = 1, ink = '#091315' }) {
  const fillRatio = Math.max(0.28, Math.min(0.92, (Number(totalBrews) || 1) / 30));
  const liquidTop = 74 - fillRatio * 44;
  return (
    <svg width="78" height="86" viewBox="0 0 80 88" aria-hidden="true" className="bt-wrapped-float" style={{ flexShrink: 0 }}>
      <path d="M 18 20 L 62 20 L 56 76 Q 55 82 40 82 Q 25 82 24 76 Z" fill="rgba(9, 19, 21, 0.08)" stroke={ink} strokeWidth="1.6" />
      <path d={`M 23 ${liquidTop} L 57 ${liquidTop} L 54 75 Q 53 79 40 79 Q 27 79 26 75 Z`} fill={ink} fillOpacity="0.82" />
      <path d="M 60 30 C 74 30 74 58 58 58" fill="none" stroke={ink} strokeWidth="1.6" strokeLinecap="round" />
      <path d="M 32 12 Q 28 7 33 2 M 46 12 Q 42 7 47 2" fill="none" stroke={ink} strokeWidth="1.3" strokeLinecap="round" strokeOpacity="0.65" />
    </svg>
  );
}

function BotanicalTastingWheel({ color = '#B93524', secondary = '#0B0F10' }) {
  return (
    <svg width="112" height="112" viewBox="0 0 120 120" aria-hidden="true" className="bt-wrapped-slow-spin" style={{ opacity: 0.24 }}>
      <circle cx="60" cy="60" r="54" fill="none" stroke={secondary} strokeWidth="0.9" strokeDasharray="2 4" />
      <circle cx="60" cy="60" r="32" fill="none" stroke={color} strokeWidth="0.9" />
      {Array.from({ length: 12 }).map((_, i) => (
        <ellipse
          key={i}
          cx="60"
          cy="28"
          rx="8"
          ry="24"
          transform={`rotate(${i * 30} 60 60)`}
          fill="none"
          stroke={i % 2 === 0 ? color : secondary}
          strokeWidth="0.9"
        />
      ))}
    </svg>
  );
}

export default function Wrapped2026Modal({ isOpen, onClose, recipes = [], batches = [] }) {
  const [slide, setSlide] = useState(0);
  const [periodMode, setPeriodMode] = useState('auto');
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
  const primaryOrigin = stats.originsList?.[0];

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
      {/* Custom GLSL Caustic Silk WebGL Stage */}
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
            fontSize: '10.5px',
            fontFamily: 'var(--font-mono)',
            fontWeight: 700,
            letterSpacing: '0.1em',
            textTransform: 'uppercase',
            color: theme.ink,
            opacity: 0.84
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

      {/* Main Luxury Editorial Poster Stage */}
      <main
        style={{
          position: 'relative',
          zIndex: 2,
          flex: 1,
          width: '100%',
          maxWidth: '500px',
          margin: '0 auto',
          padding: '10px 24px',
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
          <div key={slide} style={{ position: 'relative', display: 'flex', flexDirection: 'column', gap: '16px' }}>
            {/* SLIDE 0: PORTADA GALERÍA */}
            {slide === 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                <div className="bt-w-r1" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <span style={{ fontSize: '10.5px', fontFamily: 'var(--font-mono)', fontWeight: 700, letterSpacing: '0.12em', color: theme.accent }}>
                    EDITION 2027 · 08 CAPÍTULOS
                  </span>
                  <CoverOrbitalEmblem color={theme.accent} />
                </div>

                <div
                  className="bt-w-r2"
                  style={{
                    fontFamily: 'var(--font-heading)',
                    fontWeight: 800,
                    fontSize: 'clamp(4.8rem, 21vw, 7.2rem)',
                    lineHeight: 0.85,
                    letterSpacing: '-0.045em',
                    background: 'linear-gradient(170deg, #F4EFE6 18%, #85CED1 92%)',
                    WebkitBackgroundClip: 'text',
                    WebkitTextFillColor: 'transparent'
                  }}
                >
                  {stats.activeMode === 'year' ? '2026' : 'HIST'}
                </div>

                <h2 id="wrapped-stage-title" className="bt-w-r3" style={{
                  margin: 0,
                  fontFamily: 'var(--font-heading)',
                  fontSize: 'clamp(1.75rem, 6.6vw, 2.4rem)',
                  lineHeight: 1.06,
                  fontWeight: 700
                }}>
                  Tu año servido{' '}
                  <em style={{ fontFamily: SERIF_ITALIC, fontStyle: 'italic', fontWeight: 400, color: theme.accent }}>
                    gota a gota.
                  </em>
                </h2>

                <p className="bt-w-r3" style={{ margin: 0, fontSize: '14px', lineHeight: 1.5, color: theme.muted, maxWidth: '34ch' }}>
                  Un recorrido editorial por tus orígenes en el cinturón del café, tu hora dorada y tu firma en barra.
                </p>

                <div data-wrapped-interactive="true" className="bt-w-r4" style={{ display: 'inline-flex', gap: '6px', paddingTop: '4px' }}>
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

                <div data-wrapped-interactive="true" className="bt-w-r4" style={{ display: 'flex', flexDirection: 'column', gap: '6px', paddingTop: '10px', borderTop: `1px solid ${theme.hairline}` }}>
                  <button
                    type="button"
                    onClick={() => handleStartStory(true)}
                    className="bt-wrapped-shimmer"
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

            {/* SLIDE 1: RITUAL & VOLUMEN — AQUA SPLASH SWISS POSTER */}
            {slide === 1 && (
              <div style={{ position: 'relative', display: 'flex', flexDirection: 'column', gap: '14px' }}>
                <div className="bt-w-r1" style={{ fontSize: '10.5px', fontFamily: 'var(--font-mono)', fontWeight: 700, letterSpacing: '0.12em' }}>
                  01 · VOLUMEN ANUAL
                </div>

                <div className="bt-w-r2" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px' }}>
                  <div style={{
                    fontFamily: 'var(--font-heading)',
                    fontVariantNumeric: 'tabular-nums',
                    fontSize: 'clamp(5rem, 24vw, 7.6rem)',
                    fontWeight: 800,
                    lineHeight: 0.86,
                    letterSpacing: '-0.045em'
                  }}>
                    {brewsCount}
                  </div>
                  <PourVesselSvg totalBrews={stats.totalBrews} ink={theme.ink} />
                </div>

                <h2 id="wrapped-stage-title" className="bt-w-r3" style={{ margin: 0, fontSize: 'clamp(1.65rem, 6.2vw, 2.25rem)', fontFamily: 'var(--font-heading)', lineHeight: 1.06 }}>
                  tazas servidas con{' '}
                  <em style={{ fontFamily: SERIF_ITALIC, fontStyle: 'italic', fontWeight: 400 }}>precisión.</em>
                </h2>

                <div className="bt-w-r4" style={{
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

            {/* SLIDE 2: RELOJ HOROLÓGICO — ALABASTER CREAM POSTER */}
            {slide === 2 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                <div className="bt-w-r1" style={{ fontSize: '10.5px', fontFamily: 'var(--font-mono)', fontWeight: 700, letterSpacing: '0.12em' }}>
                  02 · TU RELOJ BARISTA
                </div>

                <div className="bt-w-r2" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '4px 0' }}>
                  <RadialClockDial peakHour={stats.peakHour} ink={theme.ink} accent={theme.accent} hairline={theme.hairline} />
                </div>

                <h2 id="wrapped-stage-title" className="bt-w-r3" style={{ margin: 0, fontSize: 'clamp(2.1rem, 8.2vw, 2.9rem)', fontFamily: 'var(--font-heading)', lineHeight: 1.02 }}>
                  <em style={{ fontFamily: SERIF_ITALIC, fontStyle: 'italic', fontWeight: 400 }}>Modo </em>
                  {stats.peakWindowLabel}
                </h2>

                <p className="bt-w-r3" style={{ margin: 0, fontSize: '14.5px', lineHeight: 1.48, color: theme.muted }}>
                  Tu hora dorada frente a la báscula son las <strong style={{ color: theme.ink }}>{String(stats.peakHour).padStart(2, '0')}:00 h</strong>, especialmente los <strong style={{ color: theme.accent }}>{stats.favoriteWeekday}</strong>.
                </p>

                <div className="bt-w-r4" style={{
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

            {/* SLIDE 3: MÉTODO REY — CEREZA ROAST RACING POSTER */}
            {slide === 3 && (
              <div style={{ position: 'relative', display: 'flex', flexDirection: 'column', gap: '14px' }}>
                <div
                  aria-hidden="true"
                  style={{
                    position: 'absolute',
                    right: '-14px',
                    top: '-22px',
                    fontFamily: 'var(--font-heading)',
                    fontWeight: 800,
                    fontSize: 'clamp(4.5rem, 20vw, 7rem)',
                    lineHeight: 0.9,
                    color: 'rgba(244, 239, 230, 0.065)',
                    pointerEvents: 'none',
                    whiteSpace: 'nowrap'
                  }}
                >
                  {stats.topMethod?.name || 'V60'}
                </div>

                <div className="bt-w-r1" style={{ fontSize: '10.5px', fontFamily: 'var(--font-mono)', fontWeight: 700, letterSpacing: '0.12em' }}>
                  03 · FIRMA EN BARRA
                </div>

                <h2 id="wrapped-stage-title" className="bt-w-r2" style={{
                  margin: 0,
                  fontSize: 'clamp(2.4rem, 9.5vw, 3.5rem)',
                  fontFamily: 'var(--font-heading)',
                  lineHeight: 0.96,
                  letterSpacing: '-0.025em'
                }}>
                  {stats.topMethod?.name || 'V60'}
                </h2>

                <p className="bt-w-r3" style={{ margin: 0, fontSize: '15.5px', color: theme.muted, lineHeight: 1.45 }}>
                  <em style={{ fontFamily: SERIF_ITALIC, fontStyle: 'italic' }}>Protagonizó </em>
                  el <strong style={{ color: theme.ink, fontFamily: 'var(--font-mono)' }}>{methodPctCount}%</strong> de tus extracciones ({stats.topMethod?.count || 0} tazas).
                </p>

                <div className="bt-w-r4" style={{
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
                      <div style={{ height: '3.5px', background: theme.hairline, borderRadius: '999px', overflow: 'hidden' }}>
                        <div
                          className="bt-wrapped-bar-grow"
                          style={{
                            width: `${Math.max(8, item.pct)}%`,
                            height: '100%',
                            background: theme.ink,
                            borderRadius: '999px',
                            animationDelay: `${idx * 110}ms`
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* SLIDE 4: MAPA HALFTONE DEL CINTURÓN CAFETERO */}
            {slide === 4 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                <div className="bt-w-r1" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '10.5px', fontFamily: 'var(--font-mono)', fontWeight: 700, letterSpacing: '0.1em', color: theme.accent }}>
                  <span>04 · MAPA DE ORÍGENES</span>
                  {primaryOrigin && <span>{formatCoordLabel(primaryOrigin.lat, primaryOrigin.lon)}</span>}
                </div>

                <div className="bt-w-r2">
                  <WrappedCoffeeMap originsList={stats.originsList} accent={theme.accent} secondary="#F06449" />
                </div>

                <h2 id="wrapped-stage-title" className="bt-w-r3" style={{ margin: '2px 0 0 0', fontSize: 'clamp(1.85rem, 7vw, 2.45rem)', fontFamily: 'var(--font-heading)', lineHeight: 1.04 }}>
                  <em style={{ fontFamily: SERIF_ITALIC, fontStyle: 'italic', fontWeight: 400, color: theme.accent }}>Desde </em>
                  {stats.topOrigin?.name || 'Especialidad'}
                </h2>

                <p className="bt-w-r3" style={{ margin: 0, fontSize: '14px', color: theme.muted, lineHeight: 1.45 }}>
                  {stats.topRoaster
                    ? <>Tostador protagonista: <strong style={{ color: theme.ink }}>{stats.topRoaster.name}</strong> ({stats.topRoaster.count} tazas).</>
                    : <>Tus cosechas viajaron desde {Math.max(1, stats.uniqueOrigins)} {stats.uniqueOrigins === 1 ? 'origen' : 'orígenes'} hasta tu barra.</>}
                </p>

                <div className="bt-w-r4" style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  gap: '8px 16px',
                  paddingTop: '10px',
                  borderTop: `1px solid ${theme.hairline}`,
                  fontSize: '12px',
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

            {/* SLIDE 5: ADN SENSORIAL — ALABASTER BOTANICAL STICKERS */}
            {slide === 5 && (
              <div style={{ position: 'relative', display: 'flex', flexDirection: 'column', gap: '14px' }}>
                <div style={{ position: 'absolute', right: '-8px', top: '-12px', pointerEvents: 'none' }}>
                  <BotanicalTastingWheel color={theme.accent} secondary={theme.ink} />
                </div>

                <div className="bt-w-r1" style={{ fontSize: '10.5px', fontFamily: 'var(--font-mono)', fontWeight: 700, letterSpacing: '0.12em' }}>
                  05 · ADN SENSORIAL
                </div>

                <h2 id="wrapped-stage-title" className="bt-w-r2" style={{ margin: 0, fontSize: 'clamp(2rem, 7.6vw, 2.75rem)', fontFamily: 'var(--font-heading)', lineHeight: 1.04, maxWidth: '14ch' }}>
                  {stats.dominantProfile}
                </h2>

                <div className="bt-w-r3" style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', padding: '4px 0' }}>
                  {(stats.topFlavorNotes.length > 0 ? stats.topFlavorNotes : ['Dulzor limpio', 'Caramelo', 'Cítricos', 'Cacao']).map((note, idx) => {
                    const styles = [
                      { bg: '#0B0F10', fg: '#F4EFE6', border: 'none', rot: '-1.5deg' },
                      { bg: '#85CED1', fg: '#091315', border: 'none', rot: '1.2deg' },
                      { bg: '#B33020', fg: '#F4EFE6', border: 'none', rot: '-1deg' },
                      { bg: 'transparent', fg: '#0B0F10', border: `1.5px solid ${theme.ink}`, rot: '1.4deg' }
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
                          fontWeight: 800,
                          transform: `rotate(${st.rot})`,
                          boxShadow: st.bg !== 'transparent' ? '0 10px 24px rgba(11, 15, 16, 0.14)' : 'none'
                        }}
                      >
                        {note}
                      </span>
                    );
                  })}
                </div>

                <div className="bt-w-r4" style={{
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

            {/* SLIDE 6: CUMBRE DEL AÑO — PRINT-PROOF CROP MARKS GALLERY */}
            {slide === 6 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                <div className="bt-w-r1" style={{ fontSize: '10.5px', fontFamily: 'var(--font-mono)', fontWeight: 700, letterSpacing: '0.12em', color: theme.accent }}>
                  06 · CUMBRE DEL AÑO
                </div>

                <div
                  className="bt-w-r2"
                  style={{
                    position: 'relative',
                    padding: '26px 20px',
                    border: `1px solid ${theme.hairline}`,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '12px'
                  }}
                >
                  {/* 4 Architectural Print Crop Marks */}
                  {[
                    { top: '-1px', left: '-1px', borderTop: `2.5px solid ${theme.accent}`, borderLeft: `2.5px solid ${theme.accent}` },
                    { top: '-1px', right: '-1px', borderTop: `2.5px solid ${theme.accent}`, borderRight: `2.5px solid ${theme.accent}` },
                    { bottom: '-1px', left: '-1px', borderBottom: `2.5px solid ${theme.accent}`, borderLeft: `2.5px solid ${theme.accent}` },
                    { bottom: '-1px', right: '-1px', borderBottom: `2.5px solid ${theme.accent}`, borderRight: `2.5px solid ${theme.accent}` }
                  ].map((corner, i) => (
                    <span
                      key={i}
                      aria-hidden="true"
                      style={{ position: 'absolute', width: '14px', height: '14px', pointerEvents: 'none', ...corner }}
                    />
                  ))}

                  {stats.bestCup?.isFavorite && (
                    <span
                      className="bt-wrapped-shimmer"
                      style={{
                        alignSelf: 'flex-start',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '5px',
                        padding: '4px 11px',
                        borderRadius: '999px',
                        background: theme.accent,
                        color: theme.accentInk,
                        fontSize: '10.5px',
                        fontFamily: 'var(--font-mono)',
                        fontWeight: 800
                      }}
                    >
                      <Star size={11} fill="currentColor" aria-hidden="true" />
                      <span>RECETA OFICIAL</span>
                    </span>
                  )}

                  <h2 id="wrapped-stage-title" style={{ margin: 0, fontSize: 'clamp(1.85rem, 7.2vw, 2.5rem)', fontFamily: 'var(--font-heading)', lineHeight: 1.05 }}>
                    {stats.bestCup?.name || 'Cosecha de Especialidad'}
                  </h2>

                  <p style={{ margin: 0, fontSize: '14px', color: theme.muted, fontFamily: 'var(--font-mono)' }}>
                    {[stats.bestCup?.origin, stats.bestCup?.method, stats.bestCup?.grind].filter(Boolean).join(' · ')}
                  </p>

                  <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', paddingTop: '14px', borderTop: `1px solid ${theme.hairline}` }}>
                    <span style={{ fontFamily: 'var(--font-heading)', fontSize: '34px', fontWeight: 800, color: theme.accent, lineHeight: 1 }}>
                      {stats.bestCup?.sca ? `SCA ${stats.bestCup.sca}` : `${stats.bestCup?.rating || 5}/5 ★`}
                    </span>
                    <em style={{ fontFamily: SERIF_ITALIC, fontStyle: 'italic', fontSize: '14px', color: theme.muted }}>
                      {stats.bestCup?.brew_time || 'Calibración estrella'}
                    </em>
                  </div>
                </div>
              </div>
            )}

            {/* SLIDE 7: ARQUETIPO + HOLOGRAPHIC PASSPORT COLLECTOR CARD 3D */}
            {slide === 7 && (
              <div className="bt-w-r1" style={{ display: 'flex', flexDirection: 'column', gap: '12px' }} data-wrapped-interactive="true">
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '10.5px', fontFamily: 'var(--font-mono)', fontWeight: 700, letterSpacing: '0.1em', color: theme.accent }}>
                  <span>07 · PASAPORTE BARISTA</span>
                  <span>BT-27 · Nº 001</span>
                </div>

                {/* Tiltable Iridescent Holographic 3D Collector Card */}
                <div
                  onPointerMove={onCardPointerMove}
                  onPointerLeave={() => setCardTilt({ rx: 0, ry: 0, gx: 50, gy: 35 })}
                  style={{ perspective: '950px' }}
                >
                  <div
                    className="bt-wrapped-shimmer"
                    style={{
                      position: 'relative',
                      overflow: 'hidden',
                      padding: '22px 20px',
                      borderRadius: '20px',
                      background: `linear-gradient(155deg, ${activeCardTheme.surface} 0%, ${activeCardTheme.bg} 100%)`,
                      border: `1.5px solid ${activeCardTheme.highlightBorder}`,
                      color: activeCardTheme.ink,
                      transform: `rotateX(${cardTilt.rx}deg) rotateY(${cardTilt.ry}deg)`,
                      transition: 'transform 140ms ease-out',
                      boxShadow: '0 26px 64px rgba(0, 0, 0, 0.52)'
                    }}
                  >
                    {/* Fine passport dot texture */}
                    <div
                      aria-hidden="true"
                      style={{
                        position: 'absolute',
                        inset: 0,
                        backgroundImage: `radial-gradient(${activeCardTheme.border} 1px, transparent 1px)`,
                        backgroundSize: '14px 14px',
                        opacity: 0.45,
                        pointerEvents: 'none'
                      }}
                    />
                    {/* Prismatic foil reflection following cursor / touch */}
                    <div
                      aria-hidden="true"
                      style={{
                        position: 'absolute',
                        inset: 0,
                        background: `radial-gradient(circle at ${cardTilt.gx}% ${cardTilt.gy}%, rgba(133, 206, 209, 0.24), rgba(240, 100, 73, 0.12) 28%, transparent 58%)`,
                        mixBlendMode: 'screen',
                        pointerEvents: 'none'
                      }}
                    />
                    <div style={{ position: 'relative', zIndex: 1, display: 'flex', flexDirection: 'column', gap: '10px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                        <span style={{
                          padding: '3px 10px',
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

                      <h2 id="wrapped-stage-title" style={{ margin: 0, fontSize: '1.7rem', fontFamily: 'var(--font-heading)', lineHeight: 1.05 }}>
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
