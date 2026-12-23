/**
 * Movement with weight. A gesture is a list of poses to reach; a spring chases them, so the
 * part never stops dead between two poses. The result is sampled into plain keyframes that
 * the browser plays on the compositor: nothing here runs while the companion moves.
 */
export const REST = { x: 0, y: 0, r: 0, k: 0, sx: 1, sy: 1 };
const AXES = Object.keys(REST);
const STEP = 4; // ms per calculation
const DRAW = 32; // ms per drawn position; the browser fills in between
const MUSCLE = 0.028; // seconds a muscle takes to answer: the pull grows instead of switching on
const SETTLE = 640; // the longest wait for the last wobble to fade

/** 'translate(-1%, 2%) rotate(4deg)' → { x: -1, y: 2, r: 4, … } */
export function parsePose(text) {
  const pose = { ...REST };
  if (!text || text === 'none') return pose;
  for (const [, name, inside] of text.matchAll(/(\w+)\(([^)]*)\)/g)) {
    const [a, b] = inside.split(',').map(parseFloat);
    if (name === 'translate') { pose.x = a; pose.y = b ?? 0; }
    else if (name === 'translateX') pose.x = a;
    else if (name === 'translateY') pose.y = a;
    else if (name === 'rotate') pose.r = a;
    else if (name === 'skewX') pose.k = a;
    else if (name === 'scale') { pose.sx = a; pose.sy = b ?? a; }
  }
  return pose;
}

// Only the functions the path needs, always the same ones, so the browser can blend them
const n = (v) => Math.round(v * 1000) / 1000;
const WRITERS = [
  [(p) => p.x || p.y, (p) => `translate(${n(p.x)}%, ${n(p.y)}%)`],
  [(p) => p.r, (p) => `rotate(${n(p.r)}deg)`],
  [(p) => p.k, (p) => `skewX(${n(p.k)}deg)`],
  [(p) => p.sx !== 1 || p.sy !== 1, (p) => `scale(${n(p.sx)}, ${n(p.sy)})`]
];

/**
 * steps: [ms, pose] in order; the last one should be the rest.
 * from: { pose, speed } when it takes over from another movement.
 */
export function chase(steps, { damping = 0.8, from } = {}) {
  const now = { ...(from?.pose || REST) };
  const speed = { x: 0, y: 0, r: 0, k: 0, sx: 0, sy: 0, ...from?.speed };
  const pull = { ...now };
  const copy = () => ({ x: now.x, y: now.y, r: now.r, k: now.k, sx: now.sx, sy: now.sy });
  const path = [copy()];
  // Most gestures move one or two axes: the others need no work
  const live = AXES.filter((axis) => now[axis] !== REST[axis] || speed[axis] || steps.some(([, pose]) => pose[axis] !== REST[axis]));
  const end = steps.at(-1)[0];
  let index = 0;
  let begun = 0;
  let stiffness = 0;
  let grip = damping;
  for (let t = 0; t < end + SETTLE; t += STEP) {
    while (index < steps.length - 1 && t >= steps[index][0]) { begun = steps[index][0]; index += 1; stiffness = 0; }
    const [arrive, goal] = steps[index];
    // Quick poses need a tight spring to be reached; slow ones a loose one. In the quick ones
    // the muscle rules and the wobble waits for the end, or every shake would grow
    if (!stiffness) {
      const span = Math.max(arrive - begun, 40);
      stiffness = Math.min(48, Math.max(8, 4300 / span));
      grip = span < 200 ? Math.max(damping, 0.9) : damping;
    }
    const dt = STEP / 1000;
    let still = t > end;
    for (const axis of live) {
      pull[axis] += ((goal[axis] - pull[axis]) * dt) / MUSCLE;
      const force = stiffness * stiffness * (pull[axis] - now[axis]) - 2 * grip * stiffness * speed[axis];
      speed[axis] += force * dt;
      now[axis] += speed[axis] * dt;
      const fine = axis === 'sx' || axis === 'sy' ? 0.001 : 0.05;
      if (still && (Math.abs(now[axis] - goal[axis]) > fine || Math.abs(speed[axis]) > fine * 12)) still = false;
    }
    path.push(copy());
    if (still) break;
  }
  return path;
}

