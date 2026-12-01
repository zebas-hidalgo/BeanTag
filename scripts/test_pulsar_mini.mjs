import { FAMOUS_RECIPES } from '../frontend/src/utils/famousRecipes.js';
import { computeOfflineRecipe } from '../backend/aiEngine.js';
import assert from 'node:assert';

console.log('🧪 [TEST] Verifying NextLevel Pulsar Mini Recipes & Valve Properties...');

// 1. Verify existence of Scott Rao Pulsar Mini recipe
const rao = FAMOUS_RECIPES.find(r => r.id === 'scott-rao-pulsar-mini');
assert(rao, 'Scott Rao recipe must exist');
assert.strictEqual(rao.method, 'NextLevel Pulsar Mini');
assert.strictEqual(rao.defaultDose, 18);
const raoPours = rao.calculatePours(18);
assert.strictEqual(raoPours[0].valve, 'closed');
assert.strictEqual(raoPours[0].water_g, 60);
assert.strictEqual(raoPours[1].valve, 'open');
assert.strictEqual(raoPours[1].water_g, 120);
assert.strictEqual(raoPours[2].valve, 'open');
assert.strictEqual(raoPours[2].water_g, 120);
assert.strictEqual(raoPours[2].total_water_g, 300);
console.log('✅ Scott Rao Pulsar Mini 18g recipe and valve stages verified.');

// 2. Verify valve sequence note formatting logic
const testStages = [
  { step: 1, label: 'Bloom e Inmersión', water_g: 60, valve: 'closed' },
  { step: 2, label: '1º Vertido Percolación', water_g: 120, valve: 'half' },
  { step: 3, label: '2º Vertido Final', water_g: 120, valve: 'open' }
];

const valveSeq = testStages.map(s => {
  const vText = s.valve === 'closed' ? '🔒 Cerrada' : s.valve === 'half' ? '⚡ 50% Media' : '🔓 100% Abierta';
  const lbl = (s.label || `Paso ${s.step}`).split('(')[0].trim();
  return `${lbl}: ${vText}`;
}).join(' • ');

assert.strictEqual(valveSeq, 'Bloom e Inmersión: 🔒 Cerrada • 1º Vertido Percolación: ⚡ 50% Media • 2º Vertido Final: 🔓 100% Abierta');
console.log('✅ Pulsar Mini valve sequence formatting verified:', valveSeq);

// 3. Verify Offline Barista Physics Engine for Pulsar Mini + Femobook A2
console.log('\nTest 3: Verify Offline Barista Physics Engine (Pulsar Mini + Femobook A2)');

// Test offline recipe with Pulsar Mini + Femobook A2
const washedBatch = {
  origin: 'Colombia Huila',
  process: 'Lavado',
  roast_level: 'Claro',
  altitude: '1850m',
  method: 'NextLevel Pulsar Mini',
  grinder: 'femobook',
  dose_in_g: 18
};

const naturalBatch = {
  origin: 'Etiopía Yirgacheffe',
  process: 'Natural',
  roast_level: 'Medio',
  altitude: '2000m',
  method: 'NextLevel Pulsar Mini',
  grinder: 'femobook',
  dose_in_g: 18
};

const washedRecipe = computeOfflineRecipe(washedBatch);
const washedClicksMatch = (washedRecipe.active_grinder_dial?.dial || washedRecipe.grinders?.femobook_a2 || '').match(/(\d+)\s*(?:clics?|clicks?)/i);
const washedClicks = washedClicksMatch ? parseInt(washedClicksMatch[1], 10) : 0;
const washedMicrons = parseInt(washedRecipe.grind_microns, 10);

console.log(`Washed Pulsar Mini -> Femobook: ${washedClicks} clicks, ${washedRecipe.grind_microns}`);
assert.ok(
  washedClicks >= 64 && washedClicks <= 68,
  `Expected Light Washed Pulsar Mini on Femobook A2 to be 64-68 clicks (~750-785 µm), got ${washedClicks} clicks (${washedRecipe.grind_microns})`
);
assert.ok(
  washedMicrons >= 750 && washedMicrons <= 785,
  `Expected Light Washed Pulsar Mini microns to be ~750-785 µm, got ${washedMicrons} µm`
);

const naturalRecipe = computeOfflineRecipe(naturalBatch);
const naturalClicksMatch = (naturalRecipe.active_grinder_dial?.dial || naturalRecipe.grinders?.femobook_a2 || '').match(/(\d+)\s*(?:clics?|clicks?)/i);
const naturalClicks = naturalClicksMatch ? parseInt(naturalClicksMatch[1], 10) : 0;
const naturalMicrons = parseInt(naturalRecipe.grind_microns, 10);

console.log(`Natural Pulsar Mini -> Femobook: ${naturalClicks} clicks, ${naturalRecipe.grind_microns}`);
assert.ok(
  naturalClicks >= 68 && naturalClicks <= 72,
  `Expected Natural Pulsar Mini on Femobook A2 to be 68-72 clicks (~800-825 µm), got ${naturalClicks} clicks (${naturalRecipe.grind_microns})`
);
assert.ok(
  naturalMicrons >= 800 && naturalMicrons <= 825,
  `Expected Natural Pulsar Mini microns to be ~800-825 µm, got ${naturalMicrons} µm`
);

// Verify valve instructions contain explicit 4 phases (closed bloom, 45-50% percolation, 100% pour, 100% drawdown)
assert.strictEqual(washedRecipe.pours.length, 4, 'Pulsar Mini recipe must have 4 pour stages (including drawdown)');
assert.ok(
  /cerrada|closed/i.test(washedRecipe.pours[0].label + ' ' + washedRecipe.pours[0].description),
  'Phase 1 must be closed bloom'
);
assert.ok(
  /(45|50)%\s*de\s*flujo|media|50%/i.test(washedRecipe.pours[1].label + ' ' + washedRecipe.pours[1].description),
  'Phase 2 must be 45-50% percolation'
);
assert.ok(
  /100%|abierta/i.test(washedRecipe.pours[2].label + ' ' + washedRecipe.pours[2].description),
  'Phase 3 must open valve to 100%'
);
assert.strictEqual(washedRecipe.pours[3].phase_type, 'drawdown', 'Phase 4 must be explicit drawdown');
assert.ok(
  /100%|drenado|drawdown/i.test(washedRecipe.pours[3].label + ' ' + washedRecipe.pours[3].description),
  'Phase 4 must be 100% open drawdown'
);
console.log('✅ Pulsar Mini offline recipe calculations and 4-phase valve + drawdown instructions verified.');

console.log('\n🎉 ALL NEXTLEVEL PULSAR MINI TESTS PASSED!');
