import React, { useState, useEffect } from 'react';
import CompanionSvg from './CompanionSvg';
import {
  COMPANION_EVENT,
  getActiveCompanionId,
  getCompanionById
} from '../utils/companions';

const VALID_MOODS = new Set(['idle', 'happy', 'thinking', 'streak', 'sleepy']);

/**
 * BeanTag Companion Component — renders the user's selected A1 Nanobanana 2D animal companion
 * (Kuro / Cat, Ren / Fox, Mochi / Shiba, Noctis / Owl, Kuma / Bear, Sora / Crow)
 * with calm, composite-only Apple-craft motion (zero mug distortion, zero sticker overlays).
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
          onError={() => setImgFailed(true)}
        />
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
