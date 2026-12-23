// What the companion says when "Preparar" opens: only things that are true, one at a time, never guilt.
import assert from 'node:assert/strict';

const store = new Map();
globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
const { getHostGreeting, rememberTaste, forgetTaste, readLastTaste } = await import('../frontend/src/utils/hostCompanion.js');
const { COMPANIONS } = await import('../frontend/src/utils/companions.js');
const { TASTE_ACTIONS } = await import('../frontend/src/utils/tasteCompanion.js');

let failed = 0;
const test = (name, fn) => {
  try { fn(); console.log(`  ok   ${name}`); } catch (err) { failed += 1; console.log(`  FAIL ${name}\n       ${err.message}`); }
};
const now = new Date(2026, 11, 22, 8, 30);
const daysAgo = (n) => now.getTime() - n * 86400000;
const sour = { taste: 'sour', action: 'finer', method: 'V60 (Filtrado)', at: daysAgo(1) };
const greet = (over) => getHostGreeting({ companionId: 'cat', method: 'V60 (Filtrado)', now, ...over });
const at = (h) => greet({ now: new Date(2026, 11, 22, h) }).title;

test('greets by the time of day', () => {
  assert.match(at(8), /días/i); assert.match(at(15), /tardes/i); assert.match(at(22), /noches/i); assert.match(at(3), /noches/i);
});
test('says nothing about you when it knows nothing', () => assert.equal(greet({}).line, null));
test('remembers the last cup of this method', () => {
  const { kind, line } = greet({ lastTaste: sour });
  assert.equal(kind, 'fix'); assert.match(line, /ácida/); assert.match(line, /más fino/);
});
test('matches the method whatever its suffix', () => assert.equal(greet({ lastTaste: { ...sour, method: 'V60' } }).kind, 'fix'));
test('does not apply that advice to another method', () => assert.equal(greet({ method: 'Espresso', lastTaste: sour }).line, null));
test('forgets an old cup', () => assert.equal(greet({ lastTaste: { ...sour, at: daysAgo(30) } }).line, null));
test('no advice when nothing could be corrected', () => assert.equal(greet({ lastTaste: { ...sour, action: null } }).line, null));
test('a balanced cup says to repeat it', () => assert.equal(greet({ lastTaste: { ...sour, taste: 'balanced', action: 'repeat' } }).kind, 'good'));
test('mentions the streak with its real number', () => {
  const { kind, line } = greet({ stats: { totalBrews: 9, currentStreakDays: 4, brewedToday: false } });
  assert.equal(kind, 'streak'); assert.match(line, /\b4\b/);
});
test('one day is not a streak', () => assert.equal(greet({ stats: { totalBrews: 1, currentStreakDays: 1 }, lastBrewAt: daysAgo(1) }).line, null));
test('knows you already had coffee today', () => assert.equal(greet({ stats: { totalBrews: 9, currentStreakDays: 4, brewedToday: true } }).kind, 'today'));
test('welcomes you back after a week', () => {
  assert.equal(greet({ stats: { totalBrews: 3, currentStreakDays: 0 }, lastBrewAt: daysAgo(12) }).kind, 'back');
  assert.equal(greet({ stats: { totalBrews: 3, currentStreakDays: 0 }, lastBrewAt: daysAgo(3) }).line, null);
});
test('the correction comes before the streak', () => assert.equal(greet({ lastTaste: sour, stats: { totalBrews: 9, currentStreakDays: 4 } }).kind, 'fix'));

test('each companion says everything its own way, briefly and without guilt', () => {
  const cases = [
    ...TASTE_ACTIONS.filter((a) => a !== 'repeat').flatMap((action) => ['sour', 'bitter', 'balanced'].map((taste) => ({ lastTaste: { ...sour, taste, action } }))),
    { lastTaste: { ...sour, taste: 'balanced', action: 'repeat' } },
    { stats: { totalBrews: 9, currentStreakDays: 4 } }, { stats: { totalBrews: 9, brewedToday: true } }, { stats: { totalBrews: 9 }, lastBrewAt: daysAgo(12) }
  ];
  for (const input of cases) {
    const lines = COMPANIONS.map(({ id }) => greet({ companionId: id, ...input }).line);
    assert.equal(new Set(lines).size, COMPANIONS.length, lines.join(' | '));
    lines.forEach((l) => {
      assert.ok(l && l.length <= 84 && !/undefined|null/.test(l), `${l?.length}: ${l}`);
      assert.ok(!/perd|fall|abandon|olvid|triste|decepci/i.test(l), l);
    });
  }
  for (const h of [8, 15, 22]) assert.equal(new Set(COMPANIONS.map(({ id }) => greet({ companionId: id, now: new Date(2026, 11, 22, h) }).title)).size, COMPANIONS.length);
});

test('the memory belongs to one account and can be undone', () => {
  rememberTaste({ taste: 'sour', action: 'finer', method: 'V60' });
  assert.equal(readLastTaste().taste, 'sour');
  store.set('beantag-user', JSON.stringify({ id: 7 }));
  assert.equal(readLastTaste(), null);
  rememberTaste({ taste: 'bitter', action: 'coarser', method: 'V60' });
  assert.equal(readLastTaste().action, 'coarser');
  forgetTaste();
  assert.equal(readLastTaste(), null);
  store.set('beantag-last-taste', '{roto');
  assert.equal(readLastTaste(), null);
});

console.log(failed ? `\n${failed} failed` : '\nAll host companion tests passed');
process.exit(failed ? 1 : 0);
