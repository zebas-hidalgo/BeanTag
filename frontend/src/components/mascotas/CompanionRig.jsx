import React, { useEffect, useRef, useState } from 'react';
import '../../styles/mascotas.css';

/**
 * Layered mascot rig. Every part is its own HTML box, so the browser can move it on the
 * compositor and the motion stays smooth while React or the AI request keep the page busy.
 * CSS runs the endless loops (breath, tail, steam); WAAPI plays the one-off gestures.
 * Only transform and opacity are ever animated.
 */
const loaders = import.meta.glob('./rigs/*.json', { import: 'default' });
const cache = new Map();

export function useCompanionRig(id) {
  const [, refresh] = useState(0);
  useEffect(() => {
    if (cache.has(id)) return undefined;
    let alive = true;
    loaders[`./rigs/${id}.json`]?.()
      .then((rig) => {
        cache.set(id, rig);
        if (alive) refresh((n) => n + 1);
      })
      .catch(() => { /* the static drawing stays on screen */ });
    return () => { alive = false; };
  }, [id]);
  return cache.get(id) || null;
}

// Neck: where the head turns. Tail: resting sweep in degrees. Gap: ms between gestures.
const TRAITS = {
  cat:   { neck: [200, 200], breath: 4.4, tail: [-4, 4],   sway: 4.2, tilt: -4,   gap: [1900, 3600], gestures: ['blink', 'blink', 'ear', 'look', 'slowBlink'] },
  fox:   { neck: [195, 200], breath: 3.6, tail: [-3, 4],   sway: 3.2, tilt: -4,   gap: [1500, 3000], gestures: ['blink', 'ear', 'look', 'doubleBlink', 'joy'] },
  shiba: { neck: [195, 200], breath: 3.2, tail: [-5, 5],   sway: 1.5, tilt: -3,   gap: [1300, 2700], gestures: ['blink', 'joy', 'ear', 'look', 'doubleBlink'] },
  owl:   { neck: [225, 200], breath: 4.8, tail: [0, 0],    sway: 4,   tilt: -5,   gap: [2300, 4200], gestures: ['slowBlink', 'blink', 'look', 'look'] },
  bear:  { neck: [215, 190], breath: 5,   tail: [-6, 6],   sway: 2.8, tilt: -3.5, gap: [2300, 4300], gestures: ['blink', 'slowBlink', 'ear', 'look', 'joy'] },
  crow:  { neck: [200, 150], breath: 3.4, tail: [0, 0],    sway: 3,   tilt: -6,   gap: [1100, 2500], gestures: ['peek', 'blink', 'peek', 'doubleBlink'] }
};

// Mouths the resting drawing lacks; the other companions already have a mouth or a beak.
const SMILES = {
  cat: { color: '#faf8f4', d: 'M179 166v4c-2 9-16 9-20-1M179 170c5 11 24 11 30-1' },
  fox: { color: '#1a1613', d: 'M163 173v5c-3 5-10 4-13-1M163 178c8 10 30 8 40-6' }
};
const UPTURNED_LIDS = new Set(['owl', 'crow']); // their closed lids curve down; joy flips them

const REDUCED = '(prefers-reduced-motion: reduce)';
const EASE_OUT = 'cubic-bezier(0.22, 1, 0.36, 1)';
const EASE_IN_OUT = 'cubic-bezier(0.45, 0, 0.25, 1)';
const pct = ([x, y]) => `${(x / 5.12).toFixed(2)}% ${(y / 5.12).toFixed(2)}%`;
const between = ([min, max]) => min + Math.random() * (max - min);

const LIDS = new Set(['open', 'closed', 'smile']);

