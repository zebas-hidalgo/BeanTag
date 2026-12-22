/**
 * Sensory Correction Engine for BeanTag V4.0 (Barista Mode)
 * Method-aware deterministic micro-adjustments (1-variable scientific rule)
 * based on post-extraction sensory feedback (Taste, Flow, Body).
 */

import { getGrinderConfig, odeDialToContinuous, parseBaratzaSetting } from './grinders.js';

function classifyBrewMethod(method = '') {
  const m = String(method || '').toLowerCase();
  if (m.includes('espresso')) return 'espresso';
  if (/prensa|french|aeropress|clever|switch|steep/.test(m)) return 'immersion';
  return 'filter';
}

const METHOD_STEP_TABLE = {
  jmax: { espresso: 2, filter: 6, immersion: 9 },
  k_ultra: { espresso: 0.1, filter: 0.2, immersion: 0.3 },
  ode_gen2: { espresso: 1, filter: 1, immersion: 2 },
  df54: { espresso: 1, filter: 3, immersion: 4 },
  comandante: { espresso: 1, filter: 2, immersion: 3 },
  femobook: { espresso: 1, filter: 2, immersion: 3 },
  kingrinder: { espresso: 1, filter: 3, immersion: 4 },
  timemore: { espresso: 1, filter: 2, immersion: 3 },
  timemore_c3: { espresso: 1, filter: 1, immersion: 2 },
  baratza: { espresso: 1, filter: 1, immersion: 2 }
};

/**
 * Evaluates sensory feedback dimensions and produces a diagnosis and rating score.
 *
 * @param {Object} [feedback={}]
 * @param {'sour'|'balanced'|'bitter'} [feedback.taste]
 * @param {'fast'|'on_time'|'slow'} [feedback.flow]
 * @param {'thin'|'balanced'|'astringent'} [feedback.body]
 * @returns {{ diagnosis: 'sub-extracted'|'over-extracted'|'channeling'|'under-concentrated'|'balanced', rating: number, score: number, defects: number }}
 */
export function evaluateDiagnosis(feedback = {}) {
  const fb = feedback || {};
  let score = 0;
  let defects = 0;

  if (fb.taste === 'sour') {
    score -= 2;
    defects++;
  } else if (fb.taste === 'bitter') {
    score += 2;
    defects++;
  }

  if (fb.flow === 'fast') {
    score -= 1;
    defects++;
  } else if (fb.flow === 'slow') {
    score += 1;
    defects++;
  }

  if (fb.body === 'thin') {
    score -= 1;
    defects++;
  } else if (fb.body === 'astringent') {
    score += 1;
    defects++;
  }

  let diagnosis = 'balanced';
  if (
    (fb.taste === 'sour' && fb.flow === 'slow') ||
    (fb.taste === 'bitter' && fb.flow === 'fast') ||
    (fb.taste === 'sour' && fb.body === 'astringent')
  ) {
    diagnosis = 'channeling';
  } else if (fb.taste === 'balanced' && fb.body === 'thin') {
    diagnosis = 'under-concentrated';
  } else if (score < 0) {
    diagnosis = 'sub-extracted';
  } else if (score > 0) {
    diagnosis = 'over-extracted';
  } else if (defects >= 2) {
    diagnosis = 'channeling';
  }

  let rating = 5;
  if (diagnosis === 'under-concentrated') {
    rating = 4;
  } else if (diagnosis !== 'balanced') {
    rating = defects >= 2 ? 3 : 4;
  }

  return { diagnosis, rating, score, defects };
}

/**
 * Computes deterministic physical corrections for the next brew following the 1-variable rule.
 *
 * @param {string} grinderId - Active grinder ID (e.g. 'femobook', 'jmax', 'k_ultra', etc.)
 * @param {string|number} currentDialText - Current dial setting string or value
 * @param {number|string} currentTemp - Current brew water temperature in °C
 * @param {Object} [feedback={}] - Sensory feedback object
 * @param {Object} [opts={}] - Optional context ({ method })
 */
