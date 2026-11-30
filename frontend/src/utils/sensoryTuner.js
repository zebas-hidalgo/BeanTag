/**
 * Sensory Correction Engine for BeanTag V3.0 (Barista Mode)
 * Deterministic micro-adjustments for grind dials and water temperature
 * based on post-extraction sensory feedback (Taste, Flow, Body).
 */

import { getGrinderConfig, odeDialToContinuous, parseBaratzaSetting } from './grinders.js';

/**
 * Evaluates sensory feedback dimensions and produces a diagnosis and rating score.
 * 
 * @param {Object} [feedback={}]
 * @param {'sour'|'balanced'|'bitter'} [feedback.taste]
 * @param {'fast'|'on_time'|'slow'} [feedback.flow]
 * @param {'thin'|'balanced'|'astringent'} [feedback.body]
 * @returns {{ diagnosis: 'sub-extracted'|'over-extracted'|'balanced', rating: number, score: number, defects: number }}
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
  if (fb.taste === 'sour' && fb.flow === 'slow') {
    diagnosis = 'channeling';
  } else if (score < 0) {
    diagnosis = 'sub-extracted';
  } else if (score > 0) {
    diagnosis = 'over-extracted';
  } else if (defects >= 2) {
    diagnosis = 'channeling';
  }

  let rating = 5;
  if (diagnosis !== 'balanced') {
    rating = defects >= 2 ? 3 : 4;
  }

  return { diagnosis, rating, score, defects };
}

/**
 * Computes deterministic physical corrections for the next brew.
 *
 * @param {string} grinderId - Active grinder ID (e.g. 'femobook', 'jmax', 'k_ultra', etc.)
 * @param {string|number} currentDialText - Current dial setting string or value
 * @param {number|string} currentTemp - Current brew water temperature in °C
 * @param {Object} [feedback={}] - Sensory feedback object
 * @returns {{
 *   newGrindText: string,
 *   newTemp: number,
 *   clickDelta: number,
 *   tempDelta: number,
 *   diagnosis: 'sub-extracted'|'over-extracted'|'balanced',
 *   rating: number,
 *   explanation: string
 * }}
 */
