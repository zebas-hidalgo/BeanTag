import { chase, dangle, lasts, leap, parsePose, REST, stateAt, toFrames } from './physics.js';

/**
 * What each companion can do. Plays one-off gestures (WAAPI) on the parts of the rig;
 * only transform and opacity, always ending at rest. The weight comes from physics.js.
 */

// How each one moves: tempo stretches every gesture, reach widens or narrows it, damping
// is how soon it stops wobbling (1 = no wobble) and windup how much it gathers itself first
const STYLE = {
  cat: { tempo: 1.2, reach: 0.9, damping: 0.86, windup: 0.06 },
  fox: { tempo: 0.88, reach: 1.1, damping: 0.6, windup: 0.16 },
  shiba: { tempo: 0.92, reach: 1.05, damping: 0.5, windup: 0.14 },
  owl: { tempo: 0.95, reach: 0.8, damping: 1, windup: 0 },
  bear: { tempo: 1.45, reach: 0.95, damping: 0.78, windup: 0.1 },
  crow: { tempo: 0.7, reach: 1.15, damping: 0.68, windup: 0.18 }
};

// Loose parts and what drags them. turn: how much they lag behind a turn; lift: behind a jump
const LOOSE = {
  head: { ear0: { turn: 0.045 }, ear1: { turn: 0.045 }, knot: { turn: 0.03, stiffness: 12 } },
  body: { ear0: { turn: 0.05 }, ear1: { turn: 0.05 }, knot: { turn: 0.09, stiffness: 11 }, tail: { turn: 0.07, stiffness: 9 } },
  hop: { ear0: { lift: 0.13 }, ear1: { lift: -0.13 }, knot: { lift: 0.14, stiffness: 12 }, tail: { lift: -0.09, stiffness: 11 } }
};

// What each one does on its own in every mood. Repeating a name makes it more likely.
export const REPERTOIRE = {
  cat: {
    idle: ['blink', 'blink', 'slowBlink', 'ear', 'look', 'flick', 'stretch'],
    thinking: ['blink', 'flick', 'ear', 'quizzical'],
    pouring: ['blink', 'flick', 'sniff', 'slowBlink'],
    pressing: ['slowBlink', 'flick', 'blink'],
    alert: ['ear', 'flick', 'blink'],
    happy: ['joy', 'slowBlink', 'flick', 'stretch'],
    streak: ['joy', 'flick', 'slowBlink'],
    sleepy: ['doze', 'flick']
  },
  fox: {
    idle: ['blink', 'ear', 'look', 'sniff', 'quizzical', 'doubleBlink', 'swish'],
    thinking: ['quizzical', 'ear', 'doubleBlink', 'sniff'],
    pouring: ['sniff', 'ear', 'blink', 'swish'],
    pressing: ['ear', 'blink', 'quizzical'],
    alert: ['ear', 'doubleBlink', 'swish'],
    happy: ['joy', 'swish', 'bounce', 'ear'],
    streak: ['joy', 'swish', 'ear'],
    sleepy: ['doze', 'ear']
  },
  shiba: {
    idle: ['blink', 'joy', 'wag', 'ear', 'look', 'shake', 'nod'],
    thinking: ['quizzical', 'wag', 'blink', 'ear'],
    pouring: ['wag', 'nod', 'blink', 'joy'],
    pressing: ['nod', 'blink', 'wag'],
    alert: ['wag', 'ear', 'bounce'],
    happy: ['joy', 'wag', 'bounce', 'nod'],
    streak: ['joy', 'wag', 'bounce'],
    sleepy: ['doze', 'wag', 'ear']
  },
  owl: {
    idle: ['slowBlink', 'blink', 'scan', 'swivel', 'puff'],
    thinking: ['swivel', 'blink', 'scan'],
    pouring: ['blink', 'scan', 'slowBlink', 'nod'],
    pressing: ['slowBlink', 'nod'],
    alert: ['doubleBlink', 'scan'],
    happy: ['joy', 'puff', 'nod', 'swivel'],
    streak: ['joy', 'puff', 'blink'],
    sleepy: ['doze', 'puff']
  },
  bear: {
    idle: ['blink', 'slowBlink', 'sniff', 'look', 'sway', 'ear', 'stretch'],
    thinking: ['slowBlink', 'nod', 'ear', 'sniff'],
    pouring: ['sniff', 'slowBlink', 'nod'],
    pressing: ['blink', 'slowBlink', 'ear'],
    alert: ['ear', 'nod', 'blink'],
    happy: ['joy', 'sway', 'sway', 'nod'],
    streak: ['joy', 'sway', 'ear'],
    sleepy: ['doze', 'doze', 'ear', 'sway']
  },
  crow: {
    idle: ['peek', 'blink', 'scan', 'quizzical', 'peck', 'doubleBlink', 'puff'],
    thinking: ['quizzical', 'scan', 'doubleBlink'],
    pouring: ['peek', 'blink', 'peck'],
    pressing: ['scan', 'blink', 'peek'],
    alert: ['scan', 'peek', 'bounce'],
    happy: ['bounce', 'joy', 'quizzical', 'puff'],
    streak: ['joy', 'bounce', 'peek'],
    sleepy: ['doze', 'peek']
  }
};

