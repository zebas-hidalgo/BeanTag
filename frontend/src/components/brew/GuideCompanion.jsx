import React, { memo } from 'react';
import CompanionSays from './CompanionSays';
import { getActiveCompanionId } from '../../utils/companions';
import { GUIDE_MOODS, getGuideLine } from '../../utils/guideCompanion';

/** The chosen companion brewing along. Memoized: the clock ticks far more often than the moment changes. */
function GuideCompanion({ act, small = false }) {
  return <CompanionSays line={getGuideLine(getActiveCompanionId(), act)} mood={GUIDE_MOODS[act]} variant={small ? 'small' : ''} />;
}

export default memo(GuideCompanion);
