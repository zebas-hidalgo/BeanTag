import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AnimatePresence,
  LazyMotion,
  MotionConfig,
  domMax,
  m,
  useMotionValue
} from 'framer-motion';
import confetti from 'canvas-confetti';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Pause,
  Play,
  RotateCcw,
  Share2,
  Star,
  Volume2,
  VolumeX,
  X
} from 'lucide-react';
import { computeWrappedStats } from '../utils/wrappedStats';
import { createWrappedAudioEngine } from '../utils/wrappedAudio';
import { generateWrappedStoryImage, WRAPPED_STORY_THEMES } from '../utils/cardGenerator';
import { formatCoordLabel } from '../utils/coffeeMapGeo';
import { shareImageNative, STICKER_HINTS } from '../utils/clipboard';
import WrappedStage3D from './wrapped/WrappedStage3D';
import WrappedCoffeeMap from './wrapped/WrappedCoffeeMap';
import AnimatedCounter from './wrapped/AnimatedCounter';
import HolographicPassportCard from './wrapped/HolographicPassportCard';
import { EASE_APPLE, MaskReveal, SPRING_EDITORIAL, SPRING_SNAPPY } from './wrapped/motionPresets';

const TOTAL_SLIDES = 8;
const AUTO_ADVANCE_MS = 6500;

const SLIDE_THEMES = [
  // 0: Portada — Plate 01 Obsidian Monolith
  { isLight: false, bg: '#090D0E', ink: '#F4EFE6', muted: 'rgba(244, 239, 230, 0.74)', accent: '#85CED1', accentInk: '#091315', hairline: 'rgba(244, 239, 230, 0.2)', trackBg: 'rgba(244, 239, 230, 0.22)', chromeBg: 'rgba(9, 13, 14, 0.56)' },
  // 1: Volumen Anual — Plate 02 Aqua Splash Pour
  { isLight: true, bg: '#85CED1', ink: '#091315', muted: 'rgba(9, 19, 21, 0.78)', accent: '#091315', accentInk: '#85CED1', hairline: 'rgba(9, 19, 21, 0.22)', trackBg: 'rgba(9, 19, 21, 0.18)', chromeBg: 'rgba(255, 255, 255, 0.32)' },
  // 2: Reloj Barista — Plate 03 Alabaster Ritual
  { isLight: true, bg: '#F4EFE6', ink: '#0B0F10', muted: 'rgba(11, 15, 16, 0.7)', accent: '#B33020', accentInk: '#F4EFE6', hairline: 'rgba(11, 15, 16, 0.18)', trackBg: 'rgba(11, 15, 16, 0.16)', chromeBg: 'rgba(11, 15, 16, 0.07)' },
  // 3: Método Rey — Plate 04 Cereza Extraction
  { isLight: false, bg: '#B33020', ink: '#F4EFE6', muted: 'rgba(244, 239, 230, 0.84)', accent: '#85CED1', accentInk: '#091315', hairline: 'rgba(244, 239, 230, 0.26)', trackBg: 'rgba(244, 239, 230, 0.24)', chromeBg: 'rgba(42, 8, 5, 0.42)' },
  // 4: Mapa Mundial — Deep Ocean Coffee Belt WebGL
  { isLight: false, bg: '#071215', ink: '#ECF6F6', muted: 'rgba(236, 246, 246, 0.74)', accent: '#85CED1', accentInk: '#091315', hairline: 'rgba(133, 206, 209, 0.24)', trackBg: 'rgba(133, 206, 209, 0.22)', chromeBg: 'rgba(7, 18, 21, 0.6)' },
  // 5: ADN Sensorial — Plate 03 Alabaster Ritual (Mirrored)
  { isLight: true, bg: '#F4EFE6', ink: '#0B0F10', muted: 'rgba(11, 15, 16, 0.7)', accent: '#B33020', accentInk: '#F4EFE6', hairline: 'rgba(11, 15, 16, 0.18)', trackBg: 'rgba(11, 15, 16, 0.16)', chromeBg: 'rgba(11, 15, 16, 0.07)' },
  // 6: Cumbre del Año — Plate 01 Obsidian Monolith
  { isLight: false, bg: '#090D0E', ink: '#F4EFE6', muted: 'rgba(244, 239, 230, 0.74)', accent: '#85CED1', accentInk: '#091315', hairline: 'rgba(133, 206, 209, 0.34)', trackBg: 'rgba(244, 239, 230, 0.22)', chromeBg: 'rgba(9, 13, 14, 0.58)' },
  // 7: Pasaporte Barista — Collector Obsidian + Holographic Card
  { isLight: false, bg: '#090D0E', ink: '#F4EFE6', muted: 'rgba(244, 239, 230, 0.74)', accent: '#85CED1', accentInk: '#091315', hairline: 'rgba(244, 239, 230, 0.22)', trackBg: 'rgba(244, 239, 230, 0.22)', chromeBg: 'rgba(9, 13, 14, 0.62)' }
];

function getSlideBackdropConfig(slideIdx) {
  const base = `${import.meta.env.BASE_URL}wrapped/`;
  switch (slideIdx) {
    case 0:
      return {
        src: `${base}plate-01-obsidian-monolith.jpg`,
        mirror: false,
        blur: false,
        scrim: 'linear-gradient(180deg, rgba(9,13,14,0.82) 0%, rgba(9,13,14,0.18) 52%, rgba(9,13,14,0.86) 100%)',
        stageOpacity: 0.24
      };
    case 1:
      return {
        src: `${base}plate-02-aqua-pour.jpg`,
        mirror: false,
        blur: false,
        scrim: 'linear-gradient(180deg, rgba(133,206,209,0.72) 0%, rgba(133,206,209,0.12) 55%, rgba(133,206,209,0.22) 100%)',
        stageOpacity: 0.16
      };
    case 2:
      return {
        src: `${base}plate-03-alabaster-ritual.jpg`,
        mirror: false,
        blur: false,
        scrim: 'linear-gradient(180deg, rgba(244,239,230,0.08) 0%, rgba(244,239,230,0.28) 46%, rgba(244,239,230,0.94) 70%)',
        stageOpacity: 0.14
      };
    case 3:
      return {
        src: `${base}plate-04-cereza-extraction.jpg`,
        mirror: false,
        blur: false,
        scrim: 'linear-gradient(180deg, rgba(179,48,32,0.76) 0%, rgba(179,48,32,0.16) 56%, rgba(40,10,6,0.45) 100%)',
        stageOpacity: 0.18
      };
    case 4:
      return {
        src: null,
        mirror: false,
        blur: false,
        scrim: 'none',
        stageOpacity: 1
      };
    case 5:
      return {
        src: `${base}plate-05-botanical.webp`,
        mirror: false,
        blur: false,
        scrim: 'linear-gradient(180deg, rgba(244,239,230,0.08) 0%, rgba(244,239,230,0.32) 45%, rgba(244,239,230,0.95) 68%)',
        stageOpacity: 0.14
      };
    case 6:
      return {
        src: `${base}plate-06-summit-monolith.webp`,
        mirror: false,
        blur: false,
        scrim: 'linear-gradient(180deg, rgba(9,13,14,0.88) 0%, rgba(9,13,14,0.38) 54%, rgba(9,13,14,0.72) 100%)',
        stageOpacity: 0.24
      };
    default:
      return {
        src: `${base}plate-01-obsidian-monolith.jpg`,
        mirror: false,
        blur: true,
        scrim: 'radial-gradient(circle at 50% 45%, rgba(9,13,14,0.45) 0%, rgba(9,13,14,0.9) 100%)',
        stageOpacity: 0.34
      };
  }
}

