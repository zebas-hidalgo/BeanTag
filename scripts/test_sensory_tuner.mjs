import assert from 'assert';
import { computeSensoryCorrection } from '../frontend/src/utils/sensoryTuner.js';

console.log('🧪 Running Sensory Correction Engine V4.0 Unit Tests...\n');

// 1. Sub-extraction feedback on Femobook A2 (1-variable rule: grind moves, temp holds)
console.log('Test 1: Sub-extraction feedback on Femobook A2 (1-variable rule)');
const subRes = computeSensoryCorrection(
  'femobook',
  '68 clics (~1.7 Rot.)',
  93,
  { taste: 'sour', flow: 'fast', body: 'thin' },
  { method: 'V60 (Filtrado)' }
);

assert.strictEqual(subRes.diagnosis, 'sub-extracted', 'Diagnosis should be sub-extracted');
assert.strictEqual(subRes.rating, 3, 'Rating should be 3 for sub-extraction with multiple defects');
assert.strictEqual(subRes.clickDelta, -2, 'Should recommend closing grind by 2 clicks (-2)');
assert.strictEqual(subRes.newGrindText, '66 clics (~1.7 Rot.)', 'Should format new grind as 66 clics (~1.7 Rot.)');
assert.strictEqual(subRes.tempDelta, 0, '1-variable rule: temperature holds when grind adjusts');
assert.strictEqual(subRes.newTemp, 93, 'Temperature stays at 93°C');
assert.ok(subRes.explanation && subRes.explanation.length > 10, 'Should include explanation');
console.log('✅ Passed Test 1: Sub-extraction 1-variable correction verified.\n');

// 2. Over-extraction feedback on Femobook A2
console.log('Test 2: Over-extraction feedback on Femobook A2');
const overRes = computeSensoryCorrection(
  'femobook',
  '68 clics (~1.7 Rot.)',
  93,
  { taste: 'bitter', flow: 'slow', body: 'astringent' },
  { method: 'V60 (Filtrado)' }
);

assert.strictEqual(overRes.diagnosis, 'over-extracted', 'Diagnosis should be over-extracted');
assert.strictEqual(overRes.rating, 3, 'Rating should be 3 for over-extraction');
assert.strictEqual(overRes.clickDelta, 2, 'Should recommend opening grind by 2 clicks (+2)');
assert.strictEqual(overRes.newGrindText, '70 clics (~1.8 Rot.)', 'Should format new grind as 70 clics (~1.8 Rot.)');
assert.strictEqual(overRes.tempDelta, 0, '1-variable rule: temperature holds when grind adjusts');
assert.strictEqual(overRes.newTemp, 93, 'Temperature stays at 93°C');
console.log('✅ Passed Test 2: Over-extraction 1-variable correction verified.\n');

// 3. Perfect extraction feedback
console.log('Test 3: Perfect extraction feedback');
const perfectRes = computeSensoryCorrection(
  'femobook',
  '68 clics (~1.7 Rot.)',
  93,
  { taste: 'balanced', flow: 'on_time', body: 'balanced' }
);

assert.strictEqual(perfectRes.diagnosis, 'balanced', 'Diagnosis should be balanced');
assert.strictEqual(perfectRes.rating, 5, 'Rating should be 5 for balanced extraction');
assert.strictEqual(perfectRes.clickDelta, 0, 'Click delta should be 0');
assert.strictEqual(perfectRes.tempDelta, 0, 'Temp delta should be 0');
assert.strictEqual(perfectRes.newGrindText, '68 clics (~1.7 Rot.)', 'Grind should remain unchanged');
assert.strictEqual(perfectRes.newTemp, 93, 'Temperature should remain 93°C');
console.log('✅ Passed Test 3: Perfect extraction recommendation correct.\n');

// 4. Verification across all 10 grinders + method-aware steps
console.log('Test 4: Verification across all 10 grinders (Filter vs Espresso vs Immersion)');

