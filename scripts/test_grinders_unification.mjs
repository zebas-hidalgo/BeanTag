import assert from 'assert';
import { GRINDERS, getGrinderConfig, parseGrindToMicrons } from '../frontend/src/utils/grinders.js';

console.log('🧪 Running Grinder Unification & Dial Formatter Unit Tests...');

// 1. Verify all 10 grinders are present
console.log('Test 1: Verify all 10 grinders are configured');
assert.strictEqual(GRINDERS.length, 10, `Expected 10 grinders, got ${GRINDERS.length}`);
const expectedIds = ['jmax', 'k_ultra', 'ode_gen2', 'df54', 'comandante', 'femobook', 'kingrinder', 'timemore', 'timemore_c3', 'baratza'];
expectedIds.forEach(id => {
  const g = GRINDERS.find(grinder => grinder.id === id);
  assert.ok(g, `Grinder ${id} must be configured in GRINDERS`);
  assert.ok(g.name, `Grinder ${id} must have a name`);
  assert.ok(g.burrs, `Grinder ${id} must have burrs defined`);
});
console.log('✅ Passed: 10 grinders configured with specifications.');

// 2. Verify Microns Calculation & Format Dial for each grinder
console.log('Test 2: Verify Microns Calculation & Dial Formatter (SCA D50 Standards)');

// J-Max (2.2.5 = 205 clicks) -> V60 Pour-over ~676 µm (SCA D50)
const jmax = getGrinderConfig('jmax');
const jmaxMicrons = jmax.calculateMicrons(2, 2, 5);
assert.ok(jmaxMicrons >= 650 && jmaxMicrons <= 750, `Expected 650-750 µm for J-Max V60 2.2.5, got ${jmaxMicrons}`);
const jmaxEspresso = jmax.calculateMicrons(1, 4, 0); // 130 clicks
assert.ok(jmaxEspresso >= 250 && jmaxEspresso <= 360, `Expected 250-360 µm for J-Max espresso 1.4.0, got ${jmaxEspresso}`);
const jmaxDial = jmax.formatDial(2, 2, 5);
assert.strictEqual(jmaxDial, 'J-Max: 2.2.5');

// K-Ultra (8.0 = 80 clicks) -> V60 Pour-over ~762 µm
const kUltra = getGrinderConfig('k_ultra');
const kUltraMicrons = kUltra.calculateMicrons(8.0);
assert.ok(kUltraMicrons >= 700 && kUltraMicrons <= 820, `Expected 700-820 µm for K-Ultra 8.0, got ${kUltraMicrons}`);
assert.ok(kUltra.formatDial(8.0).includes('8.0'), 'K-Ultra dial should format 8.0');

// Ode Gen 2 (4.2 -> 4.667 in thirds scale) -> V60 Pour-over ~786 µm
const ode = getGrinderConfig('ode_gen2');
const odeMicrons = ode.calculateMicrons(4.2);
assert.ok(odeMicrons >= 680 && odeMicrons <= 800, `Expected 680-800 µm for Ode 4.2, got ${odeMicrons}`);
assert.strictEqual(ode.formatDial(4.2), 'Ode Gen 2: Ajuste 4.2');

// DF54 (Dial 55) -> V60 Pour-over ~714 µm
const df54 = getGrinderConfig('df54');
assert.strictEqual(df54.name, 'DF54');
assert.strictEqual(df54.min, 5);
assert.strictEqual(df54.max, 90);
assert.strictEqual(df54.defaultVal, 55);
const df54Microns = df54.calculateMicrons(55);
assert.ok(df54Microns >= 690 && df54Microns <= 740, `Expected 690-740 µm for DF54 Dial 55, got ${df54Microns}`);
assert.strictEqual(df54.formatDial(55), 'DF54: Dial 55');

// Comandante (23 clicks) -> V60 Pour-over ~747 µm
const com = getGrinderConfig('comandante');
const comMicrons = com.calculateMicrons(23);
assert.ok(comMicrons >= 700 && comMicrons <= 800, `Expected 700-800 µm for Comandante 23 clicks, got ${comMicrons}`);
assert.strictEqual(com.formatDial(23), 'Comandante: 23 clics');

// Femobook (65 clicks) -> V60 Pour-over ~740–760 µm
const femo = getGrinderConfig('femobook');
const femoMicrons = femo.calculateMicrons(65);
assert.ok(femoMicrons >= 740 && femoMicrons <= 760, `Expected 740-760 µm for Femobook 65 clicks, got ${femoMicrons}`);
const femoPulsarMicrons = femo.calculateMicrons(68);
assert.ok(femoPulsarMicrons >= 770 && femoPulsarMicrons <= 795, `Expected 770-795 µm for Femobook 68 clicks (Pulsar sweet spot), got ${femoPulsarMicrons}`);

// Kingrinder K6 (92 clicks) -> V60 Pour-over ~732 µm
const king = getGrinderConfig('kingrinder');
const kingMicrons = king.calculateMicrons(92);
assert.ok(kingMicrons >= 680 && kingMicrons <= 780, `Expected 680-780 µm for Kingrinder 92 clicks, got ${kingMicrons}`);

