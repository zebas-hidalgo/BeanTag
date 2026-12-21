import React, { useState, useEffect, useCallback, useRef } from 'react';
import CompanionSvg from './CompanionSvg';
import {
  COMPANION_EVENT,
  getActiveCompanionId,
  getCompanionById
} from '../utils/companions';

const VALID_MOODS = new Set(['idle', 'happy', 'thinking', 'streak', 'sleepy']);

// Staggered per-companion base cadence so siblings on screen never act in unison
const COMPANION_TIMING = {
  cat:   { delay: 1400, rest: 2400 },
  fox:   { delay: 2100, rest: 2700 },
  shiba: { delay: 900,  rest: 2200 },
  owl:   { delay: 2700, rest: 3000 },
  bear:  { delay: 1800, rest: 2900 },
  crow:  { delay: 1200, rest: 2100 }
};

function resolveAvailableFrame(desired, readyFrames) {
  if (desired === 'idle') return 'idle';
  if (readyFrames[desired]) return desired;
  if ((desired === 'happy' || desired === 'curious') && readyFrames.blink) return 'blink';
  return 'idle';
}

/**
 * BeanTag Companion Component — renders the user's selected A1 Nanobanana 2D animal companion
 * with a real 4-frame living cel-sprite state machine (idle, blink, curious, happy) and animated
 * coffee accessories. Mutually exclusive frame visibility prevents any double-image ghosting.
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
  const [readyFrames, setReadyFrames] = useState({ blink: false, curious: false, happy: false });
  const readyFramesRef = useRef(readyFrames);
  const [activeFrame, setActiveFrame] = useState('idle');
  const [tapActive, setTapActive] = useState(false);
  const tapTimerRef = useRef(null);

  useEffect(() => {
    readyFramesRef.current = readyFrames;
  }, [readyFrames]);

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
    const reset = { blink: false, curious: false, happy: false };
    readyFramesRef.current = reset;
    setImgFailed(false);
    setReadyFrames(reset);
    setActiveFrame('idle');
  }, [companion.id]);

  const markFrameReady = useCallback((frameKey, isReady) => {
    setReadyFrames((prev) => {
      if (prev[frameKey] === isReady) return prev;
      const next = { ...prev, [frameKey]: isReady };
      readyFramesRef.current = next;
      return next;
    });
  }, []);

  const handleImgRef = useCallback((frameKey) => (el) => {
    if (el && el.complete && el.naturalWidth > 0) {
      markFrameReady(frameKey, true);
    }
  }, [markFrameReady]);

  const anyFrameReady = readyFrames.blink || readyFrames.curious || readyFrames.happy;

  // 4-frame living acting-beat state machine (disabled under prefers-reduced-motion)
  // Depends only on anyFrameReady (boolean) so loading subsequent frames never restarts the cadence.
  useEffect(() => {
    if (safeMood === 'sleepy') {
      setActiveFrame(readyFramesRef.current.blink ? 'blink' : 'idle');
      return undefined;
    }
    if (!anyFrameReady) {
      setActiveFrame('idle');
      return undefined;
    }
    if (typeof window === 'undefined') return undefined;
    const prefersReduced = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
    if (prefersReduced) {
      setActiveFrame('idle');
      return undefined;
    }

    const timing = COMPANION_TIMING[companion.id] || COMPANION_TIMING.cat;
    const sequences = {
      idle: [
        { frame: 'blink',   ms: 170 },
        { frame: 'idle',    ms: timing.rest },
        { frame: 'curious', ms: 1550 },
        { frame: 'idle',    ms: timing.rest },
        { frame: 'blink',   ms: 170 },
        { frame: 'idle',    ms: Math.round(timing.rest * 1.15) },
        { frame: 'happy',   ms: 1100 },
        { frame: 'idle',    ms: Math.round(timing.rest * 1.25) }
      ],
      thinking: [
        { frame: 'curious', ms: 1600 },
        { frame: 'blink',   ms: 180 }
      ],
      happy: [
        { frame: 'happy', ms: 1600 },
        { frame: 'idle',  ms: 1800 },
        { frame: 'blink', ms: 170 },
        { frame: 'idle',  ms: 1200 }
      ],
      streak: [
        { frame: 'happy', ms: 1600 },
        { frame: 'idle',  ms: 1800 },
        { frame: 'blink', ms: 170 },
        { frame: 'idle',  ms: 1200 }
      ]
    };

    const steps = sequences[safeMood] || sequences.idle;
    let stepIndex = 0;
    let timerId;

    const advance = () => {
      const step = steps[stepIndex % steps.length];
      stepIndex += 1;
      setActiveFrame(resolveAvailableFrame(step.frame, readyFramesRef.current));
      timerId = setTimeout(advance, step.ms);
    };

    timerId = setTimeout(advance, safeMood === 'thinking' ? 280 : timing.delay);
    return () => clearTimeout(timerId);
  }, [anyFrameReady, safeMood, companion.id]);

  useEffect(() => () => {
    if (tapTimerRef.current) clearTimeout(tapTimerRef.current);
  }, []);

  const handleTap = useCallback((e) => {
    if (tapTimerRef.current) clearTimeout(tapTimerRef.current);
    setTapActive(true);
    tapTimerRef.current = setTimeout(() => setTapActive(false), 1200);
    if (typeof onClick === 'function') onClick(e);
  }, [onClick]);

  const base = (typeof import.meta !== 'undefined' && import.meta.env?.BASE_URL) || '/beantag/';
  const spriteSrc = `${base}mascot/${companion.imageFile}`;
  const blinkSrc = companion.blinkFile ? `${base}mascot/${companion.blinkFile}` : null;
  const curiousSrc = companion.curiousFile ? `${base}mascot/${companion.curiousFile}` : null;
  const happySrc = companion.happyFile ? `${base}mascot/${companion.happyFile}` : null;

  const isInteractive = typeof onClick === 'function';
  const isDecorative = !isInteractive && !label;
  const imgAlt = isDecorative ? '' : (label || `${companion.name}, ${companion.species}`);

  const rawVisibleFrame = tapActive
    ? resolveAvailableFrame('happy', readyFrames)
    : safeMood === 'sleepy'
      ? (readyFrames.blink ? 'blink' : 'idle')
      : activeFrame;

  // Guarantee mutually exclusive visibility and never leave all 4 frames hidden
  const visibleFrame = rawVisibleFrame !== 'idle' && readyFrames[rawVisibleFrame]
    ? rawVisibleFrame
    : 'idle';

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
            className={`bt-comp-img is-base${visibleFrame === 'idle' ? ' is-visible' : ''}`}
            onError={() => setImgFailed(true)}
          />
          {blinkSrc && (
            <img
              ref={handleImgRef('blink')}
              src={blinkSrc}
              alt=""
              aria-hidden="true"
              width={size}
              height={size}
              draggable={false}
              decoding="async"
              className={`bt-comp-img is-frame${readyFrames.blink && visibleFrame === 'blink' ? ' is-visible' : ''}`}
              onLoad={() => markFrameReady('blink', true)}
              onError={() => markFrameReady('blink', false)}
            />
          )}
          {curiousSrc && (
            <img
              ref={handleImgRef('curious')}
              src={curiousSrc}
              alt=""
              aria-hidden="true"
              width={size}
              height={size}
              draggable={false}
              decoding="async"
              className={`bt-comp-img is-frame${readyFrames.curious && visibleFrame === 'curious' ? ' is-visible' : ''}`}
              onLoad={() => markFrameReady('curious', true)}
              onError={() => markFrameReady('curious', false)}
            />
          )}
          {happySrc && (
            <img
              ref={handleImgRef('happy')}
              src={happySrc}
              alt=""
              aria-hidden="true"
              width={size}
              height={size}
              draggable={false}
              decoding="async"
              className={`bt-comp-img is-frame${readyFrames.happy && visibleFrame === 'happy' ? ' is-visible' : ''}`}
              onLoad={() => markFrameReady('happy', true)}
              onError={() => markFrameReady('happy', false)}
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