// The first reaction when the moment changes
export const ENTRANCES = {
  cat: { pouring: ['sniff'], pressing: ['slowBlink'], alert: ['ear', 'stretch'], happy: ['stretch', 'joy', 'flick'], sour: ['pucker', 'flick'], bitter: ['shudder', 'flick'] },
  fox: { pouring: ['sniff', 'swish'], pressing: ['quizzical'], alert: ['ear', 'quizzical'], happy: ['bounce', 'joy', 'swish'], sour: ['pucker', 'swish'], bitter: ['shudder', 'swish'] },
  shiba: { pouring: ['nod', 'wag'], pressing: ['nod'], alert: ['bounce', 'wag'], happy: ['bounce', 'joy', 'wag', 'shake'], sour: ['pucker', 'wag'], bitter: ['shudder', 'wag'] },
  owl: { pouring: ['scan'], pressing: ['nod'], alert: ['swivel', 'doubleBlink'], happy: ['puff', 'joy', 'swivel'], sour: ['pucker'], bitter: ['shudder'] },
  bear: { pouring: ['sniff'], pressing: ['nod', 'slowBlink'], alert: ['nod', 'ear'], happy: ['sway', 'joy'], sour: ['pucker'], bitter: ['shudder'] },
  crow: { pouring: ['peck'], pressing: ['scan'], alert: ['scan', 'doubleBlink'], happy: ['bounce', 'puff', 'joy'], sour: ['pucker'], bitter: ['shudder'] }
};

// The closing scene, as [ms, gesture]
const SHOWS = {
  cat: [[250, 'stretch'], [1500, 'flick'], [2750, 'joy']],
  fox: [[250, 'bounce'], [300, 'swish'], [1250, 'joy'], [1500, 'swish'], [2600, 'quizzical']],
  shiba: [[200, 'bounce'], [200, 'wag'], [1150, 'bounce'], [1200, 'joy'], [1500, 'wag'], [2500, 'shake']],
  owl: [[300, 'puff'], [1100, 'swivel'], [2500, 'joy'], [2900, 'nod']],
  bear: [[250, 'joy'], [260, 'sway'], [3150, 'nod']],
  crow: [[200, 'bounce'], [900, 'bounce'], [1650, 'peck'], [2600, 'joy'], [2700, 'puff']]
};
const SHOW_MS = 3600;

const EASE_IN_OUT = 'cubic-bezier(0.45, 0, 0.25, 1)';
const LIDS = new Set(['open', 'closed', 'smile']);
const UPTURNED_LIDS = new Set(['owl', 'crow']); // their closed lids curve down; joy flips them
const CELEBRATION_MS = 1500;
const TASTE_MS = 3400;