// Dieter Rams austere 24-hour hairline radial dial (replaces heavy multi-ring SVG clock)
function RadialClockDial({ peakHour, ink = '#0B0F10', accent = '#B33020', hairline = 'rgba(11,15,16,0.2)' }) {
  const safeHour = Number.isFinite(peakHour) ? peakHour : 9;
  const angle = ((safeHour % 24) / 24) * 360 - 90;
  const rad = (angle * Math.PI) / 180;
  const tipX = 56 + Math.cos(rad) * 38;
  const tipY = 56 + Math.sin(rad) * 38;

  return (
    <svg width="108" height="108" viewBox="0 0 112 112" aria-hidden="true" style={{ flexShrink: 0 }}>
      <circle cx="56" cy="56" r="46" fill="none" stroke={hairline} strokeWidth="1" />
      <circle cx="56" cy="56" r="24" fill="none" stroke={hairline} strokeWidth="0.6" strokeDasharray="2 3" />
      {[0, 6, 12, 18].map((h) => {
        const a = ((h / 24) * 360 - 90) * (Math.PI / 180);
        const x1 = 56 + Math.cos(a) * 43;
        const y1 = 56 + Math.sin(a) * 43;
        const x2 = 56 + Math.cos(a) * 48;
        const y2 = 56 + Math.sin(a) * 48;
        return <line key={h} x1={x1} y1={y1} x2={x2} y2={y2} stroke={ink} strokeOpacity="0.45" strokeWidth="1.1" />;
      })}
      <text x="56" y="18" textAnchor="middle" fill={ink} fillOpacity="0.48" fontSize="6.8" fontFamily="JetBrains Mono, monospace">00</text>
      <text x="97" y="58.5" textAnchor="middle" fill={ink} fillOpacity="0.48" fontSize="6.8" fontFamily="JetBrains Mono, monospace">06</text>
      <text x="56" y="99" textAnchor="middle" fill={ink} fillOpacity="0.48" fontSize="6.8" fontFamily="JetBrains Mono, monospace">12</text>
      <text x="15" y="58.5" textAnchor="middle" fill={ink} fillOpacity="0.48" fontSize="6.8" fontFamily="JetBrains Mono, monospace">18</text>
      <m.line
        x1="56"
        y1="56"
        x2={tipX}
        y2={tipY}
        stroke={accent}
        strokeWidth="1.8"
        strokeLinecap="round"
        initial={{ pathLength: 0 }}
        animate={{ pathLength: 1 }}
        transition={{ duration: 0.72, delay: 0.14, ease: EASE_APPLE }}
      />
      <circle cx={tipX} cy={tipY} r="3.4" fill={accent} />
      <circle cx="56" cy="56" r="2.2" fill={ink} />
    </svg>
  );
}

const SLIDE_VARIANTS = {
  enter: (dir) => ({
    opacity: 0,
    x: dir >= 0 ? 34 : -34,
    scale: 0.985
  }),
  center: {
    opacity: 1,
    x: 0,
    scale: 1,
    transition: SPRING_EDITORIAL
  },
  exit: (dir) => ({
    opacity: 0,
    x: dir >= 0 ? -28 : 28,
    scale: 0.985,
    transition: { duration: 0.24, ease: EASE_APPLE }
  })
};

