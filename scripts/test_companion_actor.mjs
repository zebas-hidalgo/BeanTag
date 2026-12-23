// Every companion must move in its own way, and every gesture must be safe to animate.
import assert from 'node:assert/strict';
import { createActor, REPERTOIRE, ENTRANCES } from '../frontend/src/components/mascotas/actor.js';

const IDS = ['cat', 'fox', 'shiba', 'owl', 'bear', 'crow'];
const MOODS = ['idle', 'thinking', 'happy', 'streak', 'sleepy', 'pouring', 'pressing', 'alert'];
const NO_EARS_OR_TAIL = new Set(['owl', 'crow']);
globalThis.getComputedStyle = () => ({ transform: 'none' });
performance.now = () => 0; // every part of a gesture starts at the same instant, however busy the machine is

function stage(id) {
  const calls = [];
  const parts = {};
  const keys = ['hop', 'body', 'head', 'open', 'closed', 'smile', 'knot', ...(NO_EARS_OR_TAIL.has(id) ? [] : ['ear0', 'ear1', 'tail'])];
  keys.forEach((key) => {
    parts[key] = { animate: (frames, options) => { calls.push({ key, frames, options }); return { playState: 'running', cancel() {} }; } };
  });
  return { calls, parts };
}
// Runs the follow-ups right after the gesture: the test cares about what moves, not about waiting
const realTimeout = globalThis.setTimeout;
const perform = (id, run) => {
  const { calls, parts } = stage(id);
  const later = [];
  globalThis.setTimeout = (fn) => later.push(fn);
  try { run(createActor(parts, id)); later.forEach((fn) => fn()); } finally { globalThis.setTimeout = realTimeout; }
  return calls;
};

let checked = 0;
for (const id of IDS) {
  for (const mood of MOODS) {
    const list = REPERTOIRE[id][mood];
    assert.ok(list?.length, `${id} has nothing to do when ${mood}`);
    assert.ok(new Set(list).size >= 2, `${id} repeats itself when ${mood}`);
    for (const name of new Set(list)) {
      const calls = perform(id, (actor) => actor.gesture(name));
      assert.ok(calls.length, `${id}/${name} moves nothing`);
      for (const { key, frames, options } of calls) {
        assert.ok(options.duration > 0 && options.duration <= 4500, `${id}/${name}/${key} lasts ${options.duration}`);
        let previous = 0;
        for (const { transform, opacity, offset, easing, ...rest } of frames) {
          assert.deepEqual(rest, {}, `${id}/${name} animates ${Object.keys(rest)}`);
          assert.ok(!/NaN|undefined/.test(transform ?? ''), `${id}/${name}: ${transform}`);
          if (offset !== undefined) { assert.ok(offset >= previous && offset <= 1, `${id}/${name}/${key} offsets`); previous = offset; }
        }
        if (!['open', 'closed', 'smile'].includes(key)) {
          assert.equal(frames[0].transform, 'none', `${id}/${name}/${key} starts moved`);
          assert.equal(frames.at(-1).transform, 'none', `${id}/${name}/${key} ends moved`);
        }
        checked += 1;
      }
    }
  }
}
console.log(`ok   ${checked} movements are valid and return to rest`);

for (const mood of ['pouring', 'pressing', 'alert', 'happy', 'sour', 'bitter']) {
  const looks = IDS.map((id) => JSON.stringify(perform(id, (actor) => actor.enter(mood))));
  looks.forEach((look, i) => assert.ok(look.length > 2, `${IDS[i]} does not react to ${mood}`));
  assert.equal(new Set(looks).size, IDS.length, `two companions react the same to ${mood}`);
}
console.log('ok   each companion reacts in its own way');

for (const mood of MOODS) {
  assert.equal(new Set(IDS.map((id) => [...new Set(REPERTOIRE[id][mood])].sort().join())).size >= 5, true, `repertoires too alike when ${mood}`);
}
console.log('ok   repertoires differ');

const shows = IDS.map((id) => {
  const calls = perform(id, (actor) => actor.celebrate());
  assert.ok(calls.some((c) => c.key === 'smile' || c.key === 'closed'), `${id} does not smile`);
  assert.ok(calls.length >= 6, `${id} barely celebrates`);
  return JSON.stringify(calls);
});
assert.equal(new Set(shows).size, IDS.length);
console.log('ok   each companion celebrates in its own way');
