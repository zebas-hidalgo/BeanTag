import React, { memo } from 'react';
import TagoCompanion from '../TagoCompanion';
import { getActiveCompanionId } from '../../utils/companions';
import { GUIDE_MOODS, getGuideLine } from '../../utils/guideCompanion';

/** The chosen companion brewing along. Memoized: the clock ticks far more often than the moment changes. */
function GuideCompanion({ act, small = false }) {
  const line = getGuideLine(getActiveCompanionId(), act);
  return (
    <div className={`bt-guide-companion${small ? ' is-small' : ''}`}>
      <p className="bt-guide-say"><span key={line}>{line}</span></p>
      <TagoCompanion mood={GUIDE_MOODS[act]} size={188} />
    </div>
  );
}

export default memo(GuideCompanion);