export function computeSensoryCorrection(grinderId, currentDialText, currentTemp, feedback = {}, opts = {}) {
  const fb = feedback || {};
  const { diagnosis, rating } = evaluateDiagnosis(fb);
  const methodCat = classifyBrewMethod(opts?.method);

  let rawTemp = typeof currentTemp === 'number' ? currentTemp : NaN;
  if (!Number.isFinite(rawTemp)) {
    const match = String(currentTemp || '').match(/\d+(?:\.\d+)?/);
    rawTemp = match ? Math.round(parseFloat(match[0])) : 93;
  }
  const temp = Number.isFinite(rawTemp) && rawTemp > 0 ? rawTemp : 93;

  const grinderConfig = getGrinderConfig(grinderId);
  const gId = grinderConfig ? grinderConfig.id : 'jmax';
  const dialStr = String(currentDialText != null ? currentDialText : '').trim();
  const stepMagnitude = METHOD_STEP_TABLE[gId]?.[methodCat] ?? METHOD_STEP_TABLE[gId]?.filter ?? 2;

  let clickDelta = 0;
  let newGrindText = dialStr;

  switch (gId) {
    case 'jmax': {
      const clean = dialStr.replace(/^.*?J-Max:?\s*/i, '');
      const jmaxMatch = clean.match(/(\d+)\.(\d+)\.(\d+)/);
      let rot = 2, num = 4, click = 0;
      if (jmaxMatch) {
        rot = parseInt(jmaxMatch[1], 10);
        num = parseInt(jmaxMatch[2], 10);
        click = parseInt(jmaxMatch[3], 10);
      }
      const totalClicks = (rot * 90) + (num * 10) + click;
      let delta = 0;
      if (diagnosis === 'sub-extracted') delta = -stepMagnitude;
      else if (diagnosis === 'over-extracted') delta = stepMagnitude;
      const newTotalClicks = Math.max(0, Math.min(450, totalClicks + delta));
      clickDelta = newTotalClicks - totalClicks;

      const newRot = Math.floor(newTotalClicks / 90);
      const rem = newTotalClicks % 90;
      const newNum = Math.floor(rem / 10);
      const newClick = rem % 10;
      const formatted = `${newRot}.${newNum}.${newClick}`;
      newGrindText = dialStr.includes('J-Max:') ? `J-Max: ${formatted}` : formatted;
      break;
    }

    case 'k_ultra': {
      const clean = dialStr.replace(/^.*?(?:1Zpresso\s*)?K-Ultra:?\s*/i, '');
      const dialDotMatch = clean.match(/(\d+\.\d+)/);
      const clicksMatch = clean.match(/(\d+(?:\.\d+)?)\s*clics?/i);
      const intMatch = clean.match(/(\d+)/);
      let currentVal = 8.0;
      if (dialDotMatch) currentVal = parseFloat(dialDotMatch[1]);
      else if (clicksMatch) currentVal = parseFloat(clicksMatch[1]) / 10;
      else if (intMatch) {
        const n = parseInt(intMatch[1], 10);
        currentVal = n > 15 ? n / 10 : n;
      }
      const initialClicks = Math.round(currentVal * 10);
      let dialDelta = 0;
      if (diagnosis === 'sub-extracted') dialDelta = -stepMagnitude;
      else if (diagnosis === 'over-extracted') dialDelta = stepMagnitude;
      const newVal = parseFloat(Math.max(2.0, Math.min(13.0, currentVal + dialDelta)).toFixed(1));
      const newClicks = Math.round(newVal * 10);
      clickDelta = newClicks - initialClicks;

      if (dialStr.includes('clic')) {
        const prefix = dialStr.includes('1Zpresso K-Ultra:') ? '1Zpresso K-Ultra: ' : (dialStr.includes('K-Ultra:') ? 'K-Ultra: ' : '');
        newGrindText = `${prefix}${newVal.toFixed(1)} (${newClicks} clics)`;
      } else if (dialStr.includes('1Zpresso K-Ultra:')) {
        newGrindText = `1Zpresso K-Ultra: ${newVal.toFixed(1)}`;
      } else if (dialStr.includes('K-Ultra:')) {
        newGrindText = `K-Ultra: ${newVal.toFixed(1)}`;
      } else {
        newGrindText = `${newVal.toFixed(1)}`;
      }
      break;
    }

    case 'ode_gen2': {
      const clean = dialStr.replace(/^.*?(?:(?:Fellow\s*)?Ode(?:\s*Gen\s*2)?:?\s*(?:Ajuste\s*)?|Ajuste\s*)/i, '');
      const odeMatch = clean.match(/(\d+(?:\.\d+)?)/);
      const rawVal = odeMatch ? parseFloat(odeMatch[1]) : 4.2;
      const cont = odeDialToContinuous(rawVal);
      const initialIdx = Math.max(0, Math.min(30, Math.round((cont - 1) * 3)));

      let deltaClicks = 0;
      if (diagnosis === 'sub-extracted') deltaClicks = -stepMagnitude;
      else if (diagnosis === 'over-extracted') deltaClicks = stepMagnitude;
      const newIdx = Math.max(0, Math.min(30, initialIdx + deltaClicks));
      clickDelta = newIdx - initialIdx;
      const formattedVal = `${Math.floor(newIdx / 3) + 1}.${newIdx % 3}`;

      if (dialStr.includes('Fellow Ode Gen 2: Ajuste')) newGrindText = `Fellow Ode Gen 2: Ajuste ${formattedVal}`;
      else if (dialStr.includes('Fellow Ode Gen 2:')) newGrindText = `Fellow Ode Gen 2: ${formattedVal}`;
      else if (dialStr.includes('Ode Gen 2: Ajuste')) newGrindText = `Ode Gen 2: Ajuste ${formattedVal}`;
      else if (dialStr.includes('Ode Gen 2:')) newGrindText = `Ode Gen 2: ${formattedVal}`;
      else if (dialStr.includes('Ajuste')) newGrindText = `Ajuste ${formattedVal}`;
      else newGrindText = formattedVal;
      break;
    }

    case 'df54': {
      const clean = dialStr.replace(/^.*?DF\s*-?\s*54:?\s*(?:Dial\s*)?|^Dial\s*/i, '');
      const dfMatch = clean.match(/(\d+(?:\.\d+)?)/);
      const currentDial = dfMatch ? Math.round(parseFloat(dfMatch[1])) : 55;
      let deltaDial = 0;
      if (diagnosis === 'sub-extracted') deltaDial = -stepMagnitude;
      else if (diagnosis === 'over-extracted') deltaDial = stepMagnitude;
      const newDial = Math.max(5, Math.min(90, currentDial + deltaDial));
      clickDelta = newDial - currentDial;

      if (/DF\s*-?\s*54:\s*Dial/i.test(dialStr)) newGrindText = `DF54: Dial ${newDial}`;
      else if (/DF\s*-?\s*54:/i.test(dialStr)) newGrindText = `DF54: ${newDial}`;
      else if (/Dial/i.test(dialStr)) newGrindText = `Dial ${newDial}`;
      else newGrindText = `${newDial}`;
      break;
    }

    case 'comandante': {
      const clean = dialStr.replace(/^.*?Comandante(?:\s*C40)?:?\s*/i, '');
      const comMatch = clean.match(/(\d+)/);
      const currentClicks = comMatch ? parseInt(comMatch[1], 10) : 23;
      let deltaClicks = 0;
      if (diagnosis === 'sub-extracted') deltaClicks = -stepMagnitude;
      else if (diagnosis === 'over-extracted') deltaClicks = stepMagnitude;
      const newClicks = Math.max(6, Math.min(45, currentClicks + deltaClicks));
      clickDelta = newClicks - currentClicks;

      if (dialStr.includes('Comandante C40:')) newGrindText = `Comandante C40: ${newClicks} clics`;
      else if (dialStr.includes('Comandante:')) newGrindText = `Comandante: ${newClicks} clics`;
      else if (dialStr.includes('clic')) newGrindText = `${newClicks} clics`;
      else newGrindText = `${newClicks}`;
      break;
    }

    case 'femobook': {
      const clean = dialStr.replace(/^.*?Femobook(?:\s*A2)?:?\s*/i, '');
      const femoMatch = clean.match(/(\d+)\s*clic/i) || clean.match(/(\d+)/);
      const currentClicks = femoMatch ? parseInt(femoMatch[1], 10) : 68;
      let deltaClicks = 0;
      if (diagnosis === 'sub-extracted') deltaClicks = -stepMagnitude;
      else if (diagnosis === 'over-extracted') deltaClicks = stepMagnitude;
      const newClicks = Math.max(4, Math.min(120, currentClicks + deltaClicks));
      clickDelta = newClicks - currentClicks;

      const rotStr = (Math.round((newClicks / 40) * 10) / 10).toFixed(1);
      const prefix = dialStr.includes('Femobook A2:') ? 'Femobook A2: ' : (dialStr.includes('Femobook:') ? 'Femobook: ' : '');

      if (dialStr.includes('Rot') || dialStr.includes('~')) newGrindText = `${prefix}${newClicks} clics (~${rotStr} Rot.)`;
      else if (dialStr.includes('clic')) newGrindText = `${prefix}${newClicks} clics`;
      else newGrindText = `${newClicks}`;
      break;
    }

    case 'kingrinder': {
      const clean = dialStr.replace(/^.*?Kingrinder(?:\s*K6)?:?\s*/i, '');
      const kingMatch = clean.match(/(\d+)\s*clic/i) || clean.match(/(\d+)/);
      const currentClicks = kingMatch ? parseInt(kingMatch[1], 10) : 92;
      let deltaClicks = 0;
      if (diagnosis === 'sub-extracted') deltaClicks = -stepMagnitude;
      else if (diagnosis === 'over-extracted') deltaClicks = stepMagnitude;
      const newClicks = Math.max(12, Math.min(180, currentClicks + deltaClicks));
      clickDelta = newClicks - currentClicks;

      const prefix = dialStr.includes('Kingrinder K6:') ? 'Kingrinder K6: ' : (dialStr.includes('Kingrinder:') ? 'Kingrinder: ' : '');

      if (dialStr.includes('~')) {
        const rot = Math.floor(newClicks / 60);
        const sub = String(newClicks % 60).padStart(2, '0');
        newGrindText = `${prefix}${newClicks} clics (~${rot}.${sub})`;
      } else if (dialStr.includes('clic')) {
        newGrindText = `${prefix}${newClicks} clics`;
      } else {
        newGrindText = `${newClicks}`;
      }
      break;
    }

    case 'timemore': {
      const clean = dialStr.replace(/^.*?Timemore(?:\s*C[23])?:?\s*/i, '');
      const timeMatch = clean.match(/(\d+)/);
      const currentClicks = timeMatch ? parseInt(timeMatch[1], 10) : 17;
      let deltaClicks = 0;
      if (diagnosis === 'sub-extracted') deltaClicks = -stepMagnitude;
      else if (diagnosis === 'over-extracted') deltaClicks = stepMagnitude;
      const newClicks = Math.max(6, Math.min(36, currentClicks + deltaClicks));
      clickDelta = newClicks - currentClicks;

      const prefix = dialStr.includes('Timemore C2:') ? 'Timemore C2: ' : (dialStr.includes('Timemore C3:') ? 'Timemore C3: ' : (dialStr.includes('Timemore:') ? 'Timemore: ' : ''));
      if (prefix) newGrindText = `${prefix}${newClicks} clics`;
      else if (dialStr.includes('clic')) newGrindText = `${newClicks} clics`;
      else newGrindText = `${newClicks}`;
      break;
    }

    case 'timemore_c3': {
      const clean = dialStr.replace(/^.*?Timemore(?:\s*C3)?:?\s*/i, '');
      const c3Match = clean.match(/(\d+)/);
      const currentClicks = c3Match ? parseInt(c3Match[1], 10) : 15;
      let deltaClicks = 0;
      if (diagnosis === 'sub-extracted') deltaClicks = -stepMagnitude;
      else if (diagnosis === 'over-extracted') deltaClicks = stepMagnitude;
      const newClicks = Math.max(6, Math.min(30, currentClicks + deltaClicks));
      clickDelta = newClicks - currentClicks;

      if (dialStr.includes('Timemore C3:')) newGrindText = `Timemore C3: ${newClicks} clics`;
      else if (dialStr.includes('Timemore:')) newGrindText = `Timemore: ${newClicks} clics`;
      else if (dialStr.includes('clic')) newGrindText = `${newClicks} clics`;
      else newGrindText = `${newClicks}`;
      break;
    }

    case 'baratza': {
      const parsed = parseBaratzaSetting(dialStr);
      const currentStep = parsed.step;
      let deltaStep = 0;
      if (diagnosis === 'sub-extracted') deltaStep = -stepMagnitude;
      else if (diagnosis === 'over-extracted') deltaStep = stepMagnitude;
      const maxStep = parsed.isEspMicro ? 20 : 40;
      const newStep = Math.max(1, Math.min(maxStep, currentStep + deltaStep));
      clickDelta = newStep - currentStep;

      if (parsed.isEspMicro) {
        newGrindText = dialStr.replace(/(ESP\s*Ajuste\s*)\d+/i, `$1${newStep}`);
      } else if (parsed.hasEspMacro) {
        const espMacro = Math.min(40, newStep + 10);
        newGrindText = dialStr
          .replace(/(Ajuste\s*)\d+/i, `$1${newStep}`)
          .replace(/(\(\s*ESP\s*:\s*)\d+(\s*\))/i, `$1${espMacro}$2`);
      } else if (dialStr.includes('Baratza Encore: Ajuste')) {
        newGrindText = `Baratza Encore: Ajuste ${newStep}`;
      } else if (dialStr.includes('Baratza: Ajuste')) {
        newGrindText = `Baratza: Ajuste ${newStep}`;
      } else if (dialStr.includes('Baratza:')) {
        newGrindText = `Baratza: ${newStep}`;
      } else if (dialStr.includes('Ajuste')) {
        newGrindText = `Ajuste ${newStep}`;
      } else {
        newGrindText = `${newStep}`;
      }
      break;
    }

    default: {
      newGrindText = dialStr;
      clickDelta = 0;
      break;
    }
  }

  // Scientific 1-variable rule: adjust grind first; adjust temperature only if grind hit its physical boundary
  let tempDelta = 0;
  let explanation = '';

  if (diagnosis === 'sub-extracted') {
    if (clickDelta !== 0) {
      tempDelta = 0;
      explanation = 'El agua atravesó el lecho sin disolver suficientes azúcares. Cerramos solo la molienda manteniendo la temperatura estable (regla de 1 variable) para ganar dulzor limpio.';
    } else {
      tempDelta = 1;
      explanation = 'La molienda ya está en el límite fino de tu molino. Subimos temperatura (+1°C) para incrementar extracción y cuerpo.';
    }
  } else if (diagnosis === 'over-extracted') {
    if (clickDelta !== 0) {
      tempDelta = 0;
      explanation = 'Exceso de resistencia o extracción tardía generó amargor seco. Abrimos solo la molienda manteniendo la temperatura estable (regla de 1 variable) para recuperar limpieza.';
    } else {
      tempDelta = -1;
      explanation = 'La molienda ya está en su límite más grueso. Bajamos temperatura (-1°C) para suavizar taninos y amargor.';
    }
  } else if (diagnosis === 'under-concentrated') {
    tempDelta = 0;
    explanation = 'Extracción bien balanceada pero ligera en cuerpo. Mantén molienda y temperatura; cierra ligeramente el ratio (ej. 1:16 → 1:15) en la próxima taza.';
  } else if (diagnosis === 'channeling') {
    tempDelta = 0;
    explanation = 'Señales mixtas (acidez con flujo lento o amargor con flujo rápido) indican canalización. Mantén molienda y temperatura; enfócate en WDT uniforme y vertido laminar suave.';
  } else {
    tempDelta = 0;
    explanation = '¡Extracción impecable! Esta receta ha alcanzado el equilibrio óptimo de dulzor, acidez y claridad para este lote.';
  }

  const MIN_TEMP = 70;
  const MAX_TEMP = 100;
  const newTemp = tempDelta === 0 ? temp : Math.max(MIN_TEMP, Math.min(MAX_TEMP, temp + tempDelta));
  const effectiveTempDelta = newTemp - temp;

  return {
    newGrindText,
    newTemp,
    clickDelta,
    tempDelta: effectiveTempDelta,
    diagnosis,
    rating,
    explanation
  };
}