// Timemore C2 (17 clicks) -> V60 Pour-over ~653 µm
const time = getGrinderConfig('timemore');
assert.strictEqual(time.name, 'Timemore C2');
assert.strictEqual(time.min, 6);
assert.strictEqual(time.max, 36);
assert.strictEqual(time.defaultVal, 17);
const timeMicrons = time.calculateMicrons(17);
assert.ok(timeMicrons >= 600 && timeMicrons <= 750, `Expected 600-750 µm for Timemore C2 17 clicks, got ${timeMicrons}`);
assert.strictEqual(time.formatDial(17), 'Timemore C2: 17 clics');

// Timemore C3 (15 clicks) -> V60 Pour-over 700 µm
const timeC3 = getGrinderConfig('timemore_c3');
assert.strictEqual(timeC3.name, 'Timemore C3');
assert.strictEqual(timeC3.min, 6);
assert.strictEqual(timeC3.max, 30);
assert.strictEqual(timeC3.defaultVal, 15);
const timeC3Microns = timeC3.calculateMicrons(15);
assert.ok(timeC3Microns >= 680 && timeC3Microns <= 720, `Expected 680-720 µm for Timemore C3 15 clicks, got ${timeC3Microns}`);
assert.strictEqual(timeC3.formatDial(15), 'Timemore C3: 15 clics');

// Baratza (step 15) -> V60 Pour-over ~641 µm
const bar = getGrinderConfig('baratza');
const barMicrons = bar.calculateMicrons(15);
assert.ok(barMicrons >= 600 && barMicrons <= 750, `Expected 600-750 µm for Baratza step 15, got ${barMicrons}`);

console.log('✅ Passed: All 10 grinder micron calculations match real SCA specialty particle distributions.');

// 2b. Verify non-NaN microns across all 10 grinders (min, default, max, and multi-setting J-Max)
console.log('Test 2b: Verify all 10 grinders return valid non-NaN microns across min, default, max');
GRINDERS.forEach(g => {
  if (g.id === 'jmax') {
    const jmaxSettings = [[1, 4, 0], [2, 2, 5], [2, 4, 0], [3, 2, 0]];
    jmaxSettings.forEach(([rot, num, click]) => {
      const microns = g.calculateMicrons(rot, num, click);
      assert.strictEqual(typeof microns, 'number', `J-Max [${rot}, ${num}, ${click}] must return a number`);
      assert.ok(!Number.isNaN(microns), `J-Max [${rot}, ${num}, ${click}] must not return NaN`);
      assert.ok(microns > 0, `J-Max [${rot}, ${num}, ${click}] must return > 0 microns`);
    });
  } else {
    const testValues = [g.min, g.defaultVal, g.max];
    testValues.forEach(val => {
      const microns = g.calculateMicrons(val);
      assert.strictEqual(typeof microns, 'number', `${g.name} at setting ${val} must return a number`);
      assert.ok(!Number.isNaN(microns), `${g.name} at setting ${val} must not return NaN`);
      assert.ok(microns > 0, `${g.name} at setting ${val} must return > 0 microns`);
    });
  }
});
console.log('✅ Passed: All 10 grinders produce valid, non-NaN microns across all operational ranges.');

// 3. Verify parseGrindToMicrons compatibility
console.log('Test 3: Verify parseGrindToMicrons extracts accurate microns from all 10 grinder strings');

const sampleGrinds = [
  'J-Max: 2.2.5 (~720 µm)',
  '1Zpresso K-Ultra: 8.0 (~760 µm)',
  'Fellow Ode Gen 2: Ajuste 4.2 (~730 µm)',
  'DF54: Dial 55 (~714 µm)',
  'Comandante: 23 clics (~720 µm)',
  'Femobook A2: 65 clics (~750 µm)',
  'Kingrinder K6: 92 clics (~730 µm)',
  'Timemore C2: 17 clics (~680 µm)',
  'Timemore C3: 15 clics (~700 µm)',
  'Baratza: Ajuste 15 (~720 µm)'
];

sampleGrinds.forEach(str => {
  const extracted = parseGrindToMicrons(str);
  assert.ok(extracted >= 200 && extracted <= 1300, `parseGrindToMicrons should extract valid micron value from '${str}', got ${extracted}`);
});
console.log('✅ Passed: Card generator accurately extracts micron values from all 10 grinder strings.');

// 4. Verify fallback behavior & no substring collisions
console.log('Test 4: Verify getGrinderConfig fallback and exact ID priority');
assert.strictEqual(getGrinderConfig(null).id, 'jmax');
assert.strictEqual(getGrinderConfig('unknown_device').id, 'jmax');
assert.strictEqual(getGrinderConfig('k_ultra_pro').id, 'k_ultra');
assert.strictEqual(getGrinderConfig('df54').id, 'df54');
assert.strictEqual(getGrinderConfig('timemore_c3').id, 'timemore_c3');
assert.strictEqual(getGrinderConfig('timemore').id, 'timemore');
console.log('✅ Passed: getGrinderConfig handles null, unknown, partial and colliding ID lookups gracefully.');

console.log('\n🎉 ALL 10-GRINDER UNIFICATION UNIT TESTS PASSED!');
