import React, { useId, useState, useCallback, useEffect, useRef } from 'react';
import {
  COMPANION_EVENT,
  getActiveCompanionId,
  getCompanionById
} from '../utils/companions';

function TagoSvgFallback({ mood, size }) {
  const uid = useId().replace(/:/g, '');
  const gradId = `tago-fb-${uid}`;
  const isHappy = mood === 'happy' || mood === 'streak';
  const isSleepy = mood === 'sleepy';

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 110 110"
      width={size}
      height={size}
      style={{ display: 'block', overflow: 'visible' }}
    >
      <defs>
        <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#181412" />
          <stop offset="100%" stopColor="#0F6B70" />
        </linearGradient>
      </defs>
      <g className="tago-body">
        <circle cx="55" cy="56" r="34" fill={`url(#${gradId})`} />
        <path d="M36 33 L42 18 L52 29 Z" fill="#181412" />
        <path d="M74 33 L68 18 L58 29 Z" fill="#181412" />
        <path d="M34 68 L55 82 L76 68 L72 60 L55 71 L38 60 Z" fill="#85CED1" />
        <circle cx="63" cy="70" r="2.6" fill="#C23B22" />
        {isSleepy ? (
          <g fill="none" stroke="#FAF9F7" strokeWidth="3" strokeLinecap="round">
            <path d="M40 50 Q45 54 50 50" />
            <path d="M60 50 Q65 54 70 50" />
          </g>
        ) : isHappy ? (
          <g fill="none" stroke="#FAF9F7" strokeWidth="3" strokeLinecap="round">
            <path d="M40 52 Q45 47 50 52" />
            <path d="M60 52 Q65 47 70 52" />
          </g>
        ) : (
          <g fill="#FAF9F7" className="tago-eyes">
            <ellipse cx="45" cy="50" rx="4" ry="3" />
            <ellipse cx="65" cy="50" rx="4" ry="3" />
          </g>
        )}
      </g>
    </svg>
  );
}

/**
 * Ambient animated overlays (CSS/SVG 60fps, zero extra image quota required).
 * Adapts to every companion mood: idle, thinking, happy, streak, sleepy.
 */
function CompanionMoodOverlay({ mood, isPopping }) {
  const showSteam = mood === 'idle' || mood === 'happy';
  const showThinking = mood === 'thinking';
  const showStreak = mood === 'streak';
  const showSparkles = mood === 'happy' || mood === 'streak' || isPopping;
  const showSleepy = mood === 'sleepy';

  return (
    <svg
      className="bt-comp-overlay"
      viewBox="0 0 100 100"
      aria-hidden="true"
      focusable="false"
    >
      {showStreak && (
        <g className="bt-comp-aura-group">
          <circle cx="50" cy="54" r="40" className="bt-comp-aura-ring" />
          <circle cx="50" cy="54" r="33" className="bt-comp-aura-ring is-inner" />
        </g>
      )}

      {showThinking && (
        <g className="bt-comp-think-group">
          <circle cx="50" cy="52" r="42" className="bt-comp-orbit" />
          <circle cx="77" cy="18" r="2.6" className="bt-comp-dot d1" />
          <circle cx="85" cy="13" r="3.4" className="bt-comp-dot d2" />
          <circle cx="93" cy="9" r="2.2" className="bt-comp-dot d3" />
        </g>
      )}

      {showSteam && (
        <g className="bt-comp-steam-group">
          <path d="M22 46 C19 39, 25 34, 21 26" className="bt-comp-steam s1" />
          <path d="M28 49 C25 42, 31 37, 27 30" className="bt-comp-steam s2" />
        </g>
      )}

      {showSparkles && (
        <g className="bt-comp-spark-group">
          <path
            d="M84 18 L86 24 L92 26 L86 28 L84 34 L82 28 L76 26 L82 24 Z"
            className="bt-comp-spark sp1"
          />
          <path
            d="M17 19 L18.5 23 L22.5 24.5 L18.5 26 L17 30 L15.5 26 L11.5 24.5 L15.5 23 Z"
            className="bt-comp-spark sp2"
          />
        </g>
      )}

      {showSleepy && (
        <g className="bt-comp-zzz-group">
          <text x="72" y="29" className="bt-comp-zzz z1">z</text>
          <text x="81" y="20" className="bt-comp-zzz z2">Z</text>
        </g>
      )}
    </svg>
  );
}

const VALID_MOODS = new Set(['idle', 'happy', 'thinking', 'streak', 'sleepy']);
const failedCompanions = new Set();

/**
 * BeanTag Companion Component — renders the user's selected A1 2D animal companion
 * (Kuro / Cat, Ren / Fox, Mochi / Shiba, Noctis / Owl) with lightweight 2D state animations.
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

  const [imgFailed, setImgFailed] = useState(() => failedCompanions.has(companion.id));
  const [isPopping, setIsPopping] = useState(false);
  const popTimerRef = useRef(null);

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
    setImgFailed(failedCompanions.has(companion.id));
  }, [companion.id]);

  useEffect(() => () => {
    if (popTimerRef.current) clearTimeout(popTimerRef.current);
  }, []);

  const handleTap = useCallback((e) => {
    if (popTimerRef.current) clearTimeout(popTimerRef.current);
    setIsPopping(true);
    popTimerRef.current = setTimeout(() => setIsPopping(false), 540);
    if (typeof onClick === 'function') onClick(e);
  }, [onClick]);

  const base = (typeof import.meta !== 'undefined' && import.meta.env?.BASE_URL) || '/beantag/';
  const spriteSrc = `${base}mascot/${companion.imageFile}`;
  const showOverlay = size >= 44;

  const visual = (
    <>
      {showOverlay && <CompanionMoodOverlay mood={safeMood} isPopping={isPopping} />}
      {!imgFailed ? (
        <img
          src={spriteSrc}
          alt={label || `${companion.name}, ${companion.species}`}
          width={size}
          height={size}
          draggable={false}
          decoding="async"
          className={`tago-sprite bt-comp-img${isPopping ? ' is-popping' : ''}`}
          onError={() => {
            failedCompanions.add(companion.id);
            setImgFailed(true);
          }}
          style={{
            width: '100%',
            height: '100%',
            objectFit: 'contain',
            display: 'block',
            userSelect: 'none',
            pointerEvents: 'none',
            position: 'relative',
            zIndex: 1
          }}
        />
      ) : (
        <TagoSvgFallback mood={safeMood} size={size} />
      )}
    </>
  );

  const cls = `tago-companion bt-comp-id-${companion.id}${typeof onClick === 'function' ? ' tago-interactive' : ''} tago-mood-${safeMood}${className ? ` ${className}` : ''}`;

  if (typeof onClick === 'function') {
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