/** Jumps with gravity: crouch, a true parabola in the air and a squash on landing. heights in % */
export function leap(heights, tempo = 1) {
  const path = [];
  const add = (ms, pose) => { const count = Math.round((ms * tempo) / STEP); for (let i = 1; i <= count; i += 1) path.push({ ...REST, ...pose(i / count) }); };
  const tall = (sy) => ({ sy, sx: 1 + (1 - sy) * 0.7 });
  path.push({ ...REST });
  let low = 1;
  heights.forEach((height, i) => {
    const push = 1 - 0.022 * Math.sqrt(height);
    if (i === 0) add(130, (u) => tall(1 - (1 - push) * Math.sin((u * Math.PI) / 2)));
    else add(60, (u) => tall(low + (push - low) * u));
    const from = push;
    add(128 * Math.sqrt(height), (u) => {
      const pull = Math.abs(1 - 2 * u); // fastest at the floor, still at the top
      const free = 1 + 0.05 * pull;
      const open = Math.min(1, u * 7);
      return { y: -4 * height * u * (1 - u), ...tall(from + (free - from) * open) };
    });
    low = 1 - 0.026 * Math.sqrt(height);
    add(56, (u) => tall(1.05 + (low - 1.05) * u));
  });
  const dip = 1 - low;
  add(420, (u) => tall(1 - dip * Math.exp(-4.6 * u) * Math.cos(u * 9.4) * (1 - u ** 6)));
  path.push({ ...REST });
  return path;
}

/** What a loose part (an ear, the scarf) does while the part that holds it moves */
export function dangle(path, { turn = 0, lift = 0, stiffness = 15, damping = 0.32, from } = {}) {
  let r = from?.pose.r || 0;
  let speed = from?.speed.r || 0;
  const dt = STEP / 1000;
  const out = [{ ...REST, r }];
  let turned = 0;
  let lifted = 0;
  for (let i = 1; i < path.length + SETTLE / STEP; i += 1) {
    const a = path[i - 1];
    const b = i < path.length ? path[i] : a;
    // Follows the speed of the holder with drag instead of its raw acceleration, which would tremble
    turned += ((b === a ? 0 : (b.r + b.k - a.r - a.k) / dt) - turned) * 0.12;
    lifted += ((b === a ? 0 : (b.y - a.y) / dt) - lifted) * 0.12;
    const goal = Math.max(-11, Math.min(11, -turned * turn + lifted * lift));
    speed += (stiffness * stiffness * (goal - r) - 2 * damping * stiffness * speed) * dt;
    r += speed * dt;
    out.push({ x: 0, y: 0, r, k: 0, sx: 1, sy: 1 });
    if (i > path.length && Math.abs(r) < 0.05 && Math.abs(speed) < 0.6) break;
  }
  return out;
}

export const lasts = (path) => (path.length - 1) * STEP;

/** Where the part is at a given moment, and how fast it goes */
export function stateAt(path, ms) {
  const i = Math.floor(ms / STEP);
  if (i >= path.length - 1) return null;
  const [a, b] = [path[Math.max(i, 0)], path[Math.max(i, 0) + 1]];
  const speed = Object.fromEntries(AXES.map((axis) => [axis, ((b[axis] - a[axis]) * 1000) / STEP]));
  const still = AXES.every((axis) => Math.abs(a[axis] - REST[axis]) < 0.005 && Math.abs(speed[axis]) < 3);
  return still ? null : { pose: a, speed };
}

export function toFrames(path) {
  const every = DRAW / STEP;
  const last = path.length - 1;
  const write = WRITERS.filter(([uses]) => path.some(uses)).map(([, text]) => text);
  const frames = [];
  for (let i = 0; i < last; i += every) {
    const text = write.map((part) => part(path[i])).join(' ');
    frames.push({ transform: i || path[0].r || path[0].k || path[0].x || path[0].y || path[0].sx !== 1 ? text || 'none' : 'none', offset: i / last });
  }
  frames.push({ transform: 'none', offset: 1 });
  return frames;
}
