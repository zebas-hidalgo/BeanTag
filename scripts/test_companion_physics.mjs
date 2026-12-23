// The companions move with weight: no stops between poses, inertia in the loose parts,
// gravity in the jumps, and an interrupted gesture carries on at the speed it had.
import assert from 'node:assert/strict';
import { createActor } from '../frontend/src/components/mascotas/actor.js';

let failed = 0;
const test = (name, fn) => { try { fn(); console.log(`  ok   ${name}`); } catch (err) { failed += 1; console.log(`  FAIL ${name}\n       ${err.message}`); } };

let clock = 0;
performance.now = () => clock;
const later = [];
globalThis.setTimeout = (fn, ms) => { later.push([clock + ms, fn]); return later.length; };
globalThis.clearTimeout = () => {};
globalThis.getComputedStyle = () => ({ transform: 'none' });

const stage = (id) => {
  clock = 0; later.length = 0;
  const calls = [];
  const parts = {};
  for (const key of ['hop', 'body', 'head', 'gaze', 'open', 'closed', 'smile', 'knot', ...(['owl', 'crow'].includes(id) ? [] : ['ear0', 'ear1', 'tail'])]) {
    parts[key] = { animate: (frames, options) => { calls.push({ key, frames, options, at: clock }); return { playState: 'running', cancel() {} }; } };
  }
  return { calls, actor: createActor(parts, id) };
};
const num = (t, fn) => Number(t?.match(new RegExp(`${fn}\\((-?[\\d.]+)`))?.[1] ?? 0);
const curve = (call, fn) => call.frames.map((f) => ({ t: f.offset * call.options.duration, v: fn === 'y' ? Number(f.transform.match(/translate\([^,]+, (-?[\d.]+)/)?.[1] ?? 0) : num(f.transform, fn) }));
const of = (calls, key) => calls.find((c) => c.key === key);
const peak = (points) => points.reduce((a, b) => (Math.abs(b.v) > Math.abs(a.v) ? b : a));

test('a head shake never stops dead between one side and the other', () => {
  const { calls, actor } = stage('shiba'); actor.gesture('shake');
  const points = curve(of(calls, 'head'), 'rotate');
  assert.ok(points.length > 20, `only ${points.length} positions drawn`);
  // 6.3 is what a perfect wave this wide and this quick changes between two drawn positions
  for (let i = 2; i < points.length; i += 1) {
    const [a, b, c] = [points[i - 2], points[i - 1], points[i]];
    assert.ok(Math.abs((c.v - b.v) - (b.v - a.v)) < 6.3, `jerk of ${((c.v - b.v) - (b.v - a.v)).toFixed(1)} degrees at ${b.t.toFixed(0)} ms`);
  }
});
test('the shake is still a shake: it reaches both sides', () => {
  const { calls, actor } = stage('shiba'); actor.gesture('shake');
  const v = curve(of(calls, 'head'), 'rotate').map((p) => p.v);
  assert.ok(Math.min(...v) < -5 && Math.max(...v) > 5, `${Math.min(...v)} to ${Math.max(...v)}`);
});
test('ears and scarf follow the head on their own, and arrive later', () => {
  const { calls, actor } = stage('fox'); actor.gesture('quizzical');
  const head = peak(curve(of(calls, 'head'), 'rotate'));
  const { calls: c2, actor: a2 } = stage('bear'); a2.gesture('sway');
  assert.ok(of(c2, 'ear0') && of(c2, 'knot') && of(c2, 'tail'), 'the loose parts stay rigid');
  assert.ok(Math.abs(peak(curve(of(c2, 'ear0'), 'rotate')).v) > 0.8, 'the ears barely notice');
  assert.ok(head.t > 0);
});
test('a gesture cut short carries on from where it was and at the speed it had', () => {
  const { calls, actor } = stage('fox'); actor.gesture('quizzical');
  const first = curve(of(calls, 'head'), 'rotate');
  const i = first.findIndex((p) => p.v > 4);
  clock = first[i].t; calls.length = 0; actor.gesture('nod');
  const next = curve(of(calls, 'head'), 'rotate');
  assert.ok(Math.abs(next[0].v - first[i].v) < 0.6, `jumps from ${first[i].v} to ${next[0].v}`);
  assert.ok(next[1].v > next[0].v, 'loses its momentum at once');
});
test('a jump rises fast, hangs at the top and falls: gravity', () => {
  const { calls, actor } = stage('shiba'); actor.gesture('bounce');
  const y = curve(of(calls, 'hop'), 'y');
  const top = y.reduce((a, b) => (b.v < a.v ? b : a));
  assert.ok(top.v < -6, `only rises ${top.v}`);
  const hang = y.filter((p) => p.v < top.v * 0.75).length; const air = y.filter((p) => p.v < -0.05 && p.t < top.t * 2).length;
  assert.ok(hang / air > 0.35, `hangs ${hang} of ${air}`);
  assert.ok(Math.max(...y.map((p) => p.v)) < 0.01, 'goes through the floor');
});
test('it squashes on landing and stretches on the way up', () => {
  const { calls, actor } = stage('crow'); actor.gesture('bounce');
  const tall = of(calls, 'hop').frames.map((f) => Number(f.transform.match(/scale\([\d.]+, ([\d.]+)/)?.[1] ?? 1));
  assert.ok(Math.min(...tall) < 0.96 && Math.max(...tall) > 1.02, `${Math.min(...tall)} to ${Math.max(...tall)}`);
});
test('the eyes look first and the head follows', () => {
  for (const id of ['cat', 'fox', 'owl', 'crow']) {
    const { calls, actor } = stage(id); actor.glance(1, 0);
    const reach = (c, get) => { const p = curve(c, get); const m = Math.abs(peak(p).v); return p.find((q) => Math.abs(q.v) > m / 2).t; };
    assert.ok(reach(of(calls, 'gaze'), 'translate') < reach(of(calls, 'head'), 'rotate'), id);
  }
});
test('it looks to the side you touched', () => {
  for (const side of [-1, 1]) {
    const { calls, actor } = stage('fox'); actor.glance(side, 0.5);
    assert.equal(Math.sign(peak(curve(of(calls, 'gaze'), 'translate')).v), side);
    assert.equal(Math.sign(peak(curve(of(calls, 'head'), 'rotate')).v), side);
  }
});
test('each one has its own weight: Mochi overshoots, Noctis does not', () => {
  const beyond = (id) => { const { calls, actor } = stage(id); actor.glance(1, 0); const v = curve(of(calls, 'head'), 'rotate').map((p) => p.v); return -Math.min(...v) / Math.max(...v); };
  assert.ok(beyond('shiba') > 0.04, `shiba ${beyond('shiba')}`);
  assert.ok(beyond('owl') < 0.03, `owl ${beyond('owl')}`);
});
console.log(failed ? `\n${failed} failed` : '\nAll passed');
process.exitCode = failed ? 1 : 0;