export function computeSensoryCorrection(grinderId, currentDialText, currentTemp, feedback = {}) {
  const fb = feedback || {};
  const { diagnosis, rating } = evaluateDiagnosis(fb);

  // Parse temperature safely with decimal support
  let rawTemp = typeof currentTemp === 'number' ? currentTemp : NaN;
  if (!Number.isFinite(rawTemp)) {
    const match = String(currentTemp || '').match(/\d+(?:\.\d+)?/);
    rawTemp = match ? Math.round(parseFloat(match[0])) : 93;
  }
  const temp = Number.isFinite(rawTemp) && rawTemp > 0 ? rawTemp : 93;

  let tempDelta = 0;
  let explanation = '';

  if (diagnosis === 'sub-extracted') {
    tempDelta = 1;
    explanation = 'El agua atravesó el lecho sin disolver suficientes azúcares y componentes dulces internos. Cerramos la molienda e incrementamos temperatura (+1°C) para mayor solubilidad y cuerpo.';
  } else if (diagnosis === 'over-extracted') {
    tempDelta = -1;
    explanation = 'El lecho acumuló excesiva resistencia hidráulica o los microfinos restringieron el flujo, extrayendo taninos y notas amargas pesadas. Abrimos la molienda y reducimos temperatura (-1°C) para restaurar fluidez y dulzor limpio.';
  } else if (diagnosis === 'channeling') {
    tempDelta = 0;
    explanation = 'Señales mixtas (acidez con flujo lento o astringencia) suelen indicar canalización. Mantén la molienda y mejora la distribución (WDT) y uniformidad del vertido.';
  } else {
    tempDelta = 0;
    explanation = '¡Extracción impecable! Esta receta ha alcanzado el equilibrio óptimo de dulzor, acidez y claridad para este lote.';
  }

  // Respect user's temperature when balanced; otherwise clamp within [70, 100]
  const MIN_TEMP = 70;
  const MAX_TEMP = 100;
  const newTemp = tempDelta === 0 ? temp : Math.max(MIN_TEMP, Math.min(MAX_TEMP, temp + tempDelta));
  const effectiveTempDelta = newTemp - temp;

  // Resolve grinder config
  const grinderConfig = getGrinderConfig(grinderId);
  const gId = grinderConfig ? grinderConfig.id : 'jmax';
  const dialStr = String(currentDialText != null ? currentDialText : '').trim();

  let clickDelta = 0;
  let newGrindText = dialStr;

  switch (gId) {
    case 'jmax': {
      // Format: rot.num.click (e.g. "2.4.2" or "J-Max: 2.4.2")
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
      if (diagnosis === 'sub-extracted') {
        delta = -10;
      } else if (diagnosis === 'over-extracted') {
        delta = 10;
      }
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
      // Format: 8.0, "K-Ultra: 8.0 (80 clics)", or "80 clics"
      const clean = dialStr.replace(/^.*?(?:1Zpresso\s*)?K-Ultra:?\s*/i, '');
      const dialDotMatch = clean.match(/(\d+\.\d+)/);
      const clicksMatch = clean.match(/(\d+(?:\.\d+)?)\s*clics?/i);
      const intMatch = clean.match(/(\d+)/);
      let currentVal = 8.0;
      if (dialDotMatch) {
        currentVal = parseFloat(dialDotMatch[1]);
      } else if (clicksMatch) {
        currentVal = parseFloat(clicksMatch[1]) / 10;
      } else if (intMatch) {
        const n = parseInt(intMatch[1], 10);
        currentVal = n > 15 ? n / 10 : n;
      }
      const initialClicks = Math.round(currentVal * 10);

      let dialDelta = 0;
      if (diagnosis === 'sub-extracted') {
        dialDelta = -0.2;
      } else if (diagnosis === 'over-extracted') {
        dialDelta = 0.2;
      }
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
      // Format: 4.2 or "Ode Gen 2: Ajuste 4.2" or "Fellow Ode Gen 2: Ajuste 4.2" (thirds .0/.1/.2, idx 0..30)
      const clean = dialStr.replace(/^.*?(?:(?:Fellow\s*)?Ode(?:\s*Gen\s*2)?:?\s*(?:Ajuste\s*)?|Ajuste\s*)/i, '');
      const odeMatch = clean.match(/(\d+(?:\.\d+)?)/);
      const rawVal = odeMatch ? parseFloat(odeMatch[1]) : 4.2;
      const cont = odeDialToContinuous(rawVal);
      const initialIdx = Math.max(0, Math.min(30, Math.round((cont - 1) * 3)));

      let deltaClicks = 0;
      if (diagnosis === 'sub-extracted') {
        deltaClicks = -1;
      } else if (diagnosis === 'over-extracted') {
        deltaClicks = 1;
      }
      const newIdx = Math.max(0, Math.min(30, initialIdx + deltaClicks));
      clickDelta = newIdx - initialIdx;
      const formattedVal = `${Math.floor(newIdx / 3) + 1}.${newIdx % 3}`;

      if (dialStr.includes('Fellow Ode Gen 2: Ajuste')) {
        newGrindText = `Fellow Ode Gen 2: Ajuste ${formattedVal}`;
      } else if (dialStr.includes('Fellow Ode Gen 2:')) {
        newGrindText = `Fellow Ode Gen 2: ${formattedVal}`;
      } else if (dialStr.includes('Ode Gen 2: Ajuste')) {
        newGrindText = `Ode Gen 2: Ajuste ${formattedVal}`;
      } else if (dialStr.includes('Ode Gen 2:')) {
        newGrindText = `Ode Gen 2: ${formattedVal}`;
      } else if (dialStr.includes('Ajuste')) {
        newGrindText = `Ajuste ${formattedVal}`;
      } else {
        newGrindText = formattedVal;
      }
      break;
    }

    case 'comandante': {
      // Format: "23 clics" or "Comandante: 23 clics" or "23"
      const clean = dialStr.replace(/^.*?Comandante(?:\s*C40)?:?\s*/i, '');
      const comMatch = clean.match(/(\d+)/);
      const currentClicks = comMatch ? parseInt(comMatch[1], 10) : 23;
      let deltaClicks = 0;
      if (diagnosis === 'sub-extracted') {
        deltaClicks = -2;
      } else if (diagnosis === 'over-extracted') {
        deltaClicks = 2;
      }
      const newClicks = Math.max(6, Math.min(45, currentClicks + deltaClicks));
      clickDelta = newClicks - currentClicks;

      if (dialStr.includes('Comandante C40:')) {
        newGrindText = `Comandante C40: ${newClicks} clics`;
      } else if (dialStr.includes('Comandante:')) {
        newGrindText = `Comandante: ${newClicks} clics`;
      } else if (dialStr.includes('clic')) {
        newGrindText = `${newClicks} clics`;
      } else {
        newGrindText = `${newClicks}`;
      }
      break;
    }

    case 'femobook': {
      // Format: "68 clics (~1.7 Rot.)" or "Femobook A2: 68 clics (~1.7 Rot.)"
      const clean = dialStr.replace(/^.*?Femobook(?:\s*A2)?:?\s*/i, '');
      const femoMatch = clean.match(/(\d+)\s*clic/i) || clean.match(/(\d+)/);
      const currentClicks = femoMatch ? parseInt(femoMatch[1], 10) : 68;
      let deltaClicks = 0;
      if (diagnosis === 'sub-extracted') {
        deltaClicks = -2;
      } else if (diagnosis === 'over-extracted') {
        deltaClicks = 2;
      }
      const newClicks = Math.max(4, Math.min(120, currentClicks + deltaClicks));
      clickDelta = newClicks - currentClicks;

      const rotStr = (Math.round((newClicks / 40) * 10) / 10).toFixed(1);
      const prefix = dialStr.includes('Femobook A2:') ? 'Femobook A2: ' : (dialStr.includes('Femobook:') ? 'Femobook: ' : '');

      if (dialStr.includes('Rot') || dialStr.includes('~')) {
        newGrindText = `${prefix}${newClicks} clics (~${rotStr} Rot.)`;
      } else if (dialStr.includes('clic')) {
        newGrindText = `${prefix}${newClicks} clics`;
      } else {
        newGrindText = `${newClicks}`;
      }
      break;
    }

    case 'kingrinder': {
      // Format: "92 clics" or "Kingrinder K6: 92 clics (~1.32)"
      const clean = dialStr.replace(/^.*?Kingrinder(?:\s*K6)?:?\s*/i, '');
      const kingMatch = clean.match(/(\d+)\s*clic/i) || clean.match(/(\d+)/);
      const currentClicks = kingMatch ? parseInt(kingMatch[1], 10) : 92;
      let deltaClicks = 0;
      if (diagnosis === 'sub-extracted') {
        deltaClicks = -2;
      } else if (diagnosis === 'over-extracted') {
        deltaClicks = 2;
      }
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
      // Format: "17 clics" or "Timemore: 17 clics"
      const clean = dialStr.replace(/^.*?Timemore(?:\s*C[23])?:?\s*/i, '');
      const timeMatch = clean.match(/(\d+)/);
      const currentClicks = timeMatch ? parseInt(timeMatch[1], 10) : 17;
      let deltaClicks = 0;
      if (diagnosis === 'sub-extracted') {
        deltaClicks = -2;
      } else if (diagnosis === 'over-extracted') {
        deltaClicks = 2;
      }
      const newClicks = Math.max(6, Math.min(36, currentClicks + deltaClicks));
      clickDelta = newClicks - currentClicks;

      const prefix = dialStr.includes('Timemore C2:') ? 'Timemore C2: ' : (dialStr.includes('Timemore C3:') ? 'Timemore C3: ' : (dialStr.includes('Timemore:') ? 'Timemore: ' : ''));
      if (prefix) {
        newGrindText = `${prefix}${newClicks} clics`;
      } else if (dialStr.includes('clic')) {
        newGrindText = `${prefix}${newClicks} clics`;
      } else {
        newGrindText = `${newClicks}`;
      }
      break;
    }

    case 'baratza': {
      // Format: "15", "Baratza: Ajuste 15", "ESP Ajuste 11", or "Ajuste 15 (ESP: 25)"
      const parsed = parseBaratzaSetting(dialStr);
      const currentStep = parsed.step;
      let deltaStep = 0;
      if (diagnosis === 'sub-extracted') {
        deltaStep = -1;
      } else if (diagnosis === 'over-extracted') {
        deltaStep = 1;
      }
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
