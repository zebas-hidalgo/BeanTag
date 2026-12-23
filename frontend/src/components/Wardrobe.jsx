import React, { useEffect, useState } from 'react';
import { Check } from 'lucide-react';
import AccessoryIcon from './mascotas/AccessoryIcon';
import { fetchMyRecipes } from '../utils/api';
import { ACCESSORIES, getProgress, readWardrobe, syncWardrobe, wear } from '../utils/companionWardrobe';

/** The companion's accessories in the profile: what is earned, what is missing and what it wears. */
export default function Wardrobe({ userId, companionName }) {
  const [progress, setProgress] = useState(() => getProgress());
  const [mine, setMine] = useState(readWardrobe);

  useEffect(() => {
    let alive = true;
    setMine(readWardrobe());
    setProgress(getProgress());
    if (userId) {
      fetchMyRecipes().then((list) => {
        if (!alive || !list) return;
        setProgress(syncWardrobe(list).progress);
        setMine(readWardrobe());
      });
    }
    return () => { alive = false; };
  }, [userId]);

  return (
    <div className="bt-wardrobe">
      <h5 id="bt-wardrobe-title" className="bt-wardrobe-title">Accesorios de {companionName}</h5>
      <p className="bt-section-desc" style={{ margin: 0 }}>
        {userId
          ? 'Se ganan descubriendo cafés. Toca uno para ponérselo o quitárselo.'
          : 'Se ganan descubriendo cafés. Inicia sesión para que cuenten los tuyos.'}
      </p>
      <div className="bt-wardrobe-list" role="group" aria-labelledby="bt-wardrobe-title">
        {ACCESSORIES.map((a) => {
          const owned = mine.owned.includes(a.id);
          const worn = mine.worn === a.id;
          const { have, goal } = progress[a.id];
          return (
            <button
              key={a.id}
              type="button"
              className={`bt-wardrobe-item${worn ? ' is-worn' : ''}${owned ? '' : ' is-locked'}`}
              aria-pressed={owned ? worn : undefined}
              disabled={!owned}
              onClick={() => { wear(worn ? null : a.id); setMine(readWardrobe()); }}
            >
              <AccessoryIcon name={a.id} size={48} />
              <strong>{a.name}</strong>
              <span>{owned ? (worn ? <><Check size={13} aria-hidden="true" /> Puesta</> : 'Ponérsela') : a.how}</span>
              {!owned && userId && <small>{have} de {goal}</small>}
            </button>
          );
        })}
      </div>
    </div>
  );
}
