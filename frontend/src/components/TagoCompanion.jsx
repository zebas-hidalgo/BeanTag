import React, { useState, useEffect, useCallback, useRef } from 'react';
import CompanionSvg from './CompanionSvg';
import {
  COMPANION_EVENT,
  getActiveCompanionId,
  getCompanionById
} from '../utils/companions';

const VALID_MOODS = new Set(['idle', 'happy', 'thinking', 'streak', 'sleepy']);

// Staggered natural blink intervals per companion so siblings on screen never blink in unison
const BLINK_TIMING = {
  cat:   { delay: 1400, interval: 4400 },
  fox:   { delay: 2100, interval: 4900 },
  shiba: { delay: 900,  interval: 4100 },
  owl:   { delay: 2700, interval: 5300 },
  bear:  { delay: 1800, interval: 5100 },
  crow:  { delay: 1200, interval: 3900 }
};

/**
 * BeanTag Companion Component — renders the user's selected A1 Nanobanana 2D animal companion
 * with real 2-frame pixel-aligned blinking (zero mug distortion, zero sticker overlays).
 */
export default function TagoCompanion({
  mood = 'idle',
  size = 64,
  companionId = null,
  className = '',
  onClick,
  label
}) {
  const safeMood = VALID_MOODS.has(mood) ? mood : 'idle';
  const [selectedId, setSelectedId] = useState(() => getActiveCompanionId());
  const activeId = companionId || selectedId;
  const companion = getCompanionById(activeId);
  const [imgFailed, setImgFailed] = useState(false);
  const [blinkReady, setBlinkReady] = useState(false);
  const [isBlinking, setIsBlinking] = useState(false);
  const [isTapSmiling, setIsTapSmiling] = useState(false);
  const tapTimerRef = useRef(null);

  useEffect(() => {
    if (companionId) return undefined;
    const onChanged = (e) => {
      const nextId = e?.detail?.id || getActiveCompanionId();
      setSelectedId(nextId);
    };
    window.addEventListener(COMPANION_EVENT, onChanged);
    window.addEventListener('storage', onChanged);
    return () => {
      window.removeEventListener(COMPANION_EVENT, onChanged);
      window.removeEventListener('storage', onChanged);
    };
  }, [companionId]);

  useEffect(() => {
    setImgFailed(false);
    setBlinkReady(false);
    setIsBlinking(false);
  }, [companion.id]);

  // Natural staggered 2-frame blink (disabled under prefers-reduced-motion)
  useEffect(() => {
    if (!blinkReady || safeMood === 'sleepy') {
      setIsBlinking(false);
      return undefined;
    }
    if (typeof window === 'undefined') return undefined;
    const prefersReduced = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
    if (prefersReduced) return undefined;

    const timing = BLINK_TIMING[companion.id] || BLINK_TIMING.cat;
    const interval = safeMood === 'happy' || safeMood === 'streak' ? 3200 : timing.interval;
    const duration = safeMood === 'happy' || safeMood === 'streak' ? 340 : 170;

    let closeTimer;
    let loopTimer;

    const runBlink = () => {
      setIsBlinking(true);
      closeTimer = setTimeout(() => {
        setIsBlinking(false);
        loopTimer = setTimeout(runBlink, interval);
      }, duration);
    };

    loopTimer = setTimeout(runBlink, timing.delay);
    return () => {
      clearTimeout(closeTimer);
      clearTimeout(loopTimer);
    };
  }, [blinkReady, safeMood, companion.id]);

  useEffect(() => () => {
    if (tapTimerRef.current) clearTimeout(tapTimerRef.current);
  }, []);

  const handleTap = useCallback((e) => {
    if (tapTimerRef.current) clearTimeout(tapTimerRef.current);
    setIsTapSmiling(true);
    tapTimerRef.current = setTimeout(() => setIsTapSmiling(false), 460);
    if (typeof onClick === 'function') onClick(e);
  }, [onClick]);

  const base = (typeof import.meta !== 'undefined' && import.meta.env?.BASE_URL) || '/beantag/';
  const spriteSrc = `${base}mascot/${companion.imageFile}`;
  const blinkSrc = companion.blinkFile ? `${base}mascot/${companion.blinkFile}` : null;
  const isInteractive = typeof onClick === 'function';
  const isDecorative = !isInteractive && !label;
  const imgAlt = isDecorative ? '' : (label || `${companion.name}, ${companion.species}`);
  const showBlink = blinkReady && (safeMood === 'sleepy' || isBlinking || isTapSmiling);

  const visual = (
    <span key={companion.id} className="bt-comp-stage">
      {safeMood === 'streak' && <span className="bt-comp-aura" aria-hidden="true" />}
      {!imgFailed ? (
        <>
          <img
            src={spriteSrc}
            alt={imgAlt}
            width={size}
            height={size}
            draggable={false}
            decoding="async"
            className="bt-comp-img"
            onError={() => setImgFailed(true)}
          />
          {blinkSrc && (
            <img
              src={blinkSrc}
              alt=""
              aria-hidden="true"
              width={size}
              height={size}
              draggable={false}
              decoding="async"
              className={`bt-comp-img is-blink${showBlink ? ' is-visible' : ''}`}
              onLoad={() => setBlinkReady(true)}
              onError={() => setBlinkReady(false)}
            />
          )}
        </>
      ) : (
        <CompanionSvg id={companion.id} mood={safeMood} size={size} />
      )}
    </span>
  );

  const cls = `tago-companion bt-comp-id-${companion.id}${isInteractive ? ' tago-interactive' : ''} tago-mood-${safeMood}${className ? ` ${className}` : ''}`;

  if (isInteractive) {
    return (
      <button
        type="button"
        onClick={handleTap}
        aria-label={label || `${companion.name}, tu compañero barista`}
        className={cls}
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
      className={cls}
      style={{ width: `${size}px`, height: `${size}px` }}
      {...a11yProps}
    >
      {visual}
    </span>
  );
}