function createActor(parts, id) {
  const traits = TRAITS[id];
  const running = new Map();
  let greetingUntil = 0; // a tap wins over the automatic gestures
  const play = (key, frames, options) => {
    const el = parts[key];
    if (!el?.animate) return;
    const previous = running.get(key);
    if (previous?.playState === 'running' && !LIDS.has(key)) {
      // Pick up from wherever the part is now, so an interrupted gesture never jumps
      frames = [{ ...frames[0], transform: getComputedStyle(el).transform }, ...frames.slice(1)];
    }
    previous?.cancel();
    running.set(key, el.animate(frames, { easing: EASE_IN_OUT, ...options }));
  };

  // Lids meet in the middle: the open eye squashes, then the drawn closed eye takes over.
  const lids = (closedMs, { joy = false, shutMs = 80 } = {}) => {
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

  const turn = (angle, duration, easing = EASE_IN_OUT) => play('head', [
    { transform: 'rotate(0deg)', easing },
    { transform: `rotate(${angle}deg)`, offset: 0.24 },
    { transform: `rotate(${angle}deg)`, offset: 0.74, easing },
    { transform: 'rotate(0deg)' }
  ], { duration });

  const twitch = (key, dir) => play(key, [
    { transform: 'rotate(0deg)' },
    { transform: `rotate(${6 * dir}deg)`, offset: 0.25 },
    { transform: `rotate(${-2 * dir}deg)`, offset: 0.5 },
    { transform: `rotate(${4 * dir}deg)`, offset: 0.7 },
    { transform: 'rotate(0deg)' }
  ], { duration: 460 });

  const act = {
    blink: () => lids(50),
    slowBlink: () => lids(520, { shutMs: 190 }),
    doubleBlink: () => {
      lids(40);
      return [280, () => lids(40)];
    },
    ear: () => (Math.random() < 0.5 ? twitch('ear0', -1) : twitch('ear1', 1)),
    look: () => {
      turn(traits.tilt, 2300);
      return [420, () => { twitch('ear0', -1); }];
    },
    // Birds move the head in quick, separate snaps
    peek: () => turn(Math.random() < 0.6 ? traits.tilt : 4, 1300, EASE_OUT),
    joy: () => {
      lids(1100, { joy: true });
      turn(-traits.tilt * 0.6, 1300);
    },
    greet: () => {
      greetingUntil = performance.now() + 1300;
      lids(1000, { joy: true });
      play('hop', [
        { transform: 'translateY(0) scale(1, 1)' },
        { transform: 'translateY(0) scale(1.05, 0.93)', offset: 0.16, easing: EASE_OUT },
        { transform: 'translateY(-6%) scale(0.97, 1.04)', offset: 0.42, easing: 'cubic-bezier(0.5, 0, 0.8, 0.5)' },
        { transform: 'translateY(0) scale(1.04, 0.95)', offset: 0.68, easing: EASE_OUT },
        { transform: 'translateY(0) scale(0.99, 1.012)', offset: 0.85 },
        { transform: 'translateY(0) scale(1, 1)' }
      ], { duration: 680 });
      // The loose parts arrive late, which is what gives them weight
      play('knot', [
        { transform: 'rotate(0deg)' },
        { transform: 'rotate(9deg)', offset: 0.35 },
        { transform: 'rotate(-7deg)', offset: 0.62 },
        { transform: 'rotate(3deg)', offset: 0.82 },
        { transform: 'rotate(0deg)' }
      ], { duration: 900, delay: 70 });
      play('ear0', [{ transform: 'rotate(0deg)' }, { transform: 'rotate(-6deg)', offset: 0.35 }, { transform: 'rotate(3deg)', offset: 0.65 }, { transform: 'rotate(0deg)' }], { duration: 760, delay: 50 });
      play('ear1', [{ transform: 'rotate(0deg)' }, { transform: 'rotate(6deg)', offset: 0.35 }, { transform: 'rotate(-3deg)', offset: 0.65 }, { transform: 'rotate(0deg)' }], { duration: 760, delay: 50 });
    }
  };

  const gesture = (name) => (performance.now() < greetingUntil ? undefined : act[name]());
  return { greet: act.greet, gesture, isGreeting: () => performance.now() < greetingUntil, stop: () => running.forEach((animation) => animation.cancel()) };
}

const MOOD_GESTURES = {
  thinking: { list: ['blink', 'ear', 'doubleBlink'], gap: [1100, 2200] },
  happy: { list: ['joy', 'blink', 'ear'], gap: [1700, 3000] },
  streak: { list: ['joy', 'blink', 'ear'], gap: [1700, 3000] }
};

function useReducedMotion() {
  const [reduced, setReduced] = useState(() => Boolean(window.matchMedia?.(REDUCED).matches));
  useEffect(() => {
    const query = window.matchMedia?.(REDUCED);
    const update = () => setReduced(query.matches);
    query?.addEventListener?.('change', update);
    return () => query?.removeEventListener?.('change', update);
  }, []);
  return reduced;
}

function Art({ shapes, halo, children }) {
  return (
    <svg className="bt-rig-art" viewBox="0 0 512 512" aria-hidden="true" focusable="false">
      {halo && <path className="bt-rig-halo" d={halo} />}
      {shapes?.map(([fill, d], i) => <path key={i} fill={fill} fillRule="evenodd" d={d} />)}
      {children}
    </svg>
  );
}

export default function CompanionRig({ id, rig, mood = 'idle', tapCount = 0 }) {
  const rootRef = useRef(null);
  const partsRef = useRef({});
  const actorRef = useRef(null);
  const handledTap = useRef(tapCount);
  const [onScreen, setOnScreen] = useState(true);
  const reduced = useReducedMotion();
  const part = (key) => (el) => { partsRef.current[key] = el; };

  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return undefined;
    const observer = new IntersectionObserver(([entry]) => setOnScreen(entry.isIntersecting));
    observer.observe(rootRef.current);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (reduced || !onScreen) return undefined;
    const actor = createActor(partsRef.current, id);
    actorRef.current = actor;
    if (mood === 'sleepy') {
      return () => { actor.stop(); actorRef.current = null; };
    }

    const { list, gap } = MOOD_GESTURES[mood] || { list: TRAITS[id].gestures, gap: TRAITS[id].gap };
    let last = '';
    let nextTimer;
    let followTimer;
    const loop = () => {
      if (!document.hidden) {
        const options = list.filter((name, i) => name !== last || list.indexOf(name) !== i);
        last = options[Math.floor(Math.random() * options.length)];
        const follow = actor.gesture(last);
        if (Array.isArray(follow)) followTimer = setTimeout(() => { if (!actor.isGreeting()) follow[1](); }, follow[0]);
      }
      nextTimer = setTimeout(loop, between(gap) + 700);
    };
    // Random start so several companions on one screen never move in unison
    nextTimer = setTimeout(loop, 500 + Math.random() * 1500);
    return () => {
      clearTimeout(nextTimer);
      clearTimeout(followTimer);
      actor.stop();
      actorRef.current = null;
    };
  }, [id, mood, onScreen, reduced]);

  useEffect(() => {
    if (handledTap.current === tapCount) return;
    handledTap.current = tapCount;
    actorRef.current?.greet();
  }, [tapCount]);

  const { layers, pivots, halo } = rig;
  const traits = TRAITS[id];
  const smile = SMILES[id];
  const vars = {
    '--rig-breath': `${traits.breath}s`,
    '--rig-sway': `${traits.sway}s`,
    '--rig-tail-a': `${traits.tail[0]}deg`,
    '--rig-tail-b': `${traits.tail[1]}deg`,
    '--rig-tilt': `${traits.tilt}deg`
  };

  return (
    <span ref={rootRef} className={`bt-rig is-${mood}${onScreen ? '' : ' is-paused'}`} style={vars}>
      <span ref={part('hop')} className="bt-rig-part" style={{ transformOrigin: '50% 94%' }}>
        {layers.tail && (
          <span className="bt-rig-part bt-rig-tail" style={{ transformOrigin: pct(pivots.tail) }}>
            <Art shapes={layers.tail} halo={halo.tail} />
          </span>
        )}
        <span className="bt-rig-part bt-rig-breath">
          <span className="bt-rig-part"><Art shapes={layers.body} halo={halo.body} /></span>
          <span className="bt-rig-part bt-rig-pose" style={{ transformOrigin: pct(traits.neck) }}>
            <span ref={part('head')} className="bt-rig-part" style={{ transformOrigin: pct(traits.neck) }}>
              <Art shapes={layers.head} halo={halo.head} />
              {layers.ears.map((ear, i) => (
                <span key={i} ref={part(`ear${i}`)} className="bt-rig-part" style={{ transformOrigin: pct(pivots.ears[i]) }}>
                  <Art shapes={ear} />
                </span>
              ))}
              <span ref={part('open')} className="bt-rig-part bt-rig-open" style={{ transformOrigin: pct(pivots.eyes) }}>
                <Art shapes={layers.eyes} />
              </span>
              <span ref={part('closed')} className="bt-rig-part bt-rig-closed" style={{ transformOrigin: pct(pivots.eyes) }}>
                <Art shapes={layers.closed} />
              </span>
              {smile && (
                <span ref={part('smile')} className="bt-rig-part bt-rig-smile">
                  <Art>
                    <path d={smile.d} fill="none" stroke={smile.color} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
                  </Art>
                </span>
              )}
            </span>
          </span>
          <span ref={part('knot')} className="bt-rig-part" style={{ transformOrigin: KNOT_PIVOT[id] }}>
            <Art shapes={layers.knot} />
          </span>
          <span className="bt-rig-part"><Art shapes={layers.scarf} /></span>
        </span>
      </span>
      <span className="bt-rig-part"><Art shapes={layers.vessel} halo={halo.vessel} /></span>
      {[0, 1].map((i) => (
        <span key={i} className={`bt-rig-part bt-rig-steam is-${i}`} style={{ transformOrigin: pct(pivots.steam) }}>
          <Art shapes={layers.steam} />
        </span>
      ))}
    </span>
  );
}

const KNOT_PIVOT = {
  cat: pct([272, 183]),
  fox: pct([264, 184]),
  shiba: pct([268, 184]),
  owl: pct([320, 178]),
  bear: pct([308, 156]),
  crow: pct([276, 130])
};
