import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Sparkles, X, Share2, Download, Volume2, VolumeX, Pause, Play,
  RotateCcw, Coffee, Clock, Flame, Globe, Award, Star, ChevronLeft, ChevronRight, Music
} from 'lucide-react';
import { computeWrappedStats } from '../utils/wrappedStats';
import { createWrappedAudioEngine } from '../utils/wrappedAudio';
import { generateWrappedStoryImage, WRAPPED_STORY_THEMES } from '../utils/cardGenerator';
import { shareImageNative, STICKER_HINTS } from '../utils/clipboard';
import WrappedStage3D from './wrapped/WrappedStage3D';

const TOTAL_SLIDES = 8;
const AUTO_ADVANCE_MS = 6500;

const SLIDE_GRADIENTS = [
  'radial-gradient(circle at 75% 18%, rgba(133, 206, 209, 0.28), transparent 55%), linear-gradient(165deg, #071214 0%, #0D2529 100%)',
  'radial-gradient(circle at 25% 24%, rgba(185, 122, 87, 0.28), transparent 52%), linear-gradient(165deg, #0C1114 0%, #1B1714 100%)',
  'radial-gradient(circle at 80% 25%, rgba(244, 162, 97, 0.28), transparent 55%), linear-gradient(165deg, #130D08 0%, #24170C 100%)',
  'radial-gradient(circle at 30% 20%, rgba(133, 206, 209, 0.28), transparent 55%), linear-gradient(165deg, #091418 0%, #10262D 100%)',
  'radial-gradient(circle at 60% 35%, rgba(94, 234, 212, 0.24), transparent 55%), linear-gradient(165deg, #071512 0%, #0E2B24 100%)',
  'radial-gradient(circle at 75% 22%, rgba(240, 100, 73, 0.28), transparent 55%), linear-gradient(165deg, #19090B 0%, #2B1012 100%)',
  'radial-gradient(circle at 50% 28%, rgba(232, 184, 109, 0.26), transparent 55%), linear-gradient(165deg, #120F08 0%, #261E0E 100%)',
  'radial-gradient(circle at 78% 18%, rgba(133, 206, 209, 0.28), transparent 55%), linear-gradient(165deg, #0B1416 0%, #102024 100%)'
];