const femoBitter = computeSensoryCorrection('femobook', '68 clics (~1.7 Rot.)', 93, { taste: 'bitter' });
assert.strictEqual(femoBitter.newGrindText, '70 clics (~1.8 Rot.)');
assert.strictEqual(femoBitter.clickDelta, 2);
const femoSour = computeSensoryCorrection('femobook', '68 clics (~1.7 Rot.)', 93, { taste: 'sour' });
assert.strictEqual(femoSour.newGrindText, '66 clics (~1.7 Rot.)');
assert.strictEqual(femoSour.clickDelta, -2);
console.log('  ✓ femobook: 68 -> 70 (bitter), 68 -> 66 (sour)');

// J-Max filter (±6 clicks = ~53 µm) vs J-Max espresso (±2 clicks = ~18 µm)
const jmaxBitterFilter = computeSensoryCorrection('jmax', '2.4.2', 93, { taste: 'bitter' }, { method: 'V60 (Filtrado)' });
assert.strictEqual(jmaxBitterFilter.clickDelta, 6);
assert.strictEqual(jmaxBitterFilter.newGrindText, '2.4.8');
const jmaxSourEspresso = computeSensoryCorrection('jmax', '1.3.5', 92, { taste: 'sour' }, { method: 'Espresso' });
assert.strictEqual(jmaxSourEspresso.clickDelta, -2);
assert.strictEqual(jmaxSourEspresso.newGrindText, '1.3.3');
console.log('  ✓ jmax: 2.4.2 -> 2.4.8 (filter +6), 1.3.5 -> 1.3.3 (espresso -2)');

// K-Ultra filter (±0.2) vs espresso (±0.1)
const kUltraBitter = computeSensoryCorrection('k_ultra', '8.0', 93, { taste: 'bitter' });
assert.strictEqual(kUltraBitter.newGrindText, '8.2');
assert.strictEqual(kUltraBitter.clickDelta, 2);
const kUltraEsp = computeSensoryCorrection('k_ultra', '3.0', 92, { taste: 'sour' }, { method: 'Espresso' });
assert.strictEqual(kUltraEsp.newGrindText, '2.9');
assert.strictEqual(kUltraEsp.clickDelta, -1);
console.log('  ✓ k_ultra: 8.0 -> 8.2 (filter), 3.0 -> 2.9 (espresso)');

// Ode Gen 2
const odeBitter = computeSensoryCorrection('ode_gen2', '4.2', 93, { taste: 'bitter' });
assert.strictEqual(odeBitter.newGrindText, '5.0');
assert.strictEqual(odeBitter.clickDelta, 1);
const odeSour = computeSensoryCorrection('ode_gen2', '4.2', 93, { taste: 'sour' });
assert.strictEqual(odeSour.newGrindText, '4.1');
assert.strictEqual(odeSour.clickDelta, -1);
console.log('  ✓ ode_gen2: 4.2 -> 5.0 (bitter), 4.2 -> 4.1 (sour)');

// DF54 (filter ±3, espresso ±1, immersion ±4)
const df54Bitter = computeSensoryCorrection('df54', 'DF54: Dial 55', 93, { taste: 'bitter' });
assert.strictEqual(df54Bitter.newGrindText, 'DF54: Dial 58');
assert.strictEqual(df54Bitter.clickDelta, 3);
const df54Sour = computeSensoryCorrection('df54', 'DF54: Dial 55', 93, { taste: 'sour' });
assert.strictEqual(df54Sour.newGrindText, 'DF54: Dial 52');
assert.strictEqual(df54Sour.clickDelta, -3);
const df54Esp = computeSensoryCorrection('df54', 'DF54: Dial 15', 92, { taste: 'sour' }, { method: 'Espresso' });
assert.strictEqual(df54Esp.newGrindText, 'DF54: Dial 14');
assert.strictEqual(df54Esp.clickDelta, -1);
const df54Imm = computeSensoryCorrection('df54', 'DF54: Dial 70', 93, { taste: 'bitter' }, { method: 'Prensa Francesa' });
assert.strictEqual(df54Imm.newGrindText, 'DF54: Dial 74');
assert.strictEqual(df54Imm.clickDelta, 4);
console.log('  ✓ df54: 55 -> 58 (filter +3), 55 -> 52 (filter -3), 15 -> 14 (espresso -1), 70 -> 74 (immersion +4)');

