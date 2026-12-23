import React, { useEffect, useRef, useState } from 'react';
import { createActor, REPERTOIRE } from './actor';
import { ACCESSORY_ART, ACCESSORY_FIT } from './accessories';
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

// Neck: where the head turns. Tail: resting sweep in degrees. Lean: how far it bends over a pour. Gap: ms between gestures.
const TRAITS = {
  cat:   { neck: [200, 200], breath: 4.4, depth: 0.018, tail: [-4, 4],   sway: 4.2, tilt: -4,   gap: [1900, 3600], lean: 3 },
  fox:   { neck: [195, 200], breath: 3.4, depth: 0.016, tail: [-3, 4],   sway: 3.2, tilt: -4,   gap: [1500, 3000], lean: 5 },
  shiba: { neck: [195, 200], breath: 3, depth: 0.02, tail: [-5, 5],   sway: 1.5, tilt: -3,   gap: [1300, 2700], lean: 4 },
  owl:   { neck: [225, 200], breath: 4.8, depth: 0.016, tail: [0, 0],    sway: 4,   tilt: -5,   gap: [2300, 4200], lean: 2 },
  bear:  { neck: [215, 190], breath: 5.6, depth: 0.028,  tail: [-6, 6],   sway: 2.8, tilt: -3.5, gap: [2300, 4300], lean: 3 },
  crow:  { neck: [200, 150], breath: 2.8, depth: 0.014, tail: [0, 0],    sway: 3,   tilt: -6,   gap: [1100, 2500], lean: 6 }
};

// Mouths the resting drawing lacks; the other companions already have a mouth or a beak.
const SMILES = {
  cat: { color: '#faf8f4', d: 'M179 166v4c-2 9-16 9-20-1M179 170c5 11 24 11 30-1' },
  fox: { color: '#1a1613', d: 'M163 173v5c-3 5-10 4-13-1M163 178c8 10 30 8 40-6' }
};

const REDUCED = '(prefers-reduced-motion: reduce)';
const pct = ([x, y]) => `${(x / 5.12).toFixed(2)}% ${(y / 5.12).toFixed(2)}%`;
const between = ([min, max]) => min + Math.random() * (max - min);

// Livelier moments leave less time between gestures than the companion's own rhythm
const PACE = { thinking: 0.75, happy: 0.75, streak: 0.8, alert: 0.4, sleepy: 1.8 };

// Moods that only differ in how they start
const SAME_AS = { celebrate: 'happy', delight: 'happy', hello: 'idle', sour: 'thinking', bitter: 'thinking' };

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

function Accessory({ id, name, isNew }) {
  const [x, y, turn, scale] = ACCESSORY_FIT[id][name];
  return (
    <span className={`bt-rig-part${isNew ? ' bt-rig-worn' : ''}`} style={{ transformOrigin: pct([x, y]) }}>
      <Art>
        <g transform={`translate(${x} ${y}) rotate(${turn}) scale(${scale})`}>
          {ACCESSORY_ART[name].shapes.map(({ fill, d, turn: spin, edge }, i) => (
            <path key={i} fill={fill} d={d} stroke={edge} strokeWidth={edge && 2} transform={spin ? `rotate(${spin})` : undefined} />
          ))}
        </g>
      </Art>
    </span>
  );
}