export default function Wrapped2026Modal({ isOpen, onClose, recipes = [], batches = [], targetYear = 2026 }) {
  const [periodMode, setPeriodMode] = useState('auto');
  const [slide, setSlide] = useState(0);
  const [direction, setDirection] = useState(1);
  const [paused, setPaused] = useState(false);
  const [holding, setHolding] = useState(false);
  const [muted, setMuted] = useState(false);
  const [audioReady, setAudioReady] = useState(false);
  const [gyroEnabled, setGyroEnabled] = useState(false);
  const [storyTheme, setStoryTheme] = useState('aqua27');
  const [storyPng, setStoryPng] = useState(null);
  const [generating, setGenerating] = useState(false);
  const [status, setStatus] = useState('');

  // Zero-rerender MotionValue for active slide progress bar & refs for 60fps shader parallax
  const progressMV = useMotionValue(0);
  const accumRef = useRef(0);
  const audioRef = useRef(null);
  const tiltRef = useRef({ x: 0, y: 0 });
  const swipeRef = useRef(0);
  const holdTimerRef = useRef(null);
  const wasHoldRef = useRef(false);
  const confettiCanvasRef = useRef(null);
  const confettiFiredRef = useRef(false);

  const stats = useMemo(
    () => computeWrappedStats(recipes, batches, { targetYear, mode: periodMode }),
    [recipes, batches, targetYear, periodMode]
  );

  const theme = SLIDE_THEMES[slide] || SLIDE_THEMES[0];
  const backdrop = getSlideBackdropConfig(slide);

  const getAudio = useCallback(() => {
    if (!audioRef.current) {
      audioRef.current = createWrappedAudioEngine();
    }
    return audioRef.current;
  }, []);

  // Preload the 4 editorial studio plates cleanly on open
  useEffect(() => {
    if (!isOpen || typeof Image === 'undefined') return;
    const base = `${import.meta.env.BASE_URL}wrapped/`;
    [
      'plate-01-obsidian-monolith.jpg',
      'plate-02-aqua-pour.jpg',
      'plate-03-alabaster-ritual.jpg',
      'plate-04-cereza-extraction.jpg',
      'plate-05-botanical.webp',
      'plate-06-summit-monolith.webp'
    ].forEach((file) => {
      const img = new Image();
      img.src = `${base}${file}`;
    });
  }, [isOpen]);

  // Reset & cleanup modal lifecycle
  useEffect(() => {
    if (!isOpen) {
      setSlide(0);
      setDirection(1);
      progressMV.set(0);
      accumRef.current = 0;
      setPaused(false);
      setHolding(false);
      setStoryPng(null);
      setStatus('');
      confettiFiredRef.current = false;
      if (audioRef.current) {
        audioRef.current.stop();
        audioRef.current = null;
      }
      setAudioReady(false);
      return undefined;
    }
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
      if (holdTimerRef.current) {
        clearTimeout(holdTimerRef.current);
        holdTimerRef.current = null;
      }
      if (audioRef.current) {
        audioRef.current.stop();
        audioRef.current = null;
      }
    };
  }, [isOpen, progressMV]);

  useEffect(() => {
    if (!isOpen) return;
    if (audioRef.current && audioReady) {
      audioRef.current.setSlide(slide);
      if (slide === TOTAL_SLIDES - 1) audioRef.current.playRevealSparkle();
      else if (slide > 0) audioRef.current.playSlideChime(slide);
    }
  }, [isOpen, slide, audioReady]);

  // Desktop pointer fallback / non-iOS orientation listener for subtle WebGL shader parallax
  useEffect(() => {
    if (!isOpen || typeof window === 'undefined') return undefined;
    if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function' && !gyroEnabled) {
      return undefined;
    }
    const onOrient = (e) => {
      if (typeof e.gamma !== 'number' || typeof e.beta !== 'number') return;
      tiltRef.current = {
        x: Math.max(-1, Math.min(1, e.gamma / 32)),
        y: Math.max(-1, Math.min(1, (e.beta - 35) / 32))
      };
    };
    window.addEventListener('deviceorientation', onOrient, true);
    return () => window.removeEventListener('deviceorientation', onOrient, true);
  }, [isOpen, gyroEnabled]);

  // Pre-generate 9:16 Story PNG in background on Slide 7 + trigger canvas-confetti climax
  useEffect(() => {
    if (!isOpen || stats.isEmpty || slide !== TOTAL_SLIDES - 1) return undefined;
    let cancelled = false;
    setGenerating(true);
    generateWrappedStoryImage(stats, storyTheme)
      .then((url) => {
        if (!cancelled) setStoryPng(url);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setGenerating(false);
      });

    // Editorial 4-color confetti climax (useWorker: false for iOS WebKit reliability)
    const reduced = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (!reduced && !confettiFiredRef.current && confettiCanvasRef.current) {
      confettiFiredRef.current = true;
      try {
        const myConfetti = confetti.create(confettiCanvasRef.current, {
          resize: true,
          useWorker: false
        });
        myConfetti({
          particleCount: 64,
          spread: 74,
          startVelocity: 38,
          ticks: 180,
          origin: { y: 0.62 },
          colors: ['#85CED1', '#F4EFE6', '#B33020', '#090D0E']
        });
      } catch (_) {}
    }

    return () => {
      cancelled = true;
    };
  }, [isOpen, slide, stats, storyTheme]);

  const goToSlide = useCallback((nextIdx, explicitDir = null) => {
    const clamped = Math.max(0, Math.min(TOTAL_SLIDES - 1, nextIdx));
    setSlide((prev) => {
      setDirection(explicitDir !== null ? explicitDir : (clamped >= prev ? 1 : -1));
      return clamped;
    });
    accumRef.current = 0;
    progressMV.set(0);
    if (clamped < TOTAL_SLIDES - 1) confettiFiredRef.current = false;
  }, [progressMV]);

  const handleNext = useCallback(() => {
    if (slide < TOTAL_SLIDES - 1) {
      if (audioRef.current && audioReady) audioRef.current.playSwipeWhoosh(1);
      goToSlide(slide + 1, 1);
    }
  }, [slide, goToSlide, audioReady]);

  const handlePrev = useCallback(() => {
    if (slide > 0) {
      if (audioRef.current && audioReady) audioRef.current.playSwipeWhoosh(-1);
      goToSlide(slide - 1, -1);
    }
  }, [slide, goToSlide, audioReady]);

  // Auto-advance timer driving `progressMV` directly (zero React re-renders per frame)
  useEffect(() => {
    if (!isOpen || stats.isEmpty || slide === 0 || slide >= TOTAL_SLIDES - 1 || paused || holding) {
      return undefined;
    }
    let raf = 0;
    let last = performance.now();

    const tick = (now) => {
      const dt = Math.min(80, now - last);
      last = now;
      accumRef.current += dt;
      const pct = Math.min(1, accumRef.current / AUTO_ADVANCE_MS);
      progressMV.set(pct);
      if (pct >= 1) {
        accumRef.current = 0;
        progressMV.set(0);
        setDirection(1);
        setSlide((s) => Math.min(TOTAL_SLIDES - 1, s + 1));
        return;
      }
      raf = window.requestAnimationFrame(tick);
    };
    raf = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(raf);
  }, [isOpen, stats.isEmpty, slide, paused, holding, progressMV]);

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
    // Request iOS 13+ gyroscope permission strictly inside click gesture
    if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') {
      try {
        const res = await DeviceOrientationEvent.requestPermission();
        if (res === 'granted') setGyroEnabled(true);
      } catch (_) {}
    } else {
      setGyroEnabled(true);
    }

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
    goToSlide(1, 1);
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
    wasHoldRef.current = false;
    if (holdTimerRef.current) clearTimeout(holdTimerRef.current);
    holdTimerRef.current = window.setTimeout(() => {
      wasHoldRef.current = true;
      setHolding(true);
    }, 210);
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

  const clearHold = () => {
    if (holdTimerRef.current) {
      clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    setHolding(false);
  };

  const onStageTap = (e) => {
    if (e.target.closest('[data-wrapped-interactive]') || wasHoldRef.current || stats.isEmpty || slide === 0 || slide >= TOTAL_SLIDES - 1) {
      return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = (e.clientX - rect.left) / Math.max(1, rect.width);
    if (relX < 0.3) handlePrev();
    else handleNext();
  };

  if (!isOpen || typeof document === 'undefined') return null;

  const activeCardTheme = WRAPPED_STORY_THEMES[storyTheme] || WRAPPED_STORY_THEMES.aqua27;
  const maxMethodCount = Math.max(1, stats.methodsBreakdown[0]?.count || 1);
  const topOriginItem = stats.originsList[0] || { name: 'Especialidad', lat: 2.5, lon: -75.5 };

  // Alignment rule matches negative-space zones engineered in each studio plate
  const isBottomAligned = slide === 2 || slide === 5;
  const isSpreadAligned = slide === 0 || slide === 4;

  return createPortal(
    <MotionConfig reducedMotion="user">
      <LazyMotion features={domMax}>
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="wrapped-stage-title"
          onPointerDown={onStagePointerDown}
          onPointerMove={onStagePointerMove}
          onPointerUp={clearHold}
          onPointerCancel={clearHold}
          onClick={onStageTap}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 9999,
            background: theme.bg,
            color: theme.ink,
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            overflow: 'hidden',
            userSelect: 'none',
            WebkitUserSelect: 'none',
            paddingTop: 'max(14px, env(safe-area-inset-top))',
            paddingBottom: 'max(16px, env(safe-area-inset-bottom))',
            transition: 'background-color 520ms cubic-bezier(0.22, 1, 0.36, 1), color 360ms ease'
          }}
        >
          {/* Layer 0: Editorial Studio Still-Life Photograph (Ken Burns + directional scrim) */}
          {backdrop.src && (
            <div
              aria-hidden="true"
              style={{
                position: 'absolute',
                inset: 0,
                zIndex: 0,
                overflow: 'hidden',
                pointerEvents: 'none'
              }}
            >
              <img
                key={`${backdrop.src}-${backdrop.mirror ? 'm' : 'n'}-${backdrop.blur ? 'b' : 'c'}`}
                src={backdrop.src}
                alt=""
                className={backdrop.blur ? undefined : 'bt-wrapped-kenburns'}
                style={{
                  position: 'absolute',
                  inset: 0,
                  width: '100%',
                  height: '100%',
                  objectFit: 'cover',
                  objectPosition: 'center center',
                  transform: [
                    backdrop.mirror ? 'scaleX(-1)' : '',
                    backdrop.blur ? 'scale(1.08)' : ''
                  ].filter(Boolean).join(' ') || undefined,
                  filter: backdrop.blur ? 'blur(18px) brightness(0.45)' : 'none',
                  opacity: 1
                }}
              />
              {backdrop.scrim !== 'none' && (
                <div
                  style={{
                    position: 'absolute',
                    inset: 0,
                    background: backdrop.scrim
                  }}
                />
              )}
            </div>
          )}

          {/* Layer 1: Atmospheric GLSL Silk Caustic Shader */}
          <div
            aria-hidden="true"
            style={{
              position: 'absolute',
              inset: 0,
              zIndex: 1,
              pointerEvents: 'none',
              opacity: backdrop.stageOpacity,
              mixBlendMode: slide === 4 ? 'normal' : (theme.isLight ? 'soft-light' : 'screen'),
              transition: 'opacity 450ms ease'
            }}
          >
            <WrappedStage3D
              slide={slide}
              getEnergy={() => (audioRef.current ? audioRef.current.getEnergy() : 0.14)}
              tiltRef={tiltRef}
              swipeRef={swipeRef}
            />
          </div>

          {/* Layer 2: Dedicated Canvas-Confetti Climax Overlay (Slide 7) */}
          <canvas
            ref={confettiCanvasRef}
            aria-hidden="true"
            style={{
              position: 'fixed',
              inset: 0,
              width: '100%',
              height: '100%',
              pointerEvents: 'none',
              zIndex: 4
            }}
          />

          {/* Top Progress HUD & Controls */}
          <header
            style={{
              position: 'relative',
              zIndex: 3,
              width: '100%',
              maxWidth: '500px',
              margin: '0 auto',
              padding: '0 20px',
              boxSizing: 'border-box',
              opacity: holding ? 0.28 : 1,
              transition: 'opacity 180ms ease'
            }}
          >
            <div style={{ display: 'flex', gap: '5px', marginBottom: '10px' }} data-wrapped-interactive="true">
              {Array.from({ length: TOTAL_SLIDES }).map((_, idx) => {
                const isCurrent = idx === slide && slide < TOTAL_SLIDES - 1;
                const fillScale = idx < slide || (idx === slide && slide === TOTAL_SLIDES - 1) ? 1 : 0;
                return (
                  <button
                    key={idx}
                    type="button"
                    aria-label={`Ir a lámina ${idx + 1} de ${TOTAL_SLIDES}`}
                    onClick={() => {
                      if (audioRef.current && audioReady) audioRef.current.playUiTick();
                      goToSlide(idx);
                    }}
                    style={{
                      flex: 1,
                      minHeight: '30px',
                      background: 'transparent',
                      border: 'none',
                      padding: '12px 0',
                      cursor: 'pointer'
                    }}
                  >
                    <span
                      style={{
                        display: 'block',
                        width: '100%',
                        height: '2.5px',
                        borderRadius: '999px',
                        background: theme.trackBg,
                        overflow: 'hidden'
                      }}
                    >
                      <m.span
                        style={{
                          display: 'block',
                          width: '100%',
                          height: '100%',
                          background: theme.ink,
                          borderRadius: '999px',
                          transformOrigin: 'left center',
                          scaleX: isCurrent ? progressMV : fillScale
                        }}
                      />
                    </span>
                  </button>
                );
              })}
            </div>

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }} data-wrapped-interactive="true">
              <span
                style={{
                  fontSize: '10.5px',
                  fontFamily: 'var(--font-mono)',
                  fontWeight: 700,
                  letterSpacing: '0.12em',
                  textTransform: 'uppercase',
                  color: theme.ink,
                  opacity: 0.86
                }}
              >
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
                    backdropFilter: 'blur(12px)',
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
                      backdropFilter: 'blur(12px)',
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
                    backdropFilter: 'blur(12px)',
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

          {/* Main Asymmetric Slide Stage with Directional Drag + PopLayout Choreography */}
          <main
            style={{
              position: 'relative',
              zIndex: 3,
              flex: 1,
              width: '100%',
              maxWidth: '500px',
              margin: '0 auto',
              padding: '12px 24px 8px',
              boxSizing: 'border-box',
              display: 'flex',
              flexDirection: 'column',
              overflowY: 'auto',
              transform: holding ? 'scale(0.985)' : 'scale(1)',
              transition: 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)'
            }}
          >
            {stats.isEmpty ? (
              <div style={{ margin: 'auto 0', textAlign: 'center', padding: '16px 4px' }}>
                <h2 id="wrapped-stage-title" style={{ margin: '0 0 10px', fontSize: 'clamp(1.75rem, 6.5vw, 2.3rem)', fontFamily: 'var(--font-display)', fontWeight: 800 }}>
                  Tu historia cafetera te espera
                </h2>
                <p style={{ margin: '0 auto 22px', maxWidth: '300px', fontSize: '15px', lineHeight: 1.5, color: theme.muted }}>
                  Registra tus primeras extracciones para revelar tu mapa de orígenes, reloj horario y arquetipo barista.
                </p>
                <button
                  type="button"
                  data-wrapped-interactive="true"
                  onClick={onClose}
                  style={{
                    minHeight: '48px',
                    padding: '0 24px',
                    borderRadius: '999px',
                    border: 'none',
                    background: theme.accent,
                    color: theme.accentInk,
                    fontWeight: 800,
                    fontSize: '14px',
                    cursor: 'pointer'
                  }}
                >
                  Ir a registrar una taza
                </button>
              </div>
            ) : (
              <AnimatePresence mode="popLayout" custom={direction} initial={false}>
                <m.div
                  key={`${slide}-${periodMode}`}
                  custom={direction}
                  variants={SLIDE_VARIANTS}
                  initial="enter"
                  animate="center"
                  exit="exit"
                  drag={slide === 7 ? false : 'x'}
                  dragConstraints={{ left: 0, right: 0 }}
                  dragElastic={0.18}
                  dragMomentum={false}
                  onDrag={(_, info) => {
                    swipeRef.current = Math.max(-1, Math.min(1, info.offset.x / 200));
                  }}
                  onDragEnd={(_, info) => {
                    swipeRef.current = 0;
                    if ((info.offset.x < -55 || info.velocity.x < -400) && slide < TOTAL_SLIDES - 1) {
                      handleNext();
                    } else if ((info.offset.x > 55 || info.velocity.x > 400) && slide > 0) {
                      handlePrev();
                    }
                  }}
                  style={{
                    width: '100%',
                    flex: 1,
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: isBottomAligned
                      ? 'flex-end'
                      : isSpreadAligned
                        ? 'space-between'
                        : slide === 7
                          ? 'center'
                          : 'flex-start',
                    paddingTop: isBottomAligned ? '0' : '6px',
                    paddingBottom: isBottomAligned ? '10px' : '0',
                    touchAction: 'pan-y'
                  }}
                >
                  {/* SLIDE 0: PORTADA SOBRE MONOLITO OBSIDIAN */}
                  {slide === 0 && (
                    <>
                      <div style={{ paddingTop: '10px' }}>
                        <MaskReveal delay={0.04}>
                          <div style={{ fontSize: '10.5px', fontFamily: 'var(--font-mono)', letterSpacing: '0.16em', color: theme.accent, fontWeight: 700 }}>
                            EDICIÓN ANUAL · {stats.activeMode === 'year' ? stats.targetYear : 'ARCHIVO'}
                          </div>
                        </MaskReveal>

                        <MaskReveal delay={0.1} y={32}>
                          <h1
                            id="wrapped-stage-title"
                            style={{
                              margin: '8px 0 4px',
                              fontSize: 'clamp(4.4rem, 22vw, 6.4rem)',
                              fontWeight: 800,
                              lineHeight: 0.9,
                              letterSpacing: '-0.055em',
                              fontFamily: 'var(--font-display)',
                              color: '#F4EFE6'
                            }}
                          >
                            {stats.activeMode === 'year' ? stats.targetYear : 'TODAS'}
                          </h1>
                        </MaskReveal>

                        <MaskReveal delay={0.18}>
                          <p
                            style={{
                              margin: '6px 0 0',
                              maxWidth: '330px',
                              fontFamily: 'var(--font-editorial)',
                              fontStyle: 'italic',
                              fontSize: 'clamp(1.25rem, 4.8vw, 1.55rem)',
                              lineHeight: 1.24,
                              color: 'rgba(244, 239, 230, 0.88)'
                            }}
                          >
                            Cada grano, cada vértice y cada silencio frente a tu báscula en {stats.totalBrews} extracciones.
                          </p>
                        </MaskReveal>
                      </div>

                      <div data-wrapped-interactive="true" style={{ display: 'flex', flexDirection: 'column', gap: '10px', paddingBottom: '6px' }}>
                        {stats.allCount > stats.yearCount && (
                          <div
                            style={{
                              display: 'inline-flex',
                              alignSelf: 'flex-start',
                              padding: '3px',
                              borderRadius: '999px',
                              border: `1px solid ${theme.hairline}`,
                              background: 'rgba(9, 13, 14, 0.65)',
                              backdropFilter: 'blur(10px)'
                            }}
                          >
                            {[
                              { id: 'year', label: `Año ${stats.targetYear}`, show: stats.hasYearData },
                              { id: 'all', label: `Histórico (${stats.allCount})`, show: true }
                            ]
                              .filter((o) => o.show)
                              .map((opt) => {
                                const active = stats.activeMode === opt.id;
                                return (
                                  <button
                                    key={opt.id}
                                    type="button"
                                    onClick={() => {
                                      setPeriodMode(opt.id);
                                      if (audioRef.current && audioReady) audioRef.current.playUiTick();
                                    }}
                                    style={{
                                      position: 'relative',
                                      minHeight: '36px',
                                      padding: '0 14px',
                                      borderRadius: '999px',
                                      border: 'none',
                                      background: 'transparent',
                                      color: active ? '#091315' : '#F4EFE6',
                                      fontSize: '12px',
                                      fontWeight: 700,
                                      cursor: 'pointer',
                                      zIndex: 1
                                    }}
                                  >
                                    {active && (
                                      <m.span
                                        layoutId="wrapped-period-pill"
                                        transition={SPRING_SNAPPY}
                                        style={{
                                          position: 'absolute',
                                          inset: 0,
                                          borderRadius: '999px',
                                          background: '#85CED1',
                                          zIndex: -1
                                        }}
                                      />
                                    )}
                                    {opt.label}
                                  </button>
                                );
                              })}
                          </div>
                        )}

                        <m.button
                          type="button"
                          whileTap={{ scale: 0.97 }}
                          onClick={() => handleStartStory(true)}
                          style={{
                            width: '100%',
                            minHeight: '52px',
                            borderRadius: '999px',
                            border: 'none',
                            background: '#F4EFE6',
                            color: '#090D0E',
                            fontWeight: 800,
                            fontSize: '15px',
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: '8px',
                            cursor: 'pointer',
                            boxShadow: '0 16px 38px rgba(0, 0, 0, 0.45)'
                          }}
                        >
                          <Volume2 size={18} aria-hidden="true" />
                          <span>Descubrir mi año</span>
                        </m.button>

                        <button
                          type="button"
                          onClick={() => handleStartStory(false)}
                          style={{
                            minHeight: '44px',
                            background: 'transparent',
                            border: 'none',
                            color: 'rgba(244, 239, 230, 0.72)',
                            fontSize: '13px',
                            fontWeight: 600,
                            cursor: 'pointer'
                          }}
                        >
                          Explorar sin audio
                        </button>
                      </div>
                    </>
                  )}

                  {/* SLIDE 1: VOLUMEN ANUAL — TOP-LEFT SWISS POSTER OVER PLATE 02 AQUA POUR */}
                  {slide === 1 && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', maxWidth: '82%' }}>
                      <MaskReveal delay={0.04}>
                        <div style={{ fontSize: '10.5px', fontFamily: 'var(--font-mono)', fontWeight: 700, letterSpacing: '0.14em' }}>
                          01 · VOLUMEN ANUAL
                        </div>
                      </MaskReveal>

                      <MaskReveal delay={0.1} y={32}>
                        <div
                          style={{
                            fontFamily: 'var(--font-display)',
                            fontVariantNumeric: 'tabular-nums',
                            fontSize: 'clamp(4.6rem, 23vw, 7.2rem)',
                            fontWeight: 800,
                            lineHeight: 0.85,
                            letterSpacing: '-0.05em'
                          }}
                        >
                          <AnimatedCounter value={stats.totalBrews} />
                        </div>
                      </MaskReveal>

                      <MaskReveal delay={0.18}>
                        <h2 id="wrapped-stage-title" style={{ margin: 0, fontSize: 'clamp(1.7rem, 6.2vw, 2.2rem)', fontFamily: 'var(--font-display)', lineHeight: 1.05 }}>
                          tazas servidas con{' '}
                          <em style={{ fontFamily: 'var(--font-editorial)', fontStyle: 'italic', fontWeight: 400, fontSize: '1.12em' }}>
                            precisión.
                          </em>
                        </h2>
                      </MaskReveal>

                      <MaskReveal delay={0.24}>
                        <p style={{ margin: 0, fontSize: '13.5px', lineHeight: 1.44, color: theme.muted }}>
                          {stats.volumeStoryCopy}
                        </p>
                      </MaskReveal>

                      <MaskReveal delay={0.3}>
                        <div
                          style={{
                            marginTop: '4px',
                            display: 'grid',
                            gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
                            gap: '10px',
                            paddingTop: '14px',
                            borderTop: `1px solid ${theme.hairline}`
                          }}
                        >
                          {[
                            { val: stats.coffeeDisplay, label: 'Café molido' },
                            { val: `${stats.totalWaterLiters} L`, label: `${stats.servers500ml} jarras` },
                            { val: `${stats.uniqueBatches}`, label: 'Lotes en cava' }
                          ].map((item) => (
                            <div key={item.label}>
                              <div style={{ fontFamily: 'var(--font-mono)', fontWeight: 800, fontSize: '17px', lineHeight: 1.1 }}>{item.val}</div>
                              <div style={{ fontSize: '11.5px', color: theme.muted, marginTop: '3px' }}>{item.label}</div>
                            </div>
                          ))}
                        </div>
                      </MaskReveal>
                    </div>
                  )}

                  {/* SLIDE 2: RELOJ HOROLÓGICO — LOWER HALF OVER PLATE 03 ALABASTER */}
                  {slide === 2 && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                      <MaskReveal delay={0.04}>
                        <div style={{ fontSize: '10.5px', fontFamily: 'var(--font-mono)', fontWeight: 700, letterSpacing: '0.14em', color: theme.accent }}>
                          02 · TU RELOJ BARISTA
                        </div>
                      </MaskReveal>

                      <MaskReveal delay={0.12}>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '14px' }}>
                          <div style={{ minWidth: 0 }}>
                            <h2 id="wrapped-stage-title" style={{ margin: 0, fontSize: 'clamp(1.9rem, 7.6vw, 2.65rem)', fontFamily: 'var(--font-display)', lineHeight: 1.0 }}>
                              <em style={{ fontFamily: 'var(--font-editorial)', fontStyle: 'italic', fontWeight: 400, display: 'block', fontSize: '0.88em', color: theme.accent }}>
                                Modo
                              </em>
                              {stats.peakWindowLabel}
                            </h2>
                            <div style={{ marginTop: '6px', fontFamily: 'var(--font-mono)', fontSize: '13px', fontWeight: 700, color: theme.ink }}>
                              {String(stats.peakHour).padStart(2, '0')}:00 h · {stats.favoriteWeekday}
                            </div>
                          </div>

                          <RadialClockDial peakHour={stats.peakHour} ink={theme.ink} accent={theme.accent} hairline={theme.hairline} />
                        </div>
                      </MaskReveal>

                      <MaskReveal delay={0.2}>
                        <p style={{ margin: 0, fontSize: '13.8px', lineHeight: 1.46, color: theme.muted }}>
                          {stats.hourStoryCopy}
                        </p>
                      </MaskReveal>

                      <MaskReveal delay={0.28}>
                        <div
                          style={{
                            display: 'grid',
                            gridTemplateColumns: '1fr 1fr',
                            gap: '14px',
                            paddingTop: '12px',
                            borderTop: `1px solid ${theme.hairline}`
                          }}
                        >
                          <div>
                            <div style={{ fontFamily: 'var(--font-mono)', fontSize: '22px', fontWeight: 800, color: theme.accent }}>
                              <AnimatedCounter value={stats.longestStreakDays} suffix=" días" />
                            </div>
                            <div style={{ fontSize: '11.5px', color: theme.muted }}>Racha máxima · {stats.busiestMonth}</div>
                          </div>
                          <div>
                            <div style={{ fontFamily: 'var(--font-mono)', fontSize: '22px', fontWeight: 800 }}>
                              {stats.brewTimeHuman}
                            </div>
                            <div style={{ fontSize: '11.5px', color: theme.muted }}>
                              ≈ {stats.albumsEquivalent} álbumes escuchados
                            </div>
                          </div>
                        </div>
                      </MaskReveal>
                    </div>
                  )}

                  {/* SLIDE 3: MÉTODO REY — TOP HALF OVER PLATE 04 CEREZA EXTRACTION */}
                  {slide === 3 && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                      <MaskReveal delay={0.04}>
                        <div style={{ fontSize: '10.5px', fontFamily: 'var(--font-mono)', fontWeight: 700, letterSpacing: '0.14em' }}>
                          03 · MÉTODO REY
                        </div>
                      </MaskReveal>

                      <MaskReveal delay={0.1} y={30}>
                        <h2
                          id="wrapped-stage-title"
                          style={{
                            margin: 0,
                            fontSize: 'clamp(2.8rem, 12vw, 4rem)',
                            fontFamily: 'var(--font-display)',
                            fontWeight: 800,
                            lineHeight: 0.94,
                            letterSpacing: '-0.035em',
                            color: '#F4EFE6'
                          }}
                        >
                          {stats.topMethod?.name || 'V60'}
                        </h2>
                      </MaskReveal>

                      <MaskReveal delay={0.18}>
                        <p
                          style={{
                            margin: 0,
                            fontFamily: 'var(--font-editorial)',
                            fontStyle: 'italic',
                            fontSize: '1.22rem',
                            lineHeight: 1.28,
                            color: 'rgba(244, 239, 230, 0.9)'
                          }}
                        >
                          {stats.methodLoyaltyLabel} — el {stats.topMethodPct}% de tu año nació aquí.
                        </p>
                      </MaskReveal>

                      <div style={{ display: 'flex', flexDirection: 'column', gap: '11px', marginTop: '6px' }}>
                        {stats.methodsBreakdown.map((item, idx) => (
                          <m.div
                            key={item.name}
                            initial={{ opacity: 0, y: 12 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ duration: 0.42, delay: 0.22 + idx * 0.08, ease: EASE_APPLE }}
                          >
                            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px', fontWeight: 700, marginBottom: '5px' }}>
                              <span>{item.name}</span>
                              <span style={{ fontFamily: 'var(--font-mono)', fontSize: '12px' }}>{item.count} · {item.pct}%</span>
                            </div>
                            <div style={{ height: '2px', borderRadius: '999px', background: 'rgba(244, 239, 230, 0.2)', overflow: 'hidden' }}>
                              <m.div
                                initial={{ scaleX: 0 }}
                                animate={{ scaleX: Math.max(0.08, item.count / maxMethodCount) }}
                                transition={{ duration: 0.72, delay: 0.28 + idx * 0.09, ease: EASE_APPLE }}
                                style={{
                                  height: '100%',
                                  transformOrigin: 'left center',
                                  background: idx === 0 ? '#85CED1' : 'rgba(244, 239, 230, 0.78)'
                                }}
                              />
                            </div>
                          </m.div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* SLIDE 4: MAPA MUNDIAL — FULL-BLEED OVER DEEP OCEAN WEBGL */}
                  {slide === 4 && (
                    <>
                      <div>
                        <MaskReveal delay={0.04}>
                          <div style={{ fontSize: '10.5px', fontFamily: 'var(--font-mono)', fontWeight: 700, letterSpacing: '0.14em', color: theme.accent }}>
                            04 · TU ATLAS CAFETERO
                          </div>
                        </MaskReveal>

                        <MaskReveal delay={0.12}>
                          <h2 id="wrapped-stage-title" style={{ margin: '4px 0 8px', fontSize: 'clamp(1.75rem, 6.4vw, 2.35rem)', fontFamily: 'var(--font-display)', lineHeight: 1.05 }}>
                            {stats.uniqueOrigins} {stats.uniqueOrigins === 1 ? 'origen' : 'orígenes'} ·{' '}
                            <span style={{ fontFamily: 'var(--font-editorial)', fontStyle: 'italic', fontWeight: 400, color: theme.accent }}>
                              <AnimatedCounter value={stats.coffeeRouteKm} suffix=" km" />
                            </span>
                          </h2>
                        </MaskReveal>

                        <m.div
                          initial={{ opacity: 0, y: 14 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ duration: 0.5, delay: 0.16, ease: EASE_APPLE }}
                          style={{ margin: '4px -6px 0' }}
                        >
                          <WrappedCoffeeMap originsList={stats.originsList} accent="#85CED1" secondary="#F06449" />
                        </m.div>
                      </div>

                      <MaskReveal delay={0.24}>
                        <div style={{ borderTop: `1px solid ${theme.hairline}`, paddingTop: '10px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                          {stats.originsList.slice(0, 4).map((orig, i) => (
                            <div key={`${orig.name}-${i}`} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '12.5px' }}>
                              <span style={{ fontWeight: i === 0 ? 700 : 500, color: i === 0 ? '#ECF6F6' : theme.muted, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                <span style={{ fontFamily: 'var(--font-mono)', color: i === 0 ? '#F06449' : theme.accent, marginRight: '8px' }}>
                                  0{i + 1}
                                </span>
                                {orig.name}
                              </span>
                              <span style={{ fontFamily: 'var(--font-mono)', fontSize: '10.5px', color: theme.muted, flexShrink: 0, marginLeft: '10px' }}>
                                {orig.isGeoMatched ? formatCoordLabel(orig.lat, orig.lon) : 'Blend'} · {orig.count}×
                              </span>
                            </div>
                          ))}
                          {stats.topRoaster && (
                            <div style={{ marginTop: '4px', fontSize: '11.5px', color: theme.accent, fontFamily: 'var(--font-mono)' }}>
                              Tostador protagonista: {stats.topRoaster.name} ({stats.uniqueRoasters} tostadores)
                            </div>
                          )}
                        </div>
                      </MaskReveal>
                    </>
                  )}

                  {/* SLIDE 5: ADN SENSORIAL — LOWER HALF OVER MIRRORED PLATE 03 */}
                  {slide === 5 && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                      <MaskReveal delay={0.04}>
                        <div style={{ fontSize: '10.5px', fontFamily: 'var(--font-mono)', fontWeight: 700, letterSpacing: '0.14em', color: theme.accent }}>
                          05 · ADN SENSORIAL
                        </div>
                      </MaskReveal>

                      <MaskReveal delay={0.12}>
                        <h2 id="wrapped-stage-title" style={{ margin: 0, fontSize: 'clamp(1.75rem, 6.4vw, 2.35rem)', fontFamily: 'var(--font-display)', lineHeight: 1.04 }}>
                          {stats.dominantProfile}
                        </h2>
                      </MaskReveal>

                      {stats.topFlavorNotes.length > 0 && (
                        <MaskReveal delay={0.2}>
                          <div
                            style={{
                              fontFamily: 'var(--font-editorial)',
                              fontStyle: 'italic',
                              fontSize: 'clamp(1.45rem, 5.5vw, 1.95rem)',
                              lineHeight: 1.24,
                              color: theme.ink
                            }}
                          >
                            {stats.topFlavorNotes.slice(0, 4).map((note, idx, arr) => (
                              <React.Fragment key={note}>
                                <span>{note}</span>
                                {idx < arr.length - 1 && (
                                  <span style={{ color: '#B33020', fontStyle: 'normal', margin: '0 8px', fontWeight: 400 }}>/</span>
                                )}
                              </React.Fragment>
                            ))}
                          </div>
                        </MaskReveal>
                      )}

                      <MaskReveal delay={0.28}>
                        <p style={{ margin: 0, fontSize: '13.5px', lineHeight: 1.46, color: theme.muted }}>
                          {stats.flavorStoryCopy}
                        </p>
                      </MaskReveal>

                      <MaskReveal delay={0.34}>
                        <div
                          style={{
                            paddingTop: '10px',
                            borderTop: `1px solid ${theme.hairline}`,
                            display: 'flex',
                            justifyContent: 'space-between',
                            gap: '10px',
                            fontFamily: 'var(--font-mono)',
                            fontSize: '11.5px',
                            color: theme.muted
                          }}
                        >
                          <span>{stats.topProcess ? `Proceso: ${stats.topProcess}` : `Lote estrella: ${topOriginItem.name}`}</span>
                          {stats.topVariety && <span>{stats.topVariety}</span>}
                        </div>
                      </MaskReveal>
                    </div>
                  )}

                  {/* SLIDE 6: CUMBRE DEL AÑO — GALLERY CROP MARKS OVER PLATE 01 */}
                  {slide === 6 && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', paddingTop: '10px' }}>
                      <MaskReveal delay={0.04}>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                          <span style={{ fontSize: '10.5px', fontFamily: 'var(--font-mono)', fontWeight: 700, letterSpacing: '0.14em', color: theme.accent }}>
                            06 · CUMBRE DEL AÑO
                          </span>
                          <span
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '5px',
                              fontSize: '10px',
                              fontFamily: 'var(--font-mono)',
                              letterSpacing: '0.12em',
                              color: '#F4EFE6'
                            }}
                          >
                            <Star size={11} fill="#85CED1" color="#85CED1" aria-hidden="true" />
                            RECETA OFICIAL
                          </span>
                        </div>
                      </MaskReveal>

                      {/* Architectural Gallery Plate Frame with 4 corner crop marks (no closed border box) */}
                      <m.div
                        initial={{ opacity: 0, y: 18 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.55, delay: 0.14, ease: EASE_APPLE }}
                        style={{
                          position: 'relative',
                          padding: '22px 18px',
                          background: 'rgba(9, 13, 14, 0.44)',
                          backdropFilter: 'blur(8px)'
                        }}
                      >
                        {/* 4 Crop Marks */}
                        {[
                          { top: 0, left: 0, borderTop: `1px solid ${theme.accent}`, borderLeft: `1px solid ${theme.accent}` },
                          { top: 0, right: 0, borderTop: `1px solid ${theme.accent}`, borderRight: `1px solid ${theme.accent}` },
                          { bottom: 0, left: 0, borderBottom: `1px solid ${theme.accent}`, borderLeft: `1px solid ${theme.accent}` },
                          { bottom: 0, right: 0, borderBottom: `1px solid ${theme.accent}`, borderRight: `1px solid ${theme.accent}` }
                        ].map((pos, i) => (
                          <span
                            key={i}
                            aria-hidden="true"
                            style={{ position: 'absolute', width: '14px', height: '14px', pointerEvents: 'none', ...pos }}
                          />
                        ))}

                        <h2
                          id="wrapped-stage-title"
                          style={{
                            margin: 0,
                            fontFamily: 'var(--font-editorial)',
                            fontSize: 'clamp(2.1rem, 8.2vw, 2.9rem)',
                            fontWeight: 400,
                            lineHeight: 1.02,
                            color: '#F4EFE6'
                          }}
                        >
                          {stats.bestCup?.name || 'Cosecha Estelar'}
                        </h2>

                        <p style={{ margin: '8px 0 0', fontSize: '13px', fontFamily: 'var(--font-mono)', color: theme.accent }}>
                          {[stats.bestCup?.origin, stats.bestCup?.roaster, stats.bestCup?.method].filter(Boolean).join(' · ')}
                        </p>

                        <div
                          style={{
                            marginTop: '16px',
                            paddingTop: '12px',
                            borderTop: `1px solid ${theme.hairline}`,
                            display: 'grid',
                            gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                            gap: '10px',
                            fontFamily: 'var(--font-mono)',
                            fontSize: '12px',
                            color: theme.muted
                          }}
                        >
                          {stats.bestCup?.rating && (
                            <div>
                              PUNTAJE: <strong style={{ color: '#F4EFE6' }}>{stats.bestCup.rating}/5</strong>
                            </div>
                          )}
                          {stats.bestCup?.sca && (
                            <div>
                              SCA: <strong style={{ color: '#F4EFE6' }}>{stats.bestCup.sca} pts</strong>
                            </div>
                          )}
                          {stats.bestCup?.grind && (
                            <div>
                              MOLIENDA: <strong style={{ color: '#F4EFE6' }}>{stats.bestCup.grind}</strong>
                            </div>
                          )}
                          {stats.bestCup?.brew_time && (
                            <div>
                              TIEMPO: <strong style={{ color: '#F4EFE6' }}>{stats.bestCup.brew_time}</strong>
                            </div>
                          )}
                          {stats.bestCup?.process && (
                            <div>
                              PROCESO: <strong style={{ color: '#F4EFE6' }}>{stats.bestCup.process}</strong>
                            </div>
                          )}
                          {stats.bestCup?.variety && (
                            <div>
                              VARIETAL: <strong style={{ color: '#F4EFE6' }}>{stats.bestCup.variety}</strong>
                            </div>
                          )}
                        </div>
                      </m.div>
                    </div>
                  )}

                  {/* SLIDE 7: CLÍMAX PASAPORTE HOLOGRÁFICO + SHARE STORY 9:16 */}
                  {slide === 7 && (
                    <div
                      data-wrapped-interactive="true"
                      style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '12px', width: '100%' }}
                    >
                      <h2
                        id="wrapped-stage-title"
                        style={{
                          margin: 0,
                          fontSize: '10.5px',
                          fontFamily: 'var(--font-mono)',
                          letterSpacing: '0.16em',
                          color: theme.accent,
                          fontWeight: 700
                        }}
                      >
                        07 · PASAPORTE BARISTA
                      </h2>

                      <HolographicPassportCard
                        stats={stats}
                        themeId={storyTheme}
                        gyroEnabled={gyroEnabled}
                      />

                      {/* 3-Theme Story Selector with spring layoutId pill */}
                      <div
                        style={{
                          display: 'inline-flex',
                          padding: '3px',
                          borderRadius: '999px',
                          border: `1px solid ${theme.hairline}`,
                          background: theme.chromeBg,
                          backdropFilter: 'blur(12px)'
                        }}
                      >
                        {Object.values(WRAPPED_STORY_THEMES).map((t) => {
                          const active = storyTheme === t.id;
                          return (
                            <button
                              key={t.id}
                              type="button"
                              onClick={() => {
                                setStoryTheme(t.id);
                                setStoryPng(null);
                                if (audioRef.current && audioReady) audioRef.current.playUiTick();
                              }}
                              style={{
                                position: 'relative',
                                minHeight: '36px',
                                padding: '0 12px',
                                borderRadius: '999px',
                                border: 'none',
                                background: 'transparent',
                                color: active ? t.accentInk : theme.ink,
                                fontSize: '11.5px',
                                fontWeight: 700,
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '6px',
                                cursor: 'pointer',
                                zIndex: 1
                              }}
                            >
                              {active && (
                                <m.span
                                  layoutId="wrapped-theme-pill"
                                  transition={SPRING_SNAPPY}
                                  style={{
                                    position: 'absolute',
                                    inset: 0,
                                    borderRadius: '999px',
                                    background: t.accent,
                                    zIndex: -1
                                  }}
                                />
                              )}
                              <span
                                style={{
                                  width: '8px',
                                  height: '8px',
                                  borderRadius: '50%',
                                  background: active ? t.accentInk : t.accent
                                }}
                              />
                              <span>{t.label}</span>
                            </button>
                          );
                        })}
                      </div>

                      {/* Share / PNG / Replay Actions */}
                      <div style={{ display: 'flex', gap: '8px', width: '100%', maxWidth: '372px' }}>
                        <m.button
                          type="button"
                          whileTap={{ scale: 0.97 }}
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
                        </m.button>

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
                          onClick={() => goToSlide(0, -1)}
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
                </m.div>
              </AnimatePresence>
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
                gap: '8px',
                opacity: holding ? 0.28 : 1,
                transition: 'opacity 180ms ease'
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
        </div>
      </LazyMotion>
    </MotionConfig>,
    document.body
  );
}
