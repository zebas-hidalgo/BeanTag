import React, { useState } from 'react';
import { Check } from 'lucide-react';
import AccessoryIcon from '../mascotas/AccessoryIcon';
import { getActiveCompanion } from '../../utils/companions';
import { ACCESSORIES, getWorn, wear } from '../../utils/companionWardrobe';

/** What this brew earned for the companion, ready to put on. */
export default function AccessoryWon({ ids, onWear }) {
  const { name } = getActiveCompanion();
  const [worn, setWorn] = useState(getWorn);
  return (
    <div className="bt-won" role="status">
      {ACCESSORIES.filter((a) => ids.includes(a.id)).map((a) => (
        <div key={a.id} className="bt-won-row">
          <AccessoryIcon name={a.id} size={52} />
          <div className="bt-won-text">
            <strong>{name} ganó: {a.name}</strong>
            <span>{a.won}</span>
          </div>
          <button
            type="button"
            className="bt-won-wear"
            aria-pressed={worn === a.id}
            onClick={() => { wear(a.id); setWorn(a.id); onWear(); }}
          >
            {worn === a.id ? <><Check size={15} aria-hidden="true" /> Puesta</> : 'Ponérsela'}
          </button>
        </div>
      ))}
    </div>
  );
}
