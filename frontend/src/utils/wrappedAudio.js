/**
 * Procedural Lo-Fi Cafe Soundtrack & SFX Engine (Web Audio API)
 * 100% offline, zero external audio assets, hardened for iOS Safari & Capacitor.
 */

const SLIDE_MOODS = [
  // 0: Intro — serene warm Aqua ambient pad (Cmaj9 -> Am9)
  { cutoff: 1400, drums: 0.15, arp: false, chords: [[261.63, 329.63, 392.0, 493.88, 587.33], [220.0, 261.63, 329.63, 392.0, 493.88]] },
  // 1: Ritual/Volumen — warm groove kicks in (Fmaj9 -> G6)
  { cutoff: 2100, drums: 0.75, arp: false, chords: [[174.61, 261.63, 329.63, 392.0], [196.0, 293.66, 329.63, 440.0]] },
  // 2: Ritmo y Racha — crisp morning pulse (Dm9 -> G13)
  { cutoff: 2400, drums: 0.85, arp: true, chords: [[146.83, 261.63, 329.63, 440.0], [196.0, 293.66, 329.63, 493.88]] },
  // 3: Método Rey — confident lo-fi pocket (Am9 -> Fmaj9)
  { cutoff: 2600, drums: 0.9, arp: false, chords: [[220.0, 329.63, 392.0, 493.88], [174.61, 261.63, 329.63, 440.0]] },
  // 4: Mapa Orígenes — wide atmospheric Rhodes + sparkle (Em7 -> Am9)
  { cutoff: 3000, drums: 0.65, arp: true, chords: [[164.81, 246.94, 293.66, 392.0], [220.0, 261.63, 329.63, 493.88]] },
  // 5: Sabores / ADN — bright fruity fifths (Fmaj9 -> Em7)
  { cutoff: 3400, drums: 0.85, arp: true, chords: [[174.61, 261.63, 329.63, 440.0], [164.81, 246.94, 293.66, 392.0]] },
  // 6: Mejor Taza — rich golden highlight (Dmaj9 -> Gmaj7)
  { cutoff: 3200, drums: 0.7, arp: true, chords: [[146.83, 277.18, 329.63, 440.0], [196.0, 293.66, 369.99, 493.88]] },
  // 7: Clímax Arquetipo & Share — full warm resolution (Cmaj9 -> Fmaj9)
  { cutoff: 3600, drums: 0.95, arp: true, chords: [[261.63, 329.63, 392.0, 493.88, 587.33], [174.61, 261.63, 329.63, 440.0, 523.25]] }
];

