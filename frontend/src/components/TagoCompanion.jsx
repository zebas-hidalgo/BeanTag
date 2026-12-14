import React, { useId, useState, useCallback, useEffect, useRef } from 'react';

function TagoSvgFallback({ mood, size }) {
  const uid = useId().replace(/:/g, '');
  const gradId = `tago-fb-${uid}`;
  const leafLightId = `tago-leaf-l-${uid}`;
  const leafDarkId = `tago-leaf-d-${uid}`;
  const isHappy = mood === 'happy' || mood === 'streak';
  const isThinking = mood === 'thinking';
  const isSleepy = mood === 'sleepy';
  const isStreak = mood === 'streak';

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 110 114"
      width={size}
      height={size}
      style={{ display: 'block', overflow: 'visible' }}
    >
      <defs>
        <radialGradient id={gradId} cx="35%" cy="30%" r="72%">
          <stop offset="0%" stopColor="color-mix(in oklab, var(--brand, #C84B31) 70%, #FFF2EB)" />
          <stop offset="56%" stopColor="var(--brand, #C84B31)" />
          <stop offset="100%" stopColor="color-mix(in oklab, var(--brand, #C84B31) 66%, #1C0A06)" />
        </radialGradient>
        <linearGradient id={leafLightId} x1="0%" y1="100%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#388940" />
          <stop offset="100%" stopColor="#5EC468" />
        </linearGradient>
        <linearGradient id={leafDarkId} x1="0%" y1="100%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#2B6E32" />
          <stop offset="100%" stopColor="#4DA656" />
        </linearGradient>
      </defs>

      <ellipse cx="55" cy="104" rx="28" ry="5.5" fill="rgba(12, 31, 34, 0.2)" />

      <g className="tago-body">
        {isStreak && (
          <g aria-hidden="true">
            <circle cx="55" cy="60" r="41" fill="none" stroke="#85CED1" strokeWidth="2.5" opacity="0.45" />
            <path d="M93 26 L95 31 L100 33 L95 35 L93 40 L91 35 L86 33 L91 31 Z" fill="#85CED1" />
          </g>
        )}

        {isThinking && (
          <g aria-hidden="true">
            <circle cx="88" cy="24" r="3" fill="#85CED1" opacity="0.7" />
            <circle cx="95" cy="17" r="4.5" fill="#85CED1" opacity="0.92" />
          </g>
        )}

        <g>
          <path d="M52 24 C45 14 34 11 29 15 C32 23 42 27 52 25 Z" fill={`url(#${leafDarkId})`} />
          <path d="M54 24 C57 11 69 7 76 12 C73 21 63 26 54 25 Z" fill={`url(#${leafLightId})`} />
          <path d="M53 27 Q54 21 53 16" stroke="#2B6E32" strokeWidth="2.4" strokeLinecap="round" fill="none" />
        </g>

        <path
          d="M55 22 C73 22 88 37 90 61 C92 85 77 98 55 98 C33 98 18 85 20 61 C22 37 37 22 55 22 Z"
          fill={`url(#${gradId})`}
        />

        <path
          d="M78 33 C86 43 89 56 87 72 C85 83 78 91 68 94"
          fill="none"
          stroke="#85CED1"
          strokeWidth="3.2"
          strokeLinecap="round"
          opacity="0.7"
        />

        <ellipse cx="34" cy="64" rx="5.5" ry="3.4" fill="#FF9F94" opacity="0.62" />
        <ellipse cx="76" cy="64" rx="5.5" ry="3.4" fill="#FF9F94" opacity="0.62" />

        {isSleepy ? (
          <g fill="none" stroke="#FFF9F7" strokeWidth="3.4" strokeLinecap="round">
            <path d="M38 55 Q44 59.5 50 55" />
            <path d="M60 55 Q66 59.5 72 55" />
            <path d="M50 67 Q55 70 60 67" strokeWidth="2.8" opacity="0.9" />
          </g>
        ) : isHappy ? (
          <g>
            <path d="M38 56 Q44 49.5 50 56" fill="none" stroke="#FFF9F7" strokeWidth="3.6" strokeLinecap="round" />
            <path d="M60 56 Q66 49.5 72 56" fill="none" stroke="#FFF9F7" strokeWidth="3.6" strokeLinecap="round" />
            <path d="M47 64 Q55 72.5 63 64" fill="none" stroke="#FFF9F7" strokeWidth="3.4" strokeLinecap="round" />
          </g>
        ) : (
          <g className="tago-eyes">
            <circle cx="44" cy="54" r="6" fill="#FFF9F7" />
            <circle cx="66" cy="54" r="6" fill="#FFF9F7" />
            <circle cx="45" cy="54.3" r="3.3" fill="#180D0B" />
            <circle cx="67" cy="54.3" r="3.3" fill="#180D0B" />
            <path d="M49 66 Q55 71 61 66" fill="none" stroke="#FFF9F7" strokeWidth="3.2" strokeLinecap="round" />
          </g>
        )}
      </g>
    </svg>
  );
}

