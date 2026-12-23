import React, { useState, useEffect } from 'react';
import CompanionRig, { useCompanionRig } from './mascotas/CompanionRig';
import CompanionSvg from './CompanionSvg';
import {
  COMPANION_EVENT,
  getActiveCompanionId,
  getCompanionById
} from '../utils/companions';
import { getWorn, WARDROBE_EVENT } from '../utils/companionWardrobe';

const VALID_MOODS = new Set(['idle', 'happy', 'thinking', 'streak', 'sleepy', 'pouring', 'pressing', 'alert', 'celebrate', 'delight', 'sour', 'bitter', 'hello']);

/**
 * BeanTag Companion — the user's selected barista companion as a layered, animated rig.
 * The original drawing shows until the rig loads; the two match, so the change is not visible.
 */
export default function TagoCompanion({
  mood = 'idle',
  size = 64,
  companionId = null,
  className = '',
  onClick,
  label,
  wearing // an accessory to show instead of the one chosen; null for none
}) {
  const safeMood = VALID_MOODS.has(mood) ? mood : 'idle';
  const [selectedId, setSelectedId] = useState(() => getActiveCompanionId());
  const activeId = companionId || selectedId;
  const companion = getCompanionById(activeId);
  const [chosen, setChosen] = useState(getWorn);
  const [imgFailed, setImgFailed] = useState(false);
  const [tapCount, setTapCount] = useState(0);
  const rig = useCompanionRig(companion.id);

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
    const onDressed = () => setChosen(getWorn());
    window.addEventListener(WARDROBE_EVENT, onDressed);
    return () => window.removeEventListener(WARDROBE_EVENT, onDressed);
  }, []);

  useEffect(() => setImgFailed(false), [companion.id]);

  const handleTap = (e) => {
    setTapCount((n) => n + 1);
    if (typeof onClick === 'function') onClick(e);
  };

  const base = (typeof import.meta !== 'undefined' && import.meta.env?.BASE_URL) || '/beantag/';
  const spriteSrc = `${base}mascot/${companion.imageFile}`;

  const isInteractive = typeof onClick === 'function';
  const isDecorative = !isInteractive && !label;
  const imgAlt = isDecorative ? '' : (label || `${companion.name}, ${companion.species}`);

  let art;
  if (rig) {
    art = <CompanionRig id={companion.id} rig={rig} mood={safeMood} tapCount={tapCount} worn={wearing === undefined ? chosen : wearing} />;
  } else if (imgFailed) {
    art = <CompanionSvg id={companion.id} mood={safeMood} size={size} />;
  } else {
    art = (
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
    );
  }

  const visual = (
    <span key={companion.id} className="bt-comp-stage">
      {safeMood === 'streak' && <span className="bt-comp-aura" aria-hidden="true" />}
      {art}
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