export default function CompanionRig({ id, rig, mood = 'idle', tapCount = 0, worn = null }) {
  const rootRef = useRef(null);
  const partsRef = useRef({});
  const actorRef = useRef(null);
  const handledTap = useRef(tapCount);
  const lastMood = useRef(mood);
  const [onScreen, setOnScreen] = useState(true);
  const reduced = useReducedMotion();
  const wornAtFirst = useRef(worn); // only what is put on in front of the person pops in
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
    return () => { actor.stop(); actorRef.current = null; };
  }, [id, onScreen, reduced]);

  // The actor outlives the mood, so a gesture in progress ends on its own instead of jumping
  useEffect(() => {
    const actor = actorRef.current;
    const changed = lastMood.current !== mood;
    lastMood.current = mood;
    if (!actor) return undefined;
    if (mood === 'sleepy') actor.rest();
    else if (mood === 'celebrate') actor.celebrate();
    else if (mood === 'delight') actor.enter('happy');
    else if (mood === 'hello') actor.greet();
    else if (changed || mood === 'sour' || mood === 'bitter') actor.enter(mood);

    const list = REPERTOIRE[id][SAME_AS[mood] || mood] || REPERTOIRE[id].idle;
    const pace = PACE[mood] || 1;
    let last = '';
    let nextTimer;
    const loop = () => {
      if (!document.hidden) {
        const options = list.filter((name) => name !== last);
        last = options[Math.floor(Math.random() * options.length)];
        actor.gesture(last);
      }
      nextTimer = setTimeout(loop, between(TRAITS[id].gap) * pace + 500);
    };
    // Random start so several companions on one screen never move in unison
    nextTimer = setTimeout(loop, 500 + Math.random() * 1500);
    return () => clearTimeout(nextTimer);
  }, [id, mood, onScreen, reduced]);

  // Follows your finger with its eyes, wherever you touch
  useEffect(() => {
    if (reduced || !onScreen || mood === 'sleepy') return undefined;
    let timer;
    const onTouch = ({ clientX, clientY }) => {
      const box = rootRef.current?.getBoundingClientRect();
      if (!box?.width) return;
      const far = (d) => Math.max(-1, Math.min(1, d / 140));
      const [x, y] = [far(clientX - box.left - box.width * 0.4), far(clientY - box.top - box.height * 0.25)];
      // Nobody reacts at once, and six of them on one screen must not turn in unison
      clearTimeout(timer);
      timer = setTimeout(() => actorRef.current?.glance(x, y), 30 + Math.random() * 120);
    };
    window.addEventListener('pointerdown', onTouch, { passive: true });
    return () => { clearTimeout(timer); window.removeEventListener('pointerdown', onTouch); };
  }, [mood, onScreen, reduced]);

  useEffect(() => {
    if (handledTap.current === tapCount) return;
    handledTap.current = tapCount;
    actorRef.current?.greet();
  }, [tapCount]);

  const { layers, pivots, halo } = rig;
  const traits = TRAITS[id];
  const smile = SMILES[id];
  const accessory = worn && <Accessory key={worn} id={id} name={worn} isNew={worn !== wornAtFirst.current} />;
  const vars = {
    '--rig-breath': `${traits.breath}s`,
    '--rig-depth': traits.depth,
    '--rig-sway': `${traits.sway}s`,
    '--rig-tail-a': `${traits.tail[0]}deg`,
    '--rig-tail-b': `${traits.tail[1]}deg`,
    '--rig-tilt': `${traits.tilt}deg`,
    '--rig-lean': `${traits.lean}deg`
  };

  return (
    <span ref={rootRef} className={`bt-rig is-${mood}${onScreen ? '' : ' is-paused'}`} style={vars}>
      <span ref={part('hop')} className="bt-rig-part" style={{ transformOrigin: '50% 94%' }}>
        <span className="bt-rig-part bt-rig-lean">
          <span ref={part('body')} className="bt-rig-part" style={{ transformOrigin: '50% 94%' }}>
            {layers.tail && (
              <span className="bt-rig-part bt-rig-tail" style={{ transformOrigin: pct(pivots.tail) }}>
                <span ref={part('tail')} className="bt-rig-part" style={{ transformOrigin: pct(pivots.tail) }}>
                  <Art shapes={layers.tail} halo={halo.tail} />
                </span>
              </span>
            )}
            <span className="bt-rig-part bt-rig-breath">
              <span className="bt-rig-part"><Art shapes={layers.body} halo={halo.body} /></span>
              <span className="bt-rig-part bt-rig-pose" style={{ transformOrigin: pct(traits.neck) }}>
                <span ref={part('head')} className="bt-rig-part" style={{ transformOrigin: pct(traits.neck) }}>
                  <Art shapes={layers.head} halo={halo.head} />
                  {worn === 'beret' && accessory /* the ears come through it */}
                  {layers.ears.map((ear, i) => (
                    <span key={i} ref={part(`ear${i}`)} className="bt-rig-part" style={{ transformOrigin: pct(pivots.ears[i]) }}>
                      <Art shapes={ear} />
                    </span>
                  ))}
                  <span ref={part('gaze')} className="bt-rig-part">
                    <span ref={part('open')} className="bt-rig-part bt-rig-open" style={{ transformOrigin: pct(pivots.eyes) }}>
                      <Art shapes={layers.eyes} />
                    </span>
                    <span ref={part('closed')} className="bt-rig-part bt-rig-closed" style={{ transformOrigin: pct(pivots.eyes) }}>
                      <Art shapes={layers.closed} />
                    </span>
                  </span>
                  {smile && (
                    <span ref={part('smile')} className="bt-rig-part bt-rig-smile">
                      <Art>
                        <path d={smile.d} fill="none" stroke={smile.color} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
                      </Art>
                    </span>
                  )}
                  {worn === 'flower' && accessory}
                </span>
              </span>
              <span ref={part('knot')} className="bt-rig-part" style={{ transformOrigin: KNOT_PIVOT[id] }}>
                <Art shapes={layers.knot} />
              </span>
              <span className="bt-rig-part"><Art shapes={layers.scarf} /></span>
              {worn === 'medal' && accessory}
            </span>
          </span>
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