/**
 * Tago P01-C: mascota barista de grano de café antropomórfico.
 * Motor de sprites WebP transparentes con precarga sin parpadeo, parpadeo natural, puente de transición y bucles por estado.
 */
const preloadedFrames = new Set();
const failedFrames = new Set();
const pendingFrameLoads = new Map();

function preloadFrame(base, frameName, onReady) {
  if (typeof Image === 'undefined' || !frameName) return;
  if (preloadedFrames.has(frameName)) {
    onReady?.();
    return;
  }
  if (failedFrames.has(frameName)) return;

  let callbacks = pendingFrameLoads.get(frameName);
  if (callbacks) {
    if (onReady) callbacks.push(onReady);
    return;
  }

  callbacks = onReady ? [onReady] : [];
  pendingFrameLoads.set(frameName, callbacks);
  const img = new Image();
  img.onload = () => {
    preloadedFrames.add(frameName);
    const list = pendingFrameLoads.get(frameName) || [];
    pendingFrameLoads.delete(frameName);
    list.forEach((cb) => cb());
  };
  img.onerror = () => {
    failedFrames.add(frameName);
    pendingFrameLoads.delete(frameName);
  };
  img.src = `${base}mascot/tago-${frameName}.webp`;
}

export default function TagoCompanion({
  mood = 'idle',
  size = 64,
  className = '',
  label = '',
  onClick
}) {
  const safeMood = ['idle', 'happy', 'thinking', 'streak', 'sleepy'].includes(mood) ? mood : 'idle';
  const [imgFailed, setImgFailed] = useState(false);
  const [activeFrame, setActiveFrame] = useState(safeMood);
  const [isPopping, setIsPopping] = useState(false);
  const [cacheRev, setCacheRev] = useState(0);
  const [tapBridgeTick, setTapBridgeTick] = useState(0);
  const prevMoodRef = useRef(safeMood);
  const popTimerRef = useRef(null);

  const reducedMotion = typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const base = (typeof import.meta !== 'undefined' && import.meta.env?.BASE_URL) || '/beantag/';

  useEffect(() => {
    setImgFailed(Boolean(failedFrames.has(safeMood)));
  }, [safeMood]);

  // Preload motion & transition frames without blocking initial paint
  useEffect(() => {
    let mounted = true;
    const notify = () => {
      if (mounted) setCacheRev((v) => v + 1);
    };
    preloadFrame(base, safeMood, notify);
    preloadFrame(base, 'idle-wave', notify);
    if (safeMood === 'idle') preloadFrame(base, 'idle-blink', notify);
    return () => {
      mounted = false;
    };
  }, [base, safeMood]);

  // Mood transition bridge + frame-by-frame motion loops
  useEffect(() => {
    const prevMood = prevMoodRef.current;
    prevMoodRef.current = safeMood;

    let cancelled = false;
    const timers = [];
    const schedule = (fn, ms) => {
      const id = setTimeout(() => {
        if (!cancelled) fn();
      }, ms);
      timers.push(id);
      return id;
    };

    const hasWave = preloadedFrames.has('idle-wave') && !failedFrames.has('idle-wave');
    const hasBlink = preloadedFrames.has('idle-blink') && !failedFrames.has('idle-blink');
    const wantsBridge = hasWave && (
      tapBridgeTick > 0 ||
      (prevMood !== safeMood && (
        ['happy', 'streak'].includes(safeMood) || ['happy', 'streak'].includes(prevMood)
      ))
    );

    const startLoop = () => {
      if (safeMood === 'idle' && hasBlink) {
        const scheduleBlinkCycle = () => {
          setActiveFrame('idle');
          schedule(() => {
            setActiveFrame('idle-blink');
            schedule(() => {
              scheduleBlinkCycle();
            }, 160);
          }, 3200);
        };
        scheduleBlinkCycle();
      } else if (safeMood === 'happy' && !reducedMotion && hasWave) {
        const scheduleHappyCycle = () => {
          setActiveFrame('happy');
          schedule(() => {
            setActiveFrame('idle-wave');
            schedule(() => {
              scheduleHappyCycle();
            }, 260);
          }, 460);
        };
        scheduleHappyCycle();
      } else {
        setActiveFrame(safeMood);
      }
    };

    if (wantsBridge) {
      setActiveFrame('idle-wave');
      schedule(startLoop, tapBridgeTick > 0 ? 220 : 180);
    } else {
      startLoop();
    }

    return () => {
      cancelled = true;
      timers.forEach(clearTimeout);
    };
  }, [safeMood, cacheRev, reducedMotion, tapBridgeTick]);

  useEffect(() => () => {
    if (popTimerRef.current) clearTimeout(popTimerRef.current);
  }, []);

  const handleTap = useCallback((e) => {
    if (popTimerRef.current) clearTimeout(popTimerRef.current);
    setIsPopping(true);
    popTimerRef.current = setTimeout(() => setIsPopping(false), 520);
    if (preloadedFrames.has('idle-wave') && !failedFrames.has('idle-wave')) {
      setTapBridgeTick((t) => t + 1);
    }
    if (typeof onClick === 'function') onClick(e);
  }, [onClick]);

  const resolvedFrame = failedFrames.has(activeFrame) ? safeMood : activeFrame;
  const spriteSrc = `${base}mascot/tago-${resolvedFrame}.webp`;

  const handleImgError = () => {
    failedFrames.add(resolvedFrame);
    if (resolvedFrame !== safeMood) {
      setActiveFrame(safeMood);
    } else {
      setImgFailed(true);
    }
  };

  const handleImgLoad = () => {
    preloadedFrames.add(resolvedFrame);
  };

  const visual = !imgFailed ? (
    <img
      src={spriteSrc}
      alt={label || 'Tago'}
      width={size}
      height={size}
      draggable={false}
      decoding="async"
      className={`tago-sprite${isPopping ? ' is-popping' : ''}`}
      onLoad={handleImgLoad}
      onError={handleImgError}
      style={{
        width: '100%',
        height: '100%',
        objectFit: 'contain',
        display: 'block',
        userSelect: 'none',
        pointerEvents: 'none'
      }}
    />
  ) : (
    <TagoSvgFallback mood={safeMood} size={size} />
  );

  if (typeof onClick === 'function') {
    return (
      <button
        type="button"
        onClick={handleTap}
        aria-label={label || 'Tago, tu compañero barista'}
        className={`tago-companion tago-interactive tago-mood-${safeMood}${className ? ` ${className}` : ''}`}
        style={{
          width: `${size}px`,
          height: `${size}px`,
          padding: 0,
          border: 'none',
          background: 'transparent',
          cursor: 'pointer'
        }}
      >
        {visual}
      </button>
    );
  }

  const a11yProps = label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': 'true' };
  return (
    <span
      className={`tago-companion tago-mood-${safeMood}${className ? ` ${className}` : ''}`}
      style={{ width: `${size}px`, height: `${size}px` }}
      {...a11yProps}
    >
      {visual}
    </span>
  );
}