// Comandante
const comBitter = computeSensoryCorrection('comandante', '23 clics', 93, { taste: 'bitter' });
assert.strictEqual(comBitter.newGrindText, '25 clics');
assert.strictEqual(comBitter.clickDelta, 2);
const comSour = computeSensoryCorrection('comandante', '23 clics', 93, { taste: 'sour' });
assert.strictEqual(comSour.newGrindText, '21 clics');
assert.strictEqual(comSour.clickDelta, -2);
console.log('  ✓ comandante: 23 clics -> 25 clics (bitter), 23 clics -> 21 clics (sour)');

// Kingrinder (filter step ±3)
const kingBitter = computeSensoryCorrection('kingrinder', '92 clics', 93, { taste: 'bitter' });
assert.strictEqual(kingBitter.newGrindText, '95 clics');
assert.strictEqual(kingBitter.clickDelta, 3);
console.log('  ✓ kingrinder: 92 clics -> 95 clics (filter +3)');

// Timemore C2
const timeBitter = computeSensoryCorrection('timemore', '17 clics', 93, { taste: 'bitter' });
assert.strictEqual(timeBitter.newGrindText, '19 clics');
assert.strictEqual(timeBitter.clickDelta, 2);
const timeC2Formatted = computeSensoryCorrection('timemore', 'Timemore C2: 17 clics', 93, { taste: 'bitter' });
assert.strictEqual(timeC2Formatted.newGrindText, 'Timemore C2: 19 clics');
assert.strictEqual(timeC2Formatted.clickDelta, 2);
console.log('  ✓ timemore (C2): 17 clics -> 19 clics');

// Timemore C3 (filter ±1, espresso ±1, immersion ±2)
const timeC3Bitter = computeSensoryCorrection('timemore_c3', 'Timemore C3: 15 clics', 93, { taste: 'bitter' });
assert.strictEqual(timeC3Bitter.newGrindText, 'Timemore C3: 16 clics');
assert.strictEqual(timeC3Bitter.clickDelta, 1);
const timeC3Sour = computeSensoryCorrection('timemore_c3', 'Timemore C3: 15 clics', 93, { taste: 'sour' });
assert.strictEqual(timeC3Sour.newGrindText, 'Timemore C3: 14 clics');
assert.strictEqual(timeC3Sour.clickDelta, -1);
const timeC3Esp = computeSensoryCorrection('timemore_c3', 'Timemore C3: 9 clics', 92, { taste: 'sour' }, { method: 'Espresso' });
assert.strictEqual(timeC3Esp.newGrindText, 'Timemore C3: 8 clics');
assert.strictEqual(timeC3Esp.clickDelta, -1);
const timeC3Imm = computeSensoryCorrection('timemore_c3', 'Timemore C3: 20 clics', 93, { taste: 'bitter' }, { method: 'Prensa Francesa' });
assert.strictEqual(timeC3Imm.newGrindText, 'Timemore C3: 22 clics');
assert.strictEqual(timeC3Imm.clickDelta, 2);
console.log('  ✓ timemore_c3: 15 -> 16 (filter +1), 15 -> 14 (filter -1), 9 -> 8 (espresso -1), 20 -> 22 (immersion +2)');

// Baratza
const barBitter = computeSensoryCorrection('baratza', '15', 93, { taste: 'bitter' });
assert.strictEqual(barBitter.newGrindText, '16');
assert.strictEqual(barBitter.clickDelta, 1);
console.log('  ✓ baratza: 15 -> 16');