const SLIDE_ACCENTS = [
  '#85CED1',
  '#85CED1',
  '#F4A261',
  '#85CED1',
  '#5EEAD4',
  '#F06449',
  '#E8B86D',
  '#85CED1'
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
  const pointerStateRef = useRef({ startX: 0, startY: 0, startTime: 0, holdTimer: null, wasHold: false });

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

  // Lock body scroll & clean up audio on open/close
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

  // Reset PNG cache whenever stats or theme changes
  useEffect(() => {
    setStoryPng(null);
  }, [stats, storyTheme]);

  // Pre-generate final Story PNG when entering slide 7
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

  // Update audio mood & play transition SFX when slide changes
  useEffect(() => {
    if (!isOpen || !audioRef.current) return;
    audioRef.current.setSlide(slide);
    if (audioReady) {
      if (slide === TOTAL_SLIDES - 1) audioRef.current.playRevealSparkle();
      else if (slide > 0) audioRef.current.playSlideChime(slide);
    }
  }, [isOpen, slide, audioReady]);

  // Optional gentle gyroscope parallax on mobile
  useEffect(() => {
    if (!isOpen || typeof window === 'undefined') return undefined;
    const onOrient = (e) => {
      if (typeof e.gamma !== 'number' || typeof e.beta !== 'number') return;
      const nx = Math.max(-1, Math.min(1, e.gamma / 32));
      const ny = Math.max(-1, Math.min(1, (e.beta - 35) / 32));
      tiltRef.current = { x: nx, y: ny };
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

  // Stories auto-advance timer (active on slides 1..6 unless paused/holding/empty)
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

  // Keyboard navigation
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

  // Stage pointer gestures (tap left/right, hold to pause, swipe)
  const onStagePointerDown = (e) => {
    if (e.target.closest('[data-wrapped-interactive]')) return;
    const p = pointerStateRef.current;
    p.startX = e.clientX;
    p.startY = e.clientY;
    p.startTime = performance.now();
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

  // 3D tiltable final card interaction
  const onCardPointerMove = (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
    const py = Math.max(0, Math.min(1, (e.clientY - rect.top) / Math.max(1, rect.height)));
    setCardTilt({
      rx: (0.5 - py) * 16,
      ry: (px - 0.5) * 20,
      gx: Math.round(px * 100),
      gy: Math.round(py * 100)
    });
  };

  // Animated count-ups for numeric highlight slides
  const animKey = `${slide}-${periodMode}-${stats.totalBrews}`;
  const brewsCount = useCountUp(stats.totalBrews, animKey);
  const gramsCount = useCountUp(stats.totalCoffeeGrams, animKey);
  const litersCount = useCountUp(stats.totalWaterLiters, animKey);
  const streakCount = useCountUp(stats.longestStreakDays, animKey);
  const minutesCount = useCountUp(stats.totalBrewMinutes, animKey);
  const methodPctCount = useCountUp(stats.topMethodPct, animKey);

  if (!isOpen || typeof document === 'undefined') return null;

  const accent = SLIDE_ACCENTS[slide] || '#85CED1';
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
        background: SLIDE_GRADIENTS[slide] || SLIDE_GRADIENTS[0],
        color: '#ECF6F6',
        transition: 'background 650ms ease',
        touchAction: 'pan-y',
        userSelect: 'none',
        boxSizing: 'border-box',
        paddingTop: 'calc(12px + env(safe-area-inset-top, 0px))',
        paddingBottom: 'calc(16px + env(safe-area-inset-bottom, 0px))'
      }}
    >
      {/* Reactive Three.js 3D Backdrop */}
      <WrappedStage3D
        slide={slide}
        originsList={stats.originsList}
        getEnergy={getEnergy}
        tiltRef={tiltRef}
      />

      {/* Top HUD: Progress Bars + Controls */}
      <header
        style={{
          position: 'relative',
          zIndex: 3,
          width: '100%',
          maxWidth: '520px',
          margin: '0 auto',
          padding: '0 16px',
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
                  height: '3.5px',
                  borderRadius: '999px',
                  background: 'rgba(255, 255, 255, 0.22)',
                  overflow: 'hidden'
                }}>
                  <span style={{
                    display: 'block',
                    height: '100%',
                    width: `${fillPct}%`,
                    background: accent,
                    borderRadius: '999px',
                    transition: idx === slide ? 'none' : 'width 200ms ease'
                  }} />
                </span>
              </button>
            );
          })}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }} data-wrapped-interactive="true">
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
            <span style={{
              padding: '4px 10px',
              borderRadius: '999px',
              background: accent,
              color: '#091719',
              fontSize: '11px',
              fontFamily: 'var(--font-mono)',
              fontWeight: 800,
              letterSpacing: '0.04em',
              whiteSpace: 'nowrap'
            }}>
              BEANTAG · {stats.periodLabel.toUpperCase()}
            </span>
          </div>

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
                border: '1px solid rgba(255,255,255,0.2)',
                background: 'rgba(9, 23, 25, 0.55)',
                backdropFilter: 'blur(10px)',
                color: audioReady && !muted ? accent : '#C2D8DA',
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
                  border: '1px solid rgba(255,255,255,0.2)',
                  background: 'rgba(9, 23, 25, 0.55)',
                  backdropFilter: 'blur(10px)',
                  color: '#ECF6F6',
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
                border: '1px solid rgba(255,255,255,0.22)',
                background: 'rgba(9, 23, 25, 0.65)',
                backdropFilter: 'blur(10px)',
                color: '#ECF6F6',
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

      {/* Main Content Stage */}
      <main
        style={{
          position: 'relative',
          zIndex: 2,
          flex: 1,
          width: '100%',
          maxWidth: '520px',
          margin: '0 auto',
          padding: '16px 20px',
          boxSizing: 'border-box',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
          overflowY: 'auto'
        }}
      >
        {stats.isEmpty ? (
          <div className="bt-wrapped-enter" style={{
            padding: '26px 20px',
            borderRadius: '24px',
            background: 'rgba(9, 23, 25, 0.72)',
            backdropFilter: 'blur(14px)',
            border: '1px solid rgba(133, 206, 209, 0.28)',
            textAlign: 'center'
          }} data-wrapped-interactive="true">
            <Coffee size={34} style={{ color: accent, marginBottom: '10px' }} aria-hidden="true" />
            <h3 id="wrapped-stage-title" style={{ margin: '0 0 8px 0', fontSize: '1.4rem', fontFamily: 'var(--font-heading)' }}>
              Aún no hay tazas en {periodMode === 'year' ? '2026' : 'tu bitácora'}
            </h3>
            <p style={{ margin: '0 0 18px 0', fontSize: '14px', color: '#C2D8DA', lineHeight: 1.5 }}>
              Registra tus primeras extracciones y desbloquea tu experiencia 3D con música y tarjeta compartible.
            </p>
            {stats.allCount > 0 && periodMode === 'year' && (
              <button
                type="button"
                onClick={() => setPeriodMode('all')}
                style={{
                  minHeight: '44px',
                  padding: '0 18px',
                  borderRadius: '999px',
                  border: 'none',
                  background: accent,
                  color: '#091719',
                  fontWeight: 800,
                  fontSize: '13.5px',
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
              <div className="bt-wrapped-enter" style={{ textAlign: 'left', display: 'flex', flexDirection: 'column', gap: '14px' }}>
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', color: accent, fontSize: '12px', fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase' }}>
                  <Music size={15} aria-hidden="true" />
                  <span>EDICIÓN SONORA 3D</span>
                </div>
                <h2 id="wrapped-stage-title" style={{
                  margin: 0,
                  fontSize: 'clamp(2.2rem, 8vw, 3.1rem)',
                  lineHeight: 1.03,
                  fontFamily: 'var(--font-heading)',
                  fontWeight: 800,
                  letterSpacing: '-0.02em'
                }}>
                  Tu {stats.activeMode === 'year' ? '2026' : 'historia'} en cada gota.
                </h2>
                <p style={{ margin: 0, fontSize: '15px', lineHeight: 1.5, color: '#C2D8DA', maxWidth: '38ch' }}>
                  Preparamos 8 capítulos interactivos con tus extracciones reales, mapa de orígenes en 3D y música lo-fi calibrada.
                </p>

                {/* Period selector */}
                <div data-wrapped-interactive="true" style={{ display: 'inline-flex', gap: '6px', padding: '4px', borderRadius: '999px', background: 'rgba(9, 23, 25, 0.65)', border: '1px solid rgba(255,255,255,0.16)', alignSelf: 'flex-start' }}>
                  {[
                    { id: 'year', label: `2026 (${stats.yearCount})`, disabled: !stats.hasYearData },
                    { id: 'all', label: `Histórico (${stats.allCount})`, disabled: false }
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
                          border: 'none',
                          background: active ? accent : 'transparent',
                          color: active ? '#091719' : (opt.disabled ? 'rgba(255,255,255,0.3)' : '#ECF6F6'),
                          fontSize: '12.5px',
                          fontWeight: 800,
                          cursor: opt.disabled ? 'not-allowed' : 'pointer'
                        }}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>

                <div data-wrapped-interactive="true" style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginTop: '6px' }}>
                  <button
                    type="button"
                    onClick={() => handleStartStory(true)}
                    style={{
                      minHeight: '52px',
                      padding: '0 22px',
                      borderRadius: '999px',
                      border: 'none',
                      background: accent,
                      color: '#091719',
                      fontSize: '15px',
                      fontWeight: 800,
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '10px',
                      cursor: 'pointer',
                      boxShadow: '0 12px 32px rgba(133, 206, 209, 0.32)'
                    }}
                  >
                    <Play size={18} fill="currentColor" aria-hidden="true" />
                    <span>Comenzar con música</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleStartStory(false)}
                    style={{
                      minHeight: '44px',
                      background: 'rgba(9, 23, 25, 0.45)',
                      border: '1px solid rgba(255,255,255,0.18)',
                      borderRadius: '999px',
                      color: '#C2D8DA',
                      fontSize: '13px',
                      fontWeight: 600,
                      cursor: 'pointer'
                    }}
                  >
                    Entrar en silencio
                  </button>
                </div>
              </div>
            )}

            {/* SLIDE 1: RITUAL Y VOLUMEN */}
            {slide === 1 && (
              <div className="bt-wrapped-enter" style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', color: accent, fontSize: '12px', fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase' }}>
                  <Coffee size={15} aria-hidden="true" />
                  <span>CAPÍTULO 01 · TU RITUAL DIARIO</span>
                </div>
                <div style={{ fontFamily: 'var(--font-mono)', fontVariantNumeric: 'tabular-nums', fontSize: 'clamp(3.2rem, 12vw, 4.6rem)', fontWeight: 800, lineHeight: 0.95, color: accent }}>
                  {brewsCount}
                </div>
                <h2 id="wrapped-stage-title" style={{ margin: 0, fontSize: '1.75rem', fontFamily: 'var(--font-heading)', lineHeight: 1.12 }}>
                  extracciones calibradas en tu barra.
                </h2>
                <div className="bt-wrapped-enter-delay" style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
                  gap: '8px',
                  marginTop: '6px'
                }}>
                  {[
                    { val: `${gramsCount} g`, label: 'Café molido' },
                    { val: `${litersCount} L`, label: 'En taza' },
                    { val: `${stats.uniqueBatches}`, label: 'Lotes distintos' }
                  ].map((box) => (
                    <div key={box.label} style={{
                      padding: '12px 10px',
                      borderRadius: '16px',
                      background: 'rgba(9, 23, 25, 0.65)',
                      backdropFilter: 'blur(12px)',
                      border: '1px solid rgba(255,255,255,0.14)'
                    }}>
                      <div style={{ fontFamily: 'var(--font-mono)', fontWeight: 800, fontSize: '18px', color: '#ECF6F6' }}>{box.val}</div>
                      <div style={{ fontSize: '11.5px', color: '#8FAEB1', marginTop: '2px' }}>{box.label}</div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* SLIDE 2: HORARIO Y RACHA */}
            {slide === 2 && (
              <div className="bt-wrapped-enter" style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', color: accent, fontSize: '12px', fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase' }}>
                  <Clock size={15} aria-hidden="true" />
                  <span>CAPÍTULO 02 · TU RELOJ INTERNO</span>
                </div>
                <h2 id="wrapped-stage-title" style={{ margin: 0, fontSize: 'clamp(2rem, 7vw, 2.7rem)', fontFamily: 'var(--font-heading)', lineHeight: 1.06 }}>
                  {stats.peakWindowLabel}
                </h2>
                <p style={{ margin: 0, fontSize: '15px', lineHeight: 1.5, color: '#EAE0D5' }}>
                  Tu momento estrella frente a la báscula es alrededor de las <strong style={{ color: accent }}>{String(stats.peakHour).padStart(2, '0')}:00 h</strong>, especialmente los <strong style={{ color: accent }}>{stats.favoriteWeekday}</strong>.
                </p>
                <div className="bt-wrapped-enter-delay" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                  <div style={{ padding: '14px', borderRadius: '18px', background: 'rgba(18, 12, 7, 0.7)', backdropFilter: 'blur(12px)', border: '1px solid rgba(244, 162, 97, 0.28)' }}>
                    <div style={{ fontFamily: 'var(--font-mono)', fontSize: '26px', fontWeight: 800, color: accent }}>{streakCount} d</div>
                    <div style={{ fontSize: '12px', color: '#D6C4B2' }}>Mejor racha continua</div>
                  </div>
                  <div style={{ padding: '14px', borderRadius: '18px', background: 'rgba(18, 12, 7, 0.7)', backdropFilter: 'blur(12px)', border: '1px solid rgba(244, 162, 97, 0.28)' }}>
                    <div style={{ fontFamily: 'var(--font-mono)', fontSize: '26px', fontWeight: 800, color: '#ECF6F6' }}>{minutesCount} min</div>
                    <div style={{ fontSize: '12px', color: '#D6C4B2' }}>En extracción · {stats.busiestMonth}</div>
                  </div>
                </div>
              </div>
            )}

            {/* SLIDE 3: MÉTODO REY */}
            {slide === 3 && (
              <div className="bt-wrapped-enter" style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', color: accent, fontSize: '12px', fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase' }}>
                  <Flame size={15} aria-hidden="true" />
                  <span>CAPÍTULO 03 · TU FIRMA EN BARRA</span>
                </div>
                <h2 id="wrapped-stage-title" style={{ margin: 0, fontSize: 'clamp(2.1rem, 8vw, 2.9rem)', fontFamily: 'var(--font-heading)', lineHeight: 1.05 }}>
                  {stats.topMethod?.name || 'V60'}
                </h2>
                <p style={{ margin: 0, fontSize: '15px', color: '#C2D8DA', lineHeight: 1.45 }}>
                  Protagonizó el <strong style={{ color: accent, fontFamily: 'var(--font-mono)' }}>{methodPctCount}%</strong> de tu barra ({stats.topMethod?.count || 0} preparaciones).
                </p>

                <div className="bt-wrapped-enter-delay" style={{
                  padding: '14px',
                  borderRadius: '18px',
                  background: 'rgba(9, 23, 25, 0.68)',
                  backdropFilter: 'blur(12px)',
                  border: '1px solid rgba(133, 206, 209, 0.25)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '10px'
                }}>
                  {stats.methodsBreakdown.map((item) => (
                    <div key={item.name} style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12.5px', fontWeight: 700 }}>
                        <span>{item.name}</span>
                        <span style={{ fontFamily: 'var(--font-mono)', color: accent }}>{item.pct}% · {item.count}</span>
                      </div>
                      <div style={{ height: '7px', borderRadius: '999px', background: 'rgba(255,255,255,0.1)', overflow: 'hidden' }}>
                        <div style={{ width: `${Math.max(8, item.pct)}%`, height: '100%', borderRadius: '999px', background: accent, transition: 'width 650ms ease' }} />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* SLIDE 4: MAPA 3D DE ORÍGENES */}
            {slide === 4 && (
              <div className="bt-wrapped-enter" style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', color: accent, fontSize: '12px', fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase' }}>
                  <Globe size={15} aria-hidden="true" />
                  <span>CAPÍTULO 04 · CINTURÓN DEL CAFÉ</span>
                </div>
                <h2 id="wrapped-stage-title" style={{ margin: 0, fontSize: 'clamp(2rem, 7.5vw, 2.75rem)', fontFamily: 'var(--font-heading)', lineHeight: 1.06 }}>
                  {stats.topOrigin?.name || 'Especialidad'}
                </h2>
                <p style={{ margin: 0, fontSize: '14.5px', color: '#C2F0E8', lineHeight: 1.5 }}>
                  {stats.topRoaster
                    ? <>Tu tostador de cabecera fue <strong style={{ color: accent }}>{stats.topRoaster.name}</strong> ({stats.topRoaster.count} tazas) entre {Math.max(1, stats.uniqueOrigins)} {stats.uniqueOrigins === 1 ? 'origen' : 'orígenes'}.</>
                    : <>Recorriste {Math.max(1, stats.uniqueOrigins)} orígenes en tu cava este ciclo.</>}
                </p>

                <div className="bt-wrapped-enter-delay" style={{ display: 'flex', flexWrap: 'wrap', gap: '7px' }}>
                  {(stats.originsList.length > 0 ? stats.originsList : [{ name: 'Café de Especialidad', count: stats.totalBrews }]).map((orig) => (
                    <span
                      key={orig.name}
                      style={{
                        padding: '7px 12px',
                        borderRadius: '999px',
                        background: 'rgba(7, 21, 18, 0.72)',
                        backdropFilter: 'blur(10px)',
                        border: '1px solid rgba(94, 234, 212, 0.35)',
                        fontSize: '12.5px',
                        fontWeight: 700,
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px'
                      }}
                    >
                      <span style={{ width: '7px', height: '7px', borderRadius: '50%', background: '#F4A261' }} />
                      <span>{orig.name}</span>
                      <small style={{ fontFamily: 'var(--font-mono)', color: accent }}>{orig.count}</small>
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* SLIDE 5: ADN SENSORIAL */}
            {slide === 5 && (
              <div className="bt-wrapped-enter" style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', color: accent, fontSize: '12px', fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase' }}>
                  <Sparkles size={15} aria-hidden="true" />
                  <span>CAPÍTULO 05 · TU ADN SENSORIAL</span>
                </div>
                <h2 id="wrapped-stage-title" style={{ margin: 0, fontSize: 'clamp(1.9rem, 7vw, 2.6rem)', fontFamily: 'var(--font-heading)', lineHeight: 1.08 }}>
                  {stats.dominantProfile}
                </h2>
                <p style={{ margin: 0, fontSize: '14.5px', color: '#E8CFCB', lineHeight: 1.48 }}>
                  Valoración media de <strong style={{ color: accent, fontFamily: 'var(--font-mono)' }}>{stats.avgRating || 5.0} / 5</strong> y dosis promedio de <strong style={{ color: '#FDF3EF', fontFamily: 'var(--font-mono)' }}>{stats.avgDoseG} g</strong> por taza.
                </p>

                <div className="bt-wrapped-enter-delay" style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                  {(stats.topFlavorNotes.length > 0 ? stats.topFlavorNotes : ['Dulzor limpio', 'Caramelo', 'Fruta madura']).map((note, idx) => (
                    <span
                      key={note}
                      style={{
                        padding: '9px 14px',
                        borderRadius: '999px',
                        background: idx === 0 ? accent : 'rgba(25, 9, 11, 0.72)',
                        color: idx === 0 ? '#1A0704' : '#FDF3EF',
                        border: '1px solid rgba(240, 100, 73, 0.4)',
                        fontSize: '13px',
                        fontWeight: 800
                      }}
                    >
                      {note}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* SLIDE 6: MEJOR TAZA */}
            {slide === 6 && (
              <div className="bt-wrapped-enter" style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', color: accent, fontSize: '12px', fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase' }}>
                  <Award size={15} aria-hidden="true" />
                  <span>CAPÍTULO 06 · TU TAZA ESTRELLA</span>
                </div>
                <div style={{
                  padding: '20px',
                  borderRadius: '22px',
                  background: 'rgba(18, 15, 8, 0.78)',
                  backdropFilter: 'blur(14px)',
                  border: '1.5px solid rgba(232, 184, 109, 0.5)',
                  boxShadow: '0 16px 40px rgba(0,0,0,0.45)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '10px'
                }}>
                  {stats.bestCup?.isFavorite && (
                    <span style={{
                      alignSelf: 'flex-start',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '5px',
                      padding: '4px 10px',
                      borderRadius: '999px',
                      background: accent,
                      color: '#1A1106',
                      fontSize: '11px',
                      fontWeight: 800
                    }}>
                      <Star size={11} fill="currentColor" aria-hidden="true" />
                      <span>RECETA OFICIAL</span>
                    </span>
                  )}
                  <h2 id="wrapped-stage-title" style={{ margin: 0, fontSize: 'clamp(1.65rem, 6.5vw, 2.2rem)', fontFamily: 'var(--font-heading)', lineHeight: 1.1, color: '#F7F1E8' }}>
                    {stats.bestCup?.name || 'Cosecha de Especialidad'}
                  </h2>
                  <p style={{ margin: 0, fontSize: '14px', color: '#D6C6B2' }}>
                    {[stats.bestCup?.origin, stats.bestCup?.method, stats.bestCup?.grind].filter(Boolean).join(' · ')}
                  </p>
                  <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', paddingTop: '8px', borderTop: '1px solid rgba(232, 184, 109, 0.22)' }}>
                    <span style={{ fontFamily: 'var(--font-mono)', fontSize: '24px', fontWeight: 800, color: accent }}>
                      {stats.bestCup?.sca ? `SCA ${stats.bestCup.sca}` : `${stats.bestCup?.rating || 5}/5 ★`}
                    </span>
                    <span style={{ fontFamily: 'var(--font-mono)', fontSize: '12.5px', color: '#B7A692' }}>
                      {stats.bestCup?.brew_time || 'Punto dulce perfecto'}
                    </span>
                  </div>
                </div>
              </div>
            )}

            {/* SLIDE 7: ARQUETIPO + TARJETA 3D COMPARTIBLE */}
            {slide === 7 && (
              <div className="bt-wrapped-enter" style={{ display: 'flex', flexDirection: 'column', gap: '12px' }} data-wrapped-interactive="true">
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', color: accent, fontSize: '12px', fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase' }}>
                  <Sparkles size={15} aria-hidden="true" />
                  <span>CAPÍTULO FINAL · TU ARQUETIPO</span>
                </div>

                {/* Tiltable 3D Story Card Preview */}
                <div
                  onPointerMove={onCardPointerMove}
                  onPointerLeave={() => setCardTilt({ rx: 0, ry: 0, gx: 50, gy: 35 })}
                  style={{ perspective: '900px' }}
                >
                  <div
                    style={{
                      position: 'relative',
                      overflow: 'hidden',
                      padding: '18px',
                      borderRadius: '22px',
                      background: `linear-gradient(155deg, ${activeCardTheme.surface} 0%, ${activeCardTheme.bg} 100%)`,
                      border: `1.5px solid ${activeCardTheme.highlightBorder}`,
                      color: activeCardTheme.ink,
                      transform: `rotateX(${cardTilt.rx}deg) rotateY(${cardTilt.ry}deg)`,
                      transition: 'transform 140ms ease-out',
                      boxShadow: '0 20px 50px rgba(0,0,0,0.5)'
                    }}
                  >
                    <div
                      aria-hidden="true"
                      style={{
                        position: 'absolute',
                        inset: 0,
                        background: `radial-gradient(circle at ${cardTilt.gx}% ${cardTilt.gy}%, rgba(255,255,255,0.16), transparent 55%)`,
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
                          fontSize: '10.5px',
                          fontFamily: 'var(--font-mono)',
                          fontWeight: 800
                        }}>
                          {stats.periodLabel.toUpperCase()}
                        </span>
                        <span style={{ fontSize: '11px', fontFamily: 'var(--font-mono)', color: activeCardTheme.muted }}>
                          Incliname ✨
                        </span>
                      </div>

                      <h2 id="wrapped-stage-title" style={{ margin: 0, fontSize: '1.55rem', fontFamily: 'var(--font-heading)', lineHeight: 1.08 }}>
                        {stats.archetype?.title || 'Barista de Autor'}
                      </h2>
                      <p style={{ margin: 0, fontSize: '12.5px', color: activeCardTheme.muted, lineHeight: 1.45 }}>
                        {stats.archetype?.subtitle}
                      </p>

                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '6px', paddingTop: '6px' }}>
                        {[
                          { k: 'TAZAS', v: `${stats.totalBrews}` },
                          { k: 'MÉTODO', v: stats.topMethod?.name || 'V60' },
                          { k: 'ORIGEN', v: stats.topOrigin?.name || 'Especial' }
                        ].map((m) => (
                          <div key={m.k} style={{ padding: '8px', borderRadius: '12px', background: activeCardTheme.highlightBg, border: `1px solid ${activeCardTheme.border}` }}>
                            <div style={{ fontSize: '9.5px', fontFamily: 'var(--font-mono)', color: activeCardTheme.accent, fontWeight: 700 }}>{m.k}</div>
                            <div style={{ fontSize: '13px', fontWeight: 800, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', marginTop: '2px' }}>{m.v}</div>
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
                          border: active ? `1.5px solid ${th.accent}` : '1px solid rgba(255,255,255,0.18)',
                          background: active ? th.surface : 'rgba(9, 23, 25, 0.55)',
                          color: active ? th.accent : '#C2D8DA',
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
                      border: '1px solid rgba(255,255,255,0.24)',
                      background: 'rgba(9, 23, 25, 0.65)',
                      color: '#ECF6F6',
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
                      border: '1px solid rgba(255,255,255,0.24)',
                      background: 'rgba(9, 23, 25, 0.65)',
                      color: '#ECF6F6',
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

      {/* Bottom Discrete Navigation Hint / Buttons (slides 1..6) */}
      {!stats.isEmpty && slide > 0 && slide < TOTAL_SLIDES - 1 && (
        <footer
          data-wrapped-interactive="true"
          style={{
            position: 'relative',
            zIndex: 3,
            width: '100%',
            maxWidth: '520px',
            margin: '0 auto',
            padding: '0 16px',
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
              border: '1px solid rgba(255,255,255,0.16)',
              background: 'rgba(9, 23, 25, 0.45)',
              color: '#C2D8DA',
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

          <span style={{ fontSize: '11.5px', color: 'rgba(236, 246, 246, 0.6)', fontFamily: 'var(--font-mono)' }}>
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
              border: '1px solid rgba(255,255,255,0.16)',
              background: 'rgba(9, 23, 25, 0.45)',
              color: accent,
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
