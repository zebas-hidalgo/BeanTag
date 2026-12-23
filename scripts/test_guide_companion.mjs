// What the companion does in the brew guide must match what the person is doing at that moment.
import assert from 'node:assert/strict';
import { getGuideAct, getGuideLine, GUIDE_MOODS, CELEBRATIONS, shouldCelebrate } from '../frontend/src/utils/guideCompanion.js';
import { COMPANIONS } from '../frontend/src/utils/companions.js';
import { parseStages } from '../frontend/src/utils/brewStages.js';

let failed = 0;
const test = (name, fn) => {
  try { fn(); console.log(`  ok   ${name}`); } catch (err) { failed += 1; console.log(`  FAIL ${name}\n       ${err.message}`); }
};

const V60 = 'V60';
const pour = { phase_type: 'pour', water_g: 60, duration: 40 };
const running = { started: true, isActive: true, isPouring: true, stage: pour, remaining: 30, method: V60 };
const act = (over) => getGuideAct({ ...running, ...over });

test('invites before starting', () => assert.equal(act({ started: false, isActive: false }), 'ready'));
test('leans in while water is being poured', () => assert.equal(act({}), 'pour'));
test('waits once the pour is over', () => assert.equal(act({ isPouring: false }), 'wait'));
test('warns just before the next step', () => assert.equal(act({ isPouring: false, remaining: 4 }), 'soon'));
test('never interrupts a pour with the warning', () => assert.equal(act({ remaining: 3 }), 'pour'));
test('short steps get no warning', () => assert.equal(act({ isPouring: false, remaining: 4, stage: { ...pour, duration: 10 } }), 'wait'));
test('a held step (scale short of target) keeps pouring', () => assert.equal(act({ remaining: 0 }), 'pour'));
test('presses with the person', () => assert.equal(act({ isPouring: false, stage: { phase_type: 'press', water_g: 0, duration: 30 } }), 'press'));
test('stirring and ice are hands-on, not waiting', () => {
  for (const phase_type of ['agitation', 'ice_prep']) {
    assert.equal(act({ isPouring: false, stage: { phase_type, water_g: 0, duration: 15 } }), 'hands');
  }
});
test('espresso and drip machines pour on their own', () => {
  for (const method of ['Espresso', 'Cafetera de Goteo']) {
    assert.equal(act({ method, stage: { phase_type: 'extraction', water_g: 36, duration: 25 } }), 'wait');
  }
});
test('filling the moka base is hands-on', () => assert.equal(act({ method: 'Moka Italiana' }), 'hands'));
test('rests when paused', () => assert.equal(act({ isActive: false }), 'paused'));
test('celebrates at the end, even if the clock was stopped', () => {
  assert.equal(act({ done: true }), 'done');
  assert.equal(act({ done: true, isActive: false }), 'done');
});
test('missing stage does not break', () => assert.equal(act({ stage: undefined, isPouring: false }), 'wait'));

const ACTS = Object.keys(GUIDE_MOODS);
test('every companion has its own short line for every moment', () => {
  for (const name of ACTS) {
    const lines = COMPANIONS.map((c) => getGuideLine(c.id, name));
    lines.forEach((line, i) => assert.ok(line && line.length <= 44, `${COMPANIONS[i].name}/${name}: "${line}"`));
    assert.equal(new Set(lines).size, COMPANIONS.length, `repeated line in ${name}`);
  }
});

test('a whole recipe only produces known moments', () => {
  for (const method of ['V60', 'AeroPress', 'Prensa Francesa', 'Moka Italiana', 'Espresso', 'Hario Switch', 'Pulsar']) {
    for (const stage of parseStages({ method, dose: '15g', water: '240g' })) {
      for (const isPouring of [true, false]) {
        assert.ok(ACTS.includes(act({ method, stage, isPouring, remaining: 10 })), `${method} ${stage.label}`);
      }
    }
  }
});

test('celebrates a finished brew, not an abandoned one', () => {
  const end = { elapsed: 175, total: 180, stageIndex: 4, stageCount: 5 };
  assert.equal(shouldCelebrate(end), true);
  assert.equal(shouldCelebrate({ ...end, elapsed: 400 }), true);
  assert.equal(shouldCelebrate({ ...end, elapsed: 15 }), false);
  assert.equal(shouldCelebrate({ ...end, stageIndex: 1 }), false);
  assert.equal(shouldCelebrate({ ...end, total: 0 }), false);
});

const luminance = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
test('each celebration is its own, and its text is readable', () => {
  const all = COMPANIONS.map((c) => CELEBRATIONS[c.id]);
  for (const key of ['title', 'ground', 'scene']) assert.equal(new Set(all.map((c) => c[key])).size, COMPANIONS.length, key);
  for (const { ground } of all) {
    const ratio = (luminance('#FBF6EC') + 0.05) / (luminance(ground) + 0.05);
    assert.ok(ratio >= 4.5, `${ground}: ${ratio.toFixed(2)}`);
  }
});

console.log(failed ? `\n${failed} failed` : '\nAll guide companion tests passed');
process.exit(failed ? 1 : 0);
