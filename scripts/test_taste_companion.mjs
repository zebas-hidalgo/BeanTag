// After the rating, the companion's advice must be the same as the correction shown on screen.
import assert from 'node:assert/strict';
import { getTasteReaction, TASTE_ACTIONS } from '../frontend/src/utils/tasteCompanion.js';
import { computeSensoryCorrection } from '../frontend/src/utils/sensoryTuner.js';
import { COMPANIONS } from '../frontend/src/utils/companions.js';

let failed = 0;
const test = (name, fn) => {
  try { fn(); console.log(`  ok   ${name}`); } catch (err) { failed += 1; console.log(`  FAIL ${name}\n       ${err.message}`); }
};
const react = (feedback, correction, id = 'cat') => getTasteReaction(id, feedback, correction);

test('says what the correction does, for every grinder and answer', () => {
  const dials = { jmax: '2.4.0', k_ultra: '8.0', ode_gen2: '4.2', df54: 'Dial 55', comandante: '23 clics', femobook: '68 clics', kingrinder: '92 clics', timemore: '17 clics', timemore_c3: '15 clics', baratza: 'Ajuste 15' };
  for (const [grinder, dial] of Object.entries(dials)) {
    for (const taste of ['sour', 'balanced', 'bitter']) for (const flow of ['fast', 'on_time', 'slow']) for (const body of ['thin', 'balanced', 'astringent']) {
      const fb = { taste, flow, body };
      const c = computeSensoryCorrection(grinder, dial, 93, fb, { method: 'V60' });
      const { action } = react(fb, c);
      const expected = c.clickDelta < 0 ? 'finer' : c.clickDelta > 0 ? 'coarser'
        : { 'under-concentrated': 'stronger', channeling: 'even', balanced: 'repeat' }[c.diagnosis];
      assert.equal(action, expected, `${grinder} ${JSON.stringify(fb)} ${c.diagnosis}`);
    }
  }
});
test('talks about water when the grinder is at its limit', () => {
  const sour = { taste: 'sour' };
  const finest = computeSensoryCorrection('comandante', '6 clics', 93, sour);
  assert.equal(react(sour, finest).action, 'hotter');
  const bitter = { taste: 'bitter' };
  assert.equal(react(bitter, computeSensoryCorrection('comandante', '45 clics', 93, bitter)).action, 'cooler');
});
test('gives no advice when nothing can change', () => {
  const sour = { taste: 'sour' };
  assert.equal(react(sour, computeSensoryCorrection('comandante', '6 clics', 100, sour)).action, null);
});
test('ground coffee: water and dose, never the grind', () => {
  assert.equal(react({ taste: 'sour' }, { diagnosis: 'sour' }).action, 'hotter');
  assert.equal(react({ taste: 'bitter' }, { diagnosis: 'bitter' }).action, 'cooler');
  assert.equal(react({ taste: 'balanced', body: 'thin' }, { diagnosis: 'thin' }).action, 'stronger');
  assert.equal(react({ taste: 'balanced' }, { diagnosis: 'balanced' }).action, 'repeat');
});
test('the face matches the taste', () => {
  assert.equal(react({ taste: 'sour' }, { diagnosis: 'sour' }).mood, 'sour');
  assert.equal(react({ taste: 'bitter' }, { diagnosis: 'bitter' }).mood, 'bitter');
  assert.equal(react({ taste: 'balanced' }, { diagnosis: 'balanced' }).mood, 'delight');
  assert.equal(react({ taste: 'balanced', body: 'thin' }, { diagnosis: 'thin' }).mood, 'happy');
});
test('every companion says it in its own short words', () => {
  const cases = [[{ taste: 'sour' }, { clickDelta: -1, diagnosis: 'sub-extracted' }], [{ taste: 'bitter' }, { clickDelta: 1, diagnosis: 'over-extracted' }],
    [{ taste: 'sour' }, { diagnosis: 'sour' }], [{ taste: 'bitter' }, { diagnosis: 'bitter' }], [{ taste: 'balanced' }, { diagnosis: 'thin' }],
    [{ taste: 'balanced' }, { diagnosis: 'channeling' }], [{ taste: 'balanced' }, { diagnosis: 'balanced' }]];
  assert.equal(new Set(cases.map(([fb, c]) => react(fb, c).action)).size, TASTE_ACTIONS.length);
  for (const [fb, c] of cases) {
    const lines = COMPANIONS.map(({ id }) => react(fb, c, id).line);
    lines.forEach((line) => assert.ok(line && !/undefined/.test(line) && line.length <= 72, `${line.length}: ${line}`));
    assert.equal(new Set(lines).size, COMPANIONS.length);
  }
});
test('a missing correction does not break', () => assert.ok(react({}, {}).line));

console.log(failed ? `\n${failed} failed` : '\nAll taste companion tests passed');
process.exit(failed ? 1 : 0);