export function createActor(parts, id) {
  const { tempo, reach, damping, windup } = STYLE[id];
  const running = new Map();
  const timers = new Set();
  let busyUntil = 0; // a tap or a reaction wins over the automatic gestures

  // The lids: fixed drawings that swap, not weights that move
  const play = (key, frames, options) => {
    const el = parts[key];
    if (!el?.animate) return;
    running.get(key)?.cancel();
    running.set(key, el.animate(frames, { easing: EASE_IN_OUT, ...options }));
  };

  // What each part is doing now, so the next movement can take over at the same speed
  const paths = new Map();
  const nowAt = (key) => { const p = paths.get(key); return p && stateAt(p.path, performance.now() - p.since); };
  const travel = (key, path, isLoose = false) => {
    const el = parts[key];
    if (!el?.animate) return;
    running.get(key)?.cancel();
    paths.set(key, { path, since: performance.now(), isLoose });
    running.set(key, el.animate(toFrames(path), { duration: lasts(path), easing: 'linear' }));
    if (isLoose) return;
    Object.entries(LOOSE[key] || {}).forEach(([part, hold]) => {
      const own = paths.get(part);
      const state = nowAt(part);
      if (own && !own.isLoose && state) return; // it is busy with a gesture of its own
      travel(part, dangle(path, { ...hold, from: state }), true);
    });
  };
  const after = (ms, fn) => {
    const timer = setTimeout(() => { timers.delete(timer); fn(); }, ms);
    timers.add(timer);
  };
  const clearTimers = () => { timers.forEach(clearTimeout); timers.clear(); };

  // steps: [offset, transform] between two rests
  const move = (key, steps, ms, { delay = 0 } = {}) => {
    const total = ms * tempo;
    const goals = steps.map(([offset, transform]) => [delay + offset * total, parsePose(transform)]);
    const from = nowAt(key);
    const first = goals[0];
    const plan = delay ? [[delay, from?.pose || REST], ...goals] : goals;
    if (!from && windup && first[0] - delay > 240) {
      const back = Object.fromEntries(Object.entries(first[1]).map(([axis, v]) => [axis, REST[axis] - (v - REST[axis]) * windup]));
      plan.splice(delay ? 1 : 0, 0, [delay + 90, back]);
    }
    travel(key, chase([...plan, [delay + total, REST]], { damping, from }));
  };
  const jump = (...heights) => travel('hop', leap(heights.map((h) => h * reach), Math.min(tempo, 1.15)));
  // The eyes get there before the head does
  const gaze = (x, y, ms) => {
    const there = { ...REST, x, y };
    travel('gaze', chase([[70, there], [ms, there], [ms + 90, REST]], { damping: 1, from: nowAt('gaze') }));
  };
  const deg = (n) => `rotate(${(n * reach).toFixed(2)}deg)`;

  // Lids meet in the middle: the open eye squashes, then the drawn closed eye takes over.
  const lids = (closedMs, { joy = false, shutMs = 80 } = {}) => {
    // A blink never cuts a smile or another blink short: the eye would flash open
    if (!joy && running.get('closed')?.playState === 'running') return;
    const duration = shutMs * 2 + closedMs;
    const a = shutMs / duration;
    const b = 1 - a;
    play('open', [
      { transform: 'scaleY(1)', opacity: 1, offset: 0 },
      { transform: 'scaleY(0.12)', opacity: 1, offset: a },
      { transform: 'scaleY(0.12)', opacity: 0, offset: Math.min(a + 0.001, 0.5) },
      { transform: 'scaleY(0.12)', opacity: 0, offset: Math.max(b - 0.001, 0.5) },
      { transform: 'scaleY(0.12)', opacity: 1, offset: b },
      { transform: 'scaleY(1)', opacity: 1, offset: 1 }
    ], { duration, easing: 'linear' });
    const flip = joy && UPTURNED_LIDS.has(id) ? 'scaleY(-1)' : 'none';
    play('closed', [
      { opacity: 0, transform: flip, offset: 0 },
      { opacity: 0, transform: flip, offset: Math.max(a - 0.001, 0) },
      { opacity: 1, transform: flip, offset: a },
      { opacity: 1, transform: flip, offset: b },
      { opacity: 0, transform: flip, offset: Math.min(b + 0.001, 1) },
      { opacity: 0, transform: flip, offset: 1 }
    ], { duration, easing: 'linear' });
    if (joy) {
      play('smile', [{ opacity: 0 }, { opacity: 1, offset: 0.12 }, { opacity: 1, offset: 0.88 }, { opacity: 0 }], { duration });
    }
  };

  const twitch = (key, dir) => move(key, [[0.25, deg(6 * dir)], [0.5, deg(-2 * dir)], [0.7, deg(4 * dir)]], 460);

  const act = {
    blink: () => lids(50),
    slowBlink: () => lids(520, { shutMs: 190 }),
    doubleBlink: () => { lids(40); after(280, () => lids(40)); },
    ear: () => (Math.random() < 0.5 ? twitch('ear0', -1) : twitch('ear1', 1)),
    look: () => {
      gaze(-1.1, 0.2, 1500 * tempo);
      move('head', [[0.24, deg(-4.5)], [0.74, deg(-4.5)]], 2200, { delay: 90 });
      after(420, () => twitch('ear0', -1));
    },
    // Birds move the head in quick, separate snaps
    peek: () => {
      const a = Math.random() < 0.6 ? -6 : 4;
      gaze(Math.sign(a) * 0.9, 0, 1250 * tempo);
      move('head', [[0.12, deg(a)], [0.8, deg(a)]], 1700, { delay: 70 });
    },
    scan: () => {
      move('head', [[0.08, deg(-7)], [0.36, deg(-7)], [0.45, deg(6)], [0.74, deg(6)], [0.83, deg(-2)], [0.93, deg(-2)]], 2500);
      after(900 * tempo, () => lids(40));
    },
    quizzical: () => {
      move('head', [[0.2, deg(11)], [0.45, deg(11)], [0.6, deg(8)], [0.8, deg(11)]], 1900);
      move('ear1', [[0.25, 'rotate(7deg)'], [0.8, 'rotate(7deg)']], 1900);
    },
    swivel: () => {
      gaze(0.9, 0, 1300);
      move('head', [[0.18, 'rotate(12deg)'], [0.62, 'rotate(12deg)']], 2300, { delay: 80 });
      after(750, () => lids(180, { shutMs: 110 }));
    },
    nod: () => {
      move('head', [[0.22, `translateY(1.2%) ${deg(-5)}`], [0.45, deg(1.5)], [0.68, `translateY(0.9%) ${deg(-3.5)}`]], 1000);
      move('knot', [[0.4, 'rotate(4deg)'], [0.75, 'rotate(-3deg)']], 1100, { delay: 60 });
    },
    // Down to the steam, three short breaths, and a pleased blink
    sniff: () => {
      const near = 'translate(-1.2%, 1%)';
      move('body', [[0.18, 'skewX(2.5deg)'], [0.82, 'skewX(2.5deg)']], 2100);
      move('head', [
        [0.18, `${near} ${deg(-6)}`], [0.28, `${near} ${deg(-4.2)}`], [0.38, `${near} ${deg(-6)}`],
        [0.48, `${near} ${deg(-4.2)}`], [0.58, `${near} ${deg(-6)}`], [0.8, `${near} ${deg(-5)}`]
      ], 2100);
      after(1150 * tempo, () => lids(360, { shutMs: 130 }));
    },
    peck: () => move('head', [
      [0.14, deg(3)], [0.26, `translate(-1%, 1.5%) ${deg(-11)}`], [0.4, deg(-3)],
      [0.52, `translate(-1%, 1.5%) ${deg(-11)}`], [0.7, deg(2)]
    ], 1500),
    shake: () => {
      lids(520, { shutMs: 70 });
      move('head', [[0.12, deg(-8)], [0.28, deg(8)], [0.44, deg(-6)], [0.6, deg(4)], [0.78, deg(-1.5)]], 780);
    },
    stretch: () => {
      move('body', [[0.25, 'scale(1.045, 0.93)'], [0.5, 'scale(0.95, 1.08)'], [0.74, 'scale(0.95, 1.08)'], [0.9, 'scale(1.01, 0.99)']], 2000);
      after(700 * tempo, () => lids(560, { shutMs: 160 }));
    },
    sway: () => {
      move('body', [[0.2, 'skewX(5deg)'], [0.42, 'skewX(-4.5deg)'], [0.64, 'skewX(4deg)'], [0.84, 'skewX(-2deg)']], 2000);
      move('head', [[0.24, deg(6)], [0.46, deg(-6)], [0.68, deg(5)], [0.88, deg(-1)]], 2000);
    },
    // Feathers up, a small shiver, and settle
    puff: () => {
      move('body', [
        [0.22, 'scale(1.07, 1.035)'], [0.34, 'scale(1.07, 1.035) skewX(0.9deg)'], [0.44, 'scale(1.07, 1.035) skewX(-0.9deg)'],
        [0.54, 'scale(1.07, 1.035) skewX(0.7deg)'], [0.66, 'scale(1.03, 1.015)']
      ], 1500);
      move('knot', [[0.4, 'rotate(6deg)'], [0.55, 'rotate(-5deg)'], [0.7, 'rotate(3deg)']], 1500);
    },
    flick: () => move('tail', [[0.16, 'rotate(-9deg)'], [0.32, 'rotate(5deg)'], [0.5, 'rotate(-3deg)'], [0.7, 'rotate(1deg)']], 1000),
    swish: () => move('tail', [[0.3, 'rotate(-8deg)'], [0.65, 'rotate(6deg)']], 1300),
    wag: () => move('tail', [[0.1, 'rotate(-9deg)'], [0.22, 'rotate(8deg)'], [0.34, 'rotate(-9deg)'], [0.46, 'rotate(8deg)'], [0.58, 'rotate(-8deg)'], [0.7, 'rotate(6deg)'], [0.84, 'rotate(-3deg)']], 1400),
    bounce: () => jump(9, 4),
    joy: () => {
      lids(1100, { joy: true });
      move('head', [[0.25, deg(3)], [0.75, deg(3)]], 1300);
    },
    // Sour: everything shrinks, eyes shut tight, and a quick tremble
    pucker: () => {
      lids(900, { shutMs: 60 });
      const back = 'translateY(2%) scale(0.96, 0.94)';
      move('head', [
        [0.1, `${back} rotate(4deg)`], [0.2, `${back} rotate(-3deg)`], [0.28, `${back} rotate(4deg)`], [0.36, `${back} rotate(-3deg)`],
        [0.44, `${back} rotate(3deg)`], [0.62, `${back} rotate(1deg)`], [0.82, 'translateY(-0.6%) rotate(-1deg)']
      ], 1500);
      move('body', [[0.1, 'scale(0.96, 0.95)'], [0.62, 'scale(0.96, 0.95)'], [0.82, 'scale(1.01, 1.015)']], 1500);
      move('ear0', [[0.12, 'rotate(-9deg)'], [0.62, 'rotate(-9deg)']], 1500);
      move('ear1', [[0.12, 'rotate(9deg)'], [0.62, 'rotate(9deg)']], 1500);
    },
    // Bitter: looks away from the cup, and a shiver runs down the back
    shudder: () => {
      lids(700, { shutMs: 120 });
      move('head', [[0.16, 'rotate(10deg)'], [0.5, 'rotate(10deg)'], [0.6, 'rotate(5deg)'], [0.7, 'rotate(8deg)'], [0.8, 'rotate(3deg)']], 1900);
      move('body', [
        [0.16, 'skewX(-3deg)'], [0.46, 'skewX(-3deg)'], [0.52, 'skewX(-1deg)'], [0.58, 'skewX(-3.4deg)'], [0.64, 'skewX(-1deg)'],
        [0.7, 'skewX(-2.6deg)'], [0.8, 'skewX(0.8deg)']
      ], 1900);
      move('ear0', [[0.2, 'rotate(-7deg)'], [0.7, 'rotate(-7deg)']], 1900);
      move('ear1', [[0.2, 'rotate(7deg)'], [0.7, 'rotate(7deg)']], 1900);
    },
    // The head sinks little by little and comes back with a start
    doze: () => {
      move('head', [
        [0.3, 'translateY(1%) rotate(-3deg)'], [0.4, 'translateY(0.8%) rotate(-2.5deg)'], [0.72, 'translateY(2.2%) rotate(-6.5deg)'],
        [0.79, 'rotate(2deg)']
      ], Math.min(4400 / tempo, 4400) * 0.7);
    }
  };

  const start = (names, ms) => {
    clearTimers();
    busyUntil = performance.now() + ms;
    names.forEach((name) => act[name]());
  };

  return {
    // Automatic gesture: gives way to taps and reactions
    gesture: (name) => {
      if (performance.now() < busyUntil) return;
      clearTimers();
      act[name]();
    },
    enter: (mood) => {
      const names = ENTRANCES[id][mood];
      if (!names) return;
      const tasted = mood === 'sour' || mood === 'bitter';
      start(names, tasted ? TASTE_MS : CELEBRATION_MS);
      if (tasted) after(2300, () => act.nod()); // it can be fixed
    },
    celebrate: () => {
      start([], SHOW_MS);
      SHOWS[id].forEach(([ms, name]) => after(ms, () => act[name]()));
    },
    // Looks at the spot you touched: x and y from -1 to 1
    glance: (x, y) => {
      if (performance.now() < busyUntil) return;
      gaze(1.3 * x, 0.7 * y, 820);
      const own = paths.get('head');
      if (own && nowAt('head')) return; // the head is busy, the eyes are enough
      const turn = deg(6 * x);
      move('head', [[0.2, turn], [0.66, turn]], 1250, { delay: 100 });
    },
    greet: () => {
      start([], CELEBRATION_MS);
      lids(1000, { joy: true });
      jump(9);
      (act[{ cat: 'flick', fox: 'swish', shiba: 'wag', owl: 'puff', bear: 'sway', crow: 'puff' }[id]])();
    },
    // Hands the eyes back to the closed drawing of the sleepy pose
    rest: () => { clearTimers(); LIDS.forEach((key) => running.get(key)?.cancel()); },
    stop: () => { clearTimers(); running.forEach((animation) => animation.cancel()); paths.clear(); }
  };
}