// Formatted strings preserved
const jmaxFormatted = computeSensoryCorrection('jmax', 'J-Max: 2.4.2', 93, { taste: 'bitter' });
assert.strictEqual(jmaxFormatted.newGrindText, 'J-Max: 2.4.8');
const femoFormatted = computeSensoryCorrection('femobook', 'Femobook A2: 68 clics (~1.7 Rot.)', 93, { taste: 'sour' });
assert.strictEqual(femoFormatted.newGrindText, 'Femobook A2: 66 clics (~1.7 Rot.)');
const odeFormatted = computeSensoryCorrection('ode_gen2', 'Fellow Ode Gen 2: Ajuste 4.2', 93, { taste: 'bitter' });
assert.strictEqual(odeFormatted.newGrindText, 'Fellow Ode Gen 2: Ajuste 5.0');
const baratzaFormatted = computeSensoryCorrection('baratza', 'Baratza: Ajuste 15', 93, { taste: 'sour' });
assert.strictEqual(baratzaFormatted.newGrindText, 'Baratza: Ajuste 14');
console.log('✅ Passed Test 4: All 10 grinders & method steps calibrated.\n');

// 5. Boundary clamping, channeling (both directions), under-concentrated, safe guards
console.log('Test 5: Boundary fallback temp, bitter+fast channeling, balanced+thin ratio guidance');

// Comandante at min boundary (6 clicks on sour) -> clickDelta === 0 -> falls back to +1°C temp!
const minComandante = computeSensoryCorrection('comandante', '6 clics', 93, { taste: 'sour' });
assert.strictEqual(minComandante.newGrindText, '6 clics');
assert.strictEqual(minComandante.clickDelta, 0);
assert.strictEqual(minComandante.tempDelta, 1, 'When grind is at min limit, temp steps +1°C');
assert.strictEqual(minComandante.newTemp, 94);

// Temp clamped at MAX_TEMP = 100
const maxTempRes = computeSensoryCorrection('comandante', '6 clics', 100, { taste: 'sour' });
assert.strictEqual(maxTempRes.newTemp, 100);
assert.strictEqual(maxTempRes.tempDelta, 0);

// Mixed signals (sour + slow AND bitter + fast) diagnose channeling
const ch1 = computeSensoryCorrection('femobook', '68 clics (~1.7 Rot.)', 93, { taste: 'sour', flow: 'slow', body: 'thin' });
assert.strictEqual(ch1.diagnosis, 'channeling');
assert.strictEqual(ch1.clickDelta, 0);
assert.strictEqual(ch1.tempDelta, 0);

const ch2 = computeSensoryCorrection('femobook', '68 clics (~1.7 Rot.)', 93, { taste: 'bitter', flow: 'fast', body: 'balanced' });
assert.strictEqual(ch2.diagnosis, 'channeling');
assert.strictEqual(ch2.clickDelta, 0);
assert.strictEqual(ch2.tempDelta, 0);

// balanced + thin -> under-concentrated (ratio advice, no grind/temp shift)
const thinRes = computeSensoryCorrection('femobook', '68 clics (~1.7 Rot.)', 93, { taste: 'balanced', flow: 'on_time', body: 'thin' });
assert.strictEqual(thinRes.diagnosis, 'under-concentrated');
assert.strictEqual(thinRes.rating, 4);
assert.strictEqual(thinRes.clickDelta, 0);
assert.strictEqual(thinRes.tempDelta, 0);
assert.ok(/ratio/i.test(thinRes.explanation));

// Decimal temp & null guard
const decimalTempRes = computeSensoryCorrection('femobook', '68 clics (~1.7 Rot.)', '93.5°C', { taste: 'balanced' });
assert.strictEqual(decimalTempRes.newTemp, 94);
const nullFbRes = computeSensoryCorrection('femobook', '68 clics (~1.7 Rot.)', 93, null);
assert.strictEqual(nullFbRes.diagnosis, 'balanced');
assert.strictEqual(nullFbRes.rating, 5);

console.log('✅ Passed Test 5: V4 sensory tuner rules verified.\n');
console.log('🎉 ALL SENSORY TUNER V4 TESTS PASSED SUCCESSFULLY!');