export function createWrappedAudioEngine() {
  let ctx = null;
  let masterGain = null;
  let masterFilter = null;
  let noiseBuffer = null;
  let schedulerId = null;
  let started = false;
  let muted = false;
  let currentSlide = 0;
  let stepIndex = 0;
  let nextNoteTime = 0;
  let energyValue = 0;
  let lastEnergyTick = 0;
  let visHandler = null;

  const STEP_SECONDS = 60 / 82 / 2; // 82 BPM eighth-note grid (~0.365s)

  const boostEnergy = (amt) => {
    energyValue = Math.min(1, Math.max(energyValue, amt));
  };

  const cleanupNodes = (...nodes) => {
    nodes.forEach((n) => {
      try { n.disconnect(); } catch (_) {}
    });
  };

  const ensureContext = () => {
    if (typeof window === 'undefined') return null;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    if (!ctx) {
      ctx = new AC();
      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = -16;
      compressor.ratio.value = 4;

      masterFilter = ctx.createBiquadFilter();
      masterFilter.type = 'lowpass';
      masterFilter.frequency.value = SLIDE_MOODS[0].cutoff;
      masterFilter.Q.value = 0.7;

      masterGain = ctx.createGain();
      masterGain.gain.value = muted ? 0 : 0.22;

      masterFilter.connect(compressor);
      compressor.connect(masterGain);
      masterGain.connect(ctx.destination);

      const len = Math.floor(ctx.sampleRate * 0.25);
      noiseBuffer = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < len; i += 1) {
        data[i] = Math.random() * 2 - 1;
      }
    }
    return ctx;
  };

  // iOS Safari hardware unlock using an explicit 1-sample silent source
  const unlockIosSample = (ac) => {
    try {
      const b = ac.createBuffer(1, 1, 22050);
      const s = ac.createBufferSource();
      s.buffer = b;
      s.connect(ac.destination);
      s.onended = () => cleanupNodes(s);
      s.start(0);
    } catch (_) {}
  };

  const playChord = (time, freqs, duration) => {
    if (!ctx || !masterFilter || !Array.isArray(freqs)) return;
    freqs.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = idx === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, time);
      osc.detune.setValueAtTime(idx % 2 === 0 ? -4 : 4, time);

      const peak = idx === 0 ? 0.14 : 0.085;
      g.gain.setValueAtTime(0.0001, time);
      g.gain.linearRampToValueAtTime(peak, time + 0.035);
      g.gain.exponentialRampToValueAtTime(0.0001, time + duration);

      osc.connect(g);
      g.connect(masterFilter);
      osc.onended = () => cleanupNodes(osc, g);
      osc.start(time);
      osc.stop(time + duration + 0.04);
    });
  };

  const playBass = (time, rootFreq, duration) => {
    if (!ctx || !masterFilter) return;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(rootFreq * 0.5, time);
    g.gain.setValueAtTime(0.0001, time);
    g.gain.linearRampToValueAtTime(0.24, time + 0.025);
    g.gain.exponentialRampToValueAtTime(0.0001, time + duration);
    osc.connect(g);
    g.connect(masterFilter);
    osc.onended = () => cleanupNodes(osc, g);
    osc.start(time);
    osc.stop(time + duration + 0.04);
  };

  const playKick = (time, level) => {
    if (!ctx || !masterFilter || level <= 0.05) return;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(115, time);
    osc.frequency.exponentialRampToValueAtTime(42, time + 0.11);
    g.gain.setValueAtTime(0.0001, time);
    g.gain.linearRampToValueAtTime(0.32 * level, time + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, time + 0.18);
    osc.connect(g);
    g.connect(masterFilter);
    osc.onended = () => cleanupNodes(osc, g);
    osc.start(time);
    osc.stop(time + 0.2);
  };

  const playBrushHat = (time, level, open = false) => {
    if (!ctx || !masterFilter || !noiseBuffer || level <= 0.05) return;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(5200, time);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, time);
    g.gain.linearRampToValueAtTime(0.065 * level, time + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, time + (open ? 0.12 : 0.05));
    src.connect(hp);
    hp.connect(g);
    g.connect(masterFilter);
    src.onended = () => cleanupNodes(src, hp, g);
    src.start(time);
    src.stop(time + 0.14);
  };

  const playBellNote = (time, freq, vol = 0.055) => {
    if (!ctx || !masterFilter) return;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq * 2, time);
    g.gain.setValueAtTime(0.0001, time);
    g.gain.linearRampToValueAtTime(vol, time + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, time + 0.45);
    osc.connect(g);
    g.connect(masterFilter);
    osc.onended = () => cleanupNodes(osc, g);
    osc.start(time);
    osc.stop(time + 0.48);
  };

  const scheduleStep = (step, time) => {
    const mood = SLIDE_MOODS[currentSlide] || SLIDE_MOODS[0];
    const barStep = step % 8;
    const chord = mood.chords[Math.floor((step % 16) / 8)] || mood.chords[0];

    if (barStep === 0) {
      playChord(time, chord, STEP_SECONDS * 7.4);
      playBass(time, chord[0], STEP_SECONDS * 3.8);
      playKick(time, mood.drums);
      boostEnergy(0.85);
    } else if (barStep === 3 || barStep === 6) {
      playKick(time, mood.drums * 0.65);
      boostEnergy(0.55);
    } else if (barStep === 4) {
      playBass(time, chord[0] * 1.5, STEP_SECONDS * 3.2);
      playBrushHat(time, mood.drums * 0.9, true);
      boostEnergy(0.45);
    }

    if (barStep % 2 === 1) {
      const swingOffset = 0.022;
      playBrushHat(time + swingOffset, mood.drums * 0.75, false);
    }

    if (mood.arp && (barStep === 2 || barStep === 5 || barStep === 7)) {
      const note = chord[(barStep + step) % chord.length];
      playBellNote(time, note, 0.045);
    }
  };

  const tickScheduler = () => {
    if (!ctx || !started || ctx.state !== 'running') return;
    // Anti-burst guard after Safari tab backgrounding / interruptions
    if (nextNoteTime < ctx.currentTime - 0.15) {
      nextNoteTime = ctx.currentTime + 0.04;
    }
    let catchup = 0;
    while (nextNoteTime < ctx.currentTime + 0.18 && catchup < 4) {
      scheduleStep(stepIndex, nextNoteTime);
      nextNoteTime += STEP_SECONDS;
      stepIndex += 1;
      catchup += 1;
    }
  };

  const attachVisibilityListener = () => {
    if (typeof document === 'undefined' || visHandler) return;
    visHandler = () => {
      if (!ctx || !started) return;
      if (document.hidden) {
        if (ctx.state === 'running') ctx.suspend().catch(() => {});
      } else {
        if (ctx.state === 'suspended' || ctx.state === 'interrupted') {
          ctx.resume()
            .then(() => {
              if (ctx) nextNoteTime = ctx.currentTime + 0.05;
            })
            .catch(() => {});
        }
      }
    };
    document.addEventListener('visibilitychange', visHandler);
  };

  const start = async () => {
    try {
      const ac = ensureContext();
      if (!ac) return false;
      unlockIosSample(ac);
      if (ac.state === 'suspended' || ac.state === 'interrupted') {
        await ac.resume();
      }
      if (!started) {
        started = true;
        stepIndex = 0;
        nextNoteTime = ac.currentTime + 0.04;
        schedulerId = window.setInterval(tickScheduler, 75);
        attachVisibilityListener();
      }
      if (masterGain) {
        masterGain.gain.cancelScheduledValues(ac.currentTime);
        masterGain.gain.setTargetAtTime(muted ? 0 : 0.22, ac.currentTime, 0.08);
      }
      return true;
    } catch (_) {
      return false;
    }
  };

  const setSlide = (idx) => {
    const safeIdx = Math.max(0, Math.min(SLIDE_MOODS.length - 1, Number(idx) || 0));
    currentSlide = safeIdx;
    if (ctx && masterFilter) {
      masterFilter.frequency.setTargetAtTime(SLIDE_MOODS[safeIdx].cutoff, ctx.currentTime, 0.25);
    }
  };

  const setMuted = (nextMuted) => {
    muted = Boolean(nextMuted);
    if (ctx && masterGain) {
      masterGain.gain.setTargetAtTime(muted ? 0 : 0.22, ctx.currentTime, 0.06);
    }
  };

  const isMuted = () => muted;

  const playSlideChime = (idx = 0) => {
    if (!ctx || !started || muted || ctx.state !== 'running') return;
    try {
      const mood = SLIDE_MOODS[idx] || SLIDE_MOODS[0];
      const baseFreq = mood.chords[0][2] || 392;
      const now = ctx.currentTime;
      playBellNote(now, baseFreq, 0.06);
      playBellNote(now + 0.07, baseFreq * 1.25, 0.05);
      boostEnergy(0.75);
    } catch (_) {}
  };

  const playSwipeWhoosh = (dir = 1) => {
    if (!ctx || !started || muted || !noiseBuffer || ctx.state !== 'running') return;
    try {
      const now = ctx.currentTime;
      const src = ctx.createBufferSource();
      src.buffer = noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.Q.value = 1.6;
      bp.frequency.setValueAtTime(dir >= 0 ? 520 : 1280, now);
      bp.frequency.exponentialRampToValueAtTime(dir >= 0 ? 1540 : 420, now + 0.16);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.055, now + 0.025);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.17);
      src.connect(bp);
      bp.connect(g);
      g.connect(masterFilter);
      src.onended = () => cleanupNodes(src, bp, g);
      src.start(now);
      src.stop(now + 0.18);
    } catch (_) {}
  };

  const playUiTick = () => {
    if (!ctx || !started || muted || ctx.state !== 'running') return;
    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(980, now);
      osc.frequency.exponentialRampToValueAtTime(420, now + 0.032);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.055, now + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.035);
      osc.connect(g);
      g.connect(masterFilter);
      osc.onended = () => cleanupNodes(osc, g);
      osc.start(now);
      osc.stop(now + 0.045);
    } catch (_) {}
  };

  const playRevealSparkle = () => {
    if (!ctx || !started || muted || ctx.state !== 'running') return;
    try {
      const notes = [523.25, 659.25, 783.99, 987.77, 1174.66];
      const now = ctx.currentTime;
      notes.forEach((f, i) => {
        playBellNote(now + i * 0.068, f * 0.5, 0.07);
      });
      boostEnergy(1.0);
    } catch (_) {}
  };

  const getEnergy = () => {
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const dt = lastEnergyTick ? Math.min(0.1, (now - lastEnergyTick) / 1000) : 0.016;
    lastEnergyTick = now;
    if (!started || muted || !ctx || ctx.state !== 'running') {
      energyValue = Math.max(0, energyValue - dt * 2.5);
      return 0.12;
    }
    energyValue = Math.max(0.08, energyValue - dt * 1.9);
    return energyValue;
  };

  const stop = () => {
    started = false;
    if (schedulerId) {
      clearInterval(schedulerId);
      schedulerId = null;
    }
    if (visHandler && typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', visHandler);
      visHandler = null;
    }
    if (ctx) {
      try {
        if (masterGain) {
          masterGain.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.04);
        }
        const closingCtx = ctx;
        ctx = null;
        masterGain = null;
        masterFilter = null;
        setTimeout(() => {
          closingCtx.close().catch(() => {});
        }, 160);
      } catch (_) {
        ctx = null;
      }
    }
  };

  return {
    start,
    setSlide,
    setMuted,
    isMuted,
    playSlideChime,
    playSwipeWhoosh,
    playUiTick,
    playRevealSparkle,
    getEnergy,
    stop
  };
}
