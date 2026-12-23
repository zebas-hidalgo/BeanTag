import React, { useCallback, useEffect, useRef, useState } from 'react';
import TagoCompanion from '../TagoCompanion';
import { getActiveCompanionId } from '../../utils/companions';
import { CELEBRATIONS } from '../../utils/guideCompanion';
import '../../styles/celebration.css';

const SHOW_MS = 3600;
const LEAVE_MS = 260;
const MIN_MS = 500; // a double tap on "Terminar" must not skip it

const CREAM = '#FBF6EC';
const AQUA = '#85CED1';
const CLAY = '#E2806A';

// One small drawing per scene, on a 24×24 box
const SHAPES = {
  steam: <path d="M13 22c-6-4 4-7 0-11S9 5 13 2" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />,
  petals: <path d="M12 22C4 16 4 7 12 2c8 5 8 14 0 20Z" fill="currentColor" />,
  beans: (
    <>
      <ellipse cx="12" cy="12" rx="7" ry="10" fill="currentColor" />
      <path d="M12 3c-4 6 4 12 0 18" fill="none" stroke="#8A4F24" strokeWidth="1.8" strokeLinecap="round" />
    </>
  ),
  dial: <path d="M12 3v18" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />,
  cherries: (
    <>
      <circle cx="12" cy="15" r="7.5" fill="currentColor" />
      <path d="M12 8c0-3 2-5 5-6" fill="none" stroke={AQUA} strokeWidth="2.2" strokeLinecap="round" />
    </>
  ),
  feathers: (
    <>
      <path d="M12 2c7 6 7 13 0 19-7-6-7-13 0-19Z" fill="currentColor" />
      <path d="M12 7v16" stroke="#2B414D" strokeWidth="1.4" strokeLinecap="round" />
    </>
  )
};
const COUNT = { steam: 10, petals: 26, beans: 24, dial: 25, cherries: 16, feathers: 12 };

// Two unrelated ratios, one for place and one for time: looks scattered, never clumps, and is the same every time
function pieces(scene) {
  const total = COUNT[scene];
  return Array.from({ length: total }, (_, i) => {
    const spread = (i * 0.618034) % 1;
    const other = (i * 0.754878 + 0.2) % 1;
    // The dial opens at the bottom and the steam keeps to the sides: the text stays clear
    const angle = scene === 'dial' ? -120 + (240 / (total - 1)) * i : -90 + (spread - 0.5) * 150;
    const reach = 26 + other * 22;
    const x = scene === 'steam' ? (i % 2 ? 80 : 2) + spread * 13 : spread * 96;
    return {
      size: scene === 'dial' ? (i % 6 === 0 ? 34 : 20) : 24 + Math.round(other * 20),
      color: [CREAM, AQUA, CLAY][i % 3],
      vars: {
        '--x': `${x.toFixed(1)}%`,
        '--angle': `${angle.toFixed(1)}deg`,
        '--dx': `${(Math.cos((angle * Math.PI) / 180) * reach).toFixed(1)}vmin`,
        '--dy': `${(Math.sin((angle * Math.PI) / 180) * reach * 1.7).toFixed(1)}vmin`,
        '--turn': `${Math.round((other - 0.5) * 540)}deg`,
        '--wait': scene === 'dial' ? `${i * 38}ms` : `${Math.round(other * (scene === 'beans' ? 160 : 1100))}ms`,
        '--pace': (0.85 + spread * 0.4).toFixed(2)
      }
    };
  });
}

/** Full-screen close to a finished brew. Leaves on its own; a tap anywhere skips it. */
export default function BrewCelebration({ detail, onDone }) {
  const [id] = useState(getActiveCompanionId);
  const [leaving, setLeaving] = useState(false);
  const openedAt = useRef(performance.now());
  const buttonRef = useRef(null);
  const { title, ground, scene } = CELEBRATIONS[id];

  const leave = useCallback(() => {
    if (performance.now() - openedAt.current >= MIN_MS) setLeaving(true);
  }, []);

  useEffect(() => {
    buttonRef.current?.focus({ preventScroll: true });
    const timer = setTimeout(() => setLeaving(true), SHOW_MS);
    // Escape skips the scene; it must not reach the guide, which would close without the rating
    const onKey = (e) => {
      if (e.key !== 'Escape') return;
      e.stopImmediatePropagation();
      leave();
    };
    window.addEventListener('keydown', onKey, true);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('keydown', onKey, true);
    };
  }, [leave]);

  useEffect(() => {
    if (!leaving) return undefined;
    const timer = setTimeout(onDone, LEAVE_MS);
    return () => clearTimeout(timer);
  }, [leaving, onDone]);

  const confetti = (
    <div className="bt-fest-pieces" aria-hidden="true">
      {pieces(scene).map(({ size, color, vars }, i) => (
        <span key={i} className="bt-fest-piece" style={{ ...vars, width: size, height: size, color }}>
          <svg viewBox="0 0 24 24" width={size} height={size}>{SHAPES[scene]}</svg>
        </span>
      ))}
    </div>
  );

  return (
    <div className={`bt-fest is-${scene}${leaving ? ' is-leaving' : ''}`} style={{ '--ground': ground }} onClick={leave}>
      <span className="bt-fest-ground" aria-hidden="true" />
      {scene !== 'dial' && confetti}
      <div className="bt-fest-stage">
        <span className="bt-fest-disc" aria-hidden="true" />
        {scene === 'dial' && confetti}
        <TagoCompanion companionId={id} mood="celebrate" size={260} />
      </div>
      <div className="bt-fest-text" role="status">
        <p className="bt-fest-title">{title}</p>
        <p className="bt-fest-detail">{detail}</p>
      </div>
      <button ref={buttonRef} type="button" className="bt-fest-next">¿Cómo quedó?</button>
    </div>
  );
}
