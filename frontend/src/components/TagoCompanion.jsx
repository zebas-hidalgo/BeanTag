import React, { useState, useEffect } from 'react';
import CompanionSvg from './CompanionSvg';
import {
  COMPANION_EVENT,
  getActiveCompanionId,
  getCompanionById
} from '../utils/companions';

const VALID_MOODS = new Set(['idle', 'happy', 'thinking', 'streak', 'sleepy']);

/**
 * BeanTag Companion Component — renders the user's selected A1 2D layered SVG companion
 * (Kuro / Cat, Ren / Fox, Mochi / Shiba, Noctis / Owl, Kuma / Bear, Sora / Crow)
 * with subtle composite-only motion (natural eye blink, aligned steam, static coffee vessel).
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

  const isInteractive = typeof onClick === 'function';

  const visual = (
    <span key={companion.id} className="bt-comp-stage">
      {safeMood === 'streak' && <span className="bt-comp-aura" aria-hidden="true" />}
      <CompanionSvg id={companion.id} mood={safeMood} size={size} />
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
