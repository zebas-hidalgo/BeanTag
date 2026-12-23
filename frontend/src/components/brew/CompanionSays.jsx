import React from 'react';
import TagoCompanion from '../TagoCompanion';

/** The chosen companion, large, with what it says beside it. */
export default function CompanionSays({ line, mood, variant = '' }) {
  return (
    <div className={`bt-guide-companion${variant ? ` is-${variant}` : ''}`}>
      <p className="bt-guide-say"><span key={line}>{line}</span></p>
      <TagoCompanion mood={mood} size={188} />
    </div>
  );
}
