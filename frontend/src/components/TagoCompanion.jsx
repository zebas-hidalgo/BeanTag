import React, { useId, useState, useEffect } from 'react';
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
      <g>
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
          <g fill="#FAF9F7">
            <ellipse cx="45" cy="50" rx="4" ry="3" />
            <ellipse cx="65" cy="50" rx="4" ry="3" />
          </g>
        )}
      </g>
    </svg>
  );
}

const VALID_MOODS = new Set(['idle', 'happy', 'thinking', 'streak', 'sleepy']);
const failedCompanions = new Set();

/**
 * BeanTag Companion Component — renders the user's selected A1 2D animal companion
 * (Kuro / Cat, Ren / Fox, Mochi / Shiba, Noctis / Owl) with calm, composite-only motion.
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

  const base = (typeof import.meta !== 'undefined' && import.meta.env?.BASE_URL) || '/beantag/';
  const spriteSrc = `${base}mascot/${companion.imageFile}`;
  const isInteractive = typeof onClick === 'function';
  const isDecorative = !isInteractive && !label;
  const imgAlt = isDecorative ? '' : (label || `${companion.name}, ${companion.species}`);

  const visual = (
    <span key={companion.id} className="bt-comp-stage">
      {safeMood === 'streak' && <span className="bt-comp-aura" aria-hidden="true" />}
      {!imgFailed ? (
        <img
          src={spriteSrc}
          alt={imgAlt}
          width={size}
          height={size}
          draggable={false}
          decoding="async"
          className="bt-comp-img"
          onError={() => {
            failedCompanions.add(companion.id);
            setImgFailed(true);
          }}
        />
      ) : (
        <TagoSvgFallback mood={safeMood} size={size} />
      )}
    </span>
  );

  const cls = `tago-companion bt-comp-id-${companion.id}${isInteractive ? ' tago-interactive' : ''} tago-mood-${safeMood}${className ? ` ${className}` : ''}`;

  if (isInteractive) {
    return (
      <button
        type="button"
        onClick={onClick}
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
