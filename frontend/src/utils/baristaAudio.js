/**
 * Barista Audio Synthesizer & Screen Wake Lock Utility
 * Uses native Web Audio API to produce pleasant barista timer feedback tones
 * without external audio asset dependencies, and controls Screen Wake Lock for mobile brewing.
 */
import { apiUrl } from './api.js';

let audioCtx = null;

/**
 * Lazily retrieves or instantiates a singleton AudioContext instance.
 * Automatically attempts to resume if in suspended state.
 * @returns {AudioContext|null}
 */
export function getAudioContext() {
  if (typeof window === 'undefined') return null;

  const AudioContextClass = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextClass) return null;

  if (!audioCtx) {
    try {
      audioCtx = new AudioContextClass();
    } catch (err) {
      console.warn('Failed to initialize AudioContext:', err);
      return null;
    }
  }

  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }

  return audioCtx;
}

/**
 * Internal helper to schedule a tone with a smooth attack and decay envelope
 * to avoid acoustic pops and clicks.
 */
function scheduleTone(ctx, frequency, startTime, duration, type = 'sine', volume = 0.15) {
  try {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(frequency, startTime);

    const attack = Math.min(0.01, duration * 0.25);
    const targetVolume = Math.min(1.0, Math.max(0.0001, volume));

    // Envelope: ramp up from silence then exponential decay
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.exponentialRampToValueAtTime(targetVolume, startTime + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.onended = () => {
      try {
        osc.disconnect();
        gain.disconnect();
      } catch (_) {}
    };

    osc.start(startTime);
    osc.stop(startTime + duration + 0.05);
  } catch (err) {
    console.warn('Error scheduling tone:', err);
  }
}

/**
 * Plays a single synthesized tone with smooth envelope.
 * Defensive against SSR and environments without Web Audio.
 * 
 * @param {number} [frequency=440] Tone frequency in Hz
 * @param {number} [duration=0.1] Duration in seconds
 * @param {OscillatorType} [type='sine'] Oscillator waveform type
 * @param {number} [volume=0.15] Peak volume
 */
export function playBeep(frequency = 440, duration = 0.1, type = 'sine', volume = 0.15) {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;

    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }

    scheduleTone(ctx, frequency, ctx.currentTime, duration, type, volume);
  } catch (err) {
    console.warn('playBeep error:', err);
  }
}

/**
 * Plays a short 440Hz beep (0.08s) for countdown markers (3-2-1).
 */
export function playCountdownBeep() {
  playBeep(440, 0.08, 'sine', 0.15);
}

/**
 * Plays a two-tone chime (587.33 Hz [D5] -> 880 Hz [A5], 0.12s each)
 * to signal valve position adjustments or transitioning to the next pour stage.
 */
export function playPhaseChime() {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;

    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }

    const now = ctx.currentTime;
    scheduleTone(ctx, 587.33, now, 0.12, 'sine', 0.15);
    scheduleTone(ctx, 880.0, now + 0.12, 0.12, 'sine', 0.15);
  } catch (err) {
    console.warn('playPhaseChime error:', err);
  }
}

/**
 * Plays a major triad chord arpeggio (523.25 Hz [C5] -> 659.25 Hz [E5] -> 783.99 Hz [G5])
 * to celebrate extraction completion.
 */
export function playSuccessChime() {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;

    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }

    const now = ctx.currentTime;
    scheduleTone(ctx, 523.25, now, 0.18, 'sine', 0.15);
    scheduleTone(ctx, 659.25, now + 0.12, 0.18, 'sine', 0.15);
    scheduleTone(ctx, 783.99, now + 0.24, 0.35, 'sine', 0.15);
  } catch (err) {
    console.warn('playSuccessChime error:', err);
  }
}

/**
 * Requests a screen wake lock to keep display awake during brewing.
 * Completely safe against unsupporting platforms or permission denials.
 * 
 * @returns {Promise<WakeLockSentinel|null>} Active sentinel or null
 */
export async function requestScreenWakeLock() {
  if (typeof navigator === 'undefined' || !('wakeLock' in navigator)) {
    return null;
  }

  try {
    const sentinel = await navigator.wakeLock.request('screen');
    return sentinel;
  } catch (err) {
    console.warn('Screen wake lock request failed or denied:', err);
    return null;
  }
}

/**
 * Safely releases an active screen wake lock sentinel.
 * 
 * @param {WakeLockSentinel|null} sentinel
 */
export async function releaseScreenWakeLock(sentinel) {
  if (!sentinel) return;

  try {
    if (!sentinel.released && typeof sentinel.release === 'function') {
      await sentinel.release();
    }
  } catch (err) {
    console.warn('Screen wake lock release failed:', err);
  }
}

/**
 * Real-Time Barista Voice Coach
 * Prefers preloaded Neural Gemini TTS (WAV played through iOS-safe AudioContext)
 * and falls back seamlessly to the highest-quality Spanish Web Speech voice.
 */
let cachedVoices = [];
const neuralArrayBufferCache = new Map();
const neuralInflightFetches = new Map();
const NEURAL_CACHE_MAX = 40;
let activeVoiceSource = null;
let speechRequestSeq = 0;
let neuralUnavailableUntil = 0;

if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
  try {
    const updateVoices = () => {
      try {
        cachedVoices = window.speechSynthesis.getVoices() || [];
      } catch (_) {}
    };
    updateVoices();
    window.speechSynthesis.onvoiceschanged = updateVoices;
  } catch (_) {}
}

/**
 * Ranks available SpeechSynthesis voices, strictly requiring Spanish (`es*`)
 * and prioritizing Premium/Enhanced/Siri/Natural Latin-American Spanish voices
 * while penalizing robotic Compact/novelty voices.
 */
export function pickBestSpanishVoice(voices = []) {
  if (!Array.isArray(voices) || voices.length === 0) return null;
  const spanishVoices = voices.filter(v =>
    v && typeof v.lang === 'string' && v.lang.trim().toLowerCase().startsWith('es')
  );
  if (spanishVoices.length === 0) return null;

  let bestVoice = null;
  let bestScore = -Infinity;

  for (const v of spanishVoices) {
    const name = String(v.name || '');
    const lang = String(v.lang || '');
    let score = 0;

    if (/premium|enhanced|mejorada|natural|neural|siri|online/i.test(name)) score += 100;
    if (/google|paulina|m[oó]nica|jorge|luciana|camila|elena|dalia|catalina|lorenzo|sabina/i.test(name)) score += 40;
    if (/^es-(cl|419|mx|ar|co|pe|uy)/i.test(lang)) score += 25;
    else if (/^es-es/i.test(lang)) score += 15;
    if (/compact|espeak|fred|zarvox|eddy|flo|grandma|grandpa|reed|rocko|sandy|shelley/i.test(name)) score -= 80;
    if (v.localService === false) score += 10;

    if (score > bestScore) {
      bestScore = score;
      bestVoice = v;
    }
  }

  return bestVoice;
}

function stopActiveVoiceSource() {
  if (activeVoiceSource) {
    try {
      activeVoiceSource.onended = null;
      activeVoiceSource.stop(0);
    } catch (_) {}
    try {
      activeVoiceSource.disconnect();
    } catch (_) {}
    activeVoiceSource = null;
  }
}

function resolveTtsEndpointUrl() {
  try {
    return apiUrl('api/ai/tts');
  } catch (_) {
    return '/api/ai/tts';
  }
}

function rememberNeuralBuffer(cacheKey, buf) {
  if (!buf || buf.byteLength === 0) return;
  if (neuralArrayBufferCache.has(cacheKey)) {
    neuralArrayBufferCache.delete(cacheKey);
  } else if (neuralArrayBufferCache.size >= NEURAL_CACHE_MAX) {
    const oldest = neuralArrayBufferCache.keys().next().value;
    if (oldest !== undefined) neuralArrayBufferCache.delete(oldest);
  }
  neuralArrayBufferCache.set(cacheKey, buf);
}

async function fetchNeuralTtsBuffer(text, voice = 'Kore') {
  if (typeof window === 'undefined' || typeof fetch !== 'function') return null;
  if (Date.now() < neuralUnavailableUntil) return null;

  let token = '';
  let geminiKey = '';
  try {
    token = (localStorage.getItem('beantag-token') || '').trim();
    geminiKey = (localStorage.getItem('gemini-key') || '').trim();
  } catch (_) {}

  if (!token) return null;

  const cleanText = String(text || '').trim();
  if (cleanText.length < 2 || cleanText.length > 320) return null;
  const cacheKey = `${voice}::${cleanText}`;

  const cached = neuralArrayBufferCache.get(cacheKey);
  if (cached) {
    // Refresh LRU order
    neuralArrayBufferCache.delete(cacheKey);
    neuralArrayBufferCache.set(cacheKey, cached);
    return cached;
  }

  if (neuralInflightFetches.has(cacheKey)) {
    return neuralInflightFetches.get(cacheKey);
  }

  const reqPromise = (async () => {
    try {
      const res = await fetch(resolveTtsEndpointUrl(), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
          ...(geminiKey ? { 'x-gemini-key': geminiKey } : {})
        },
        body: JSON.stringify({ text: cleanText, voice })
      });

      if (res.status === 401 || res.status === 503) {
        neuralUnavailableUntil = Date.now() + 5 * 60 * 1000;
        return null;
      }
      if (!res.ok) return null;

      const buf = await res.arrayBuffer();
      if (!buf || buf.byteLength < 64) return null;
      rememberNeuralBuffer(cacheKey, buf);
      return buf;
    } catch (_) {
      return null;
    } finally {
      neuralInflightFetches.delete(cacheKey);
    }
  })();

  neuralInflightFetches.set(cacheKey, reqPromise);
  return reqPromise;
}

function speakWithWebSpeech(text, options = {}) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    const synth = window.speechSynthesis;
    synth.cancel();

    const utterance = new SpeechSynthesisUtterance(text);
    const voices = cachedVoices.length ? cachedVoices : (synth.getVoices ? synth.getVoices() : []);
    const chosenVoice = pickBestSpanishVoice(voices);

    if (chosenVoice) {
      utterance.voice = chosenVoice;
      utterance.lang = chosenVoice.lang || 'es-CL';
    } else {
      utterance.lang = 'es-CL';
    }

    utterance.rate = options.rate || 0.96;
    utterance.pitch = options.pitch || 1.0;
    utterance.volume = options.volume !== undefined ? options.volume : 1.0;

    synth.speak(utterance);
  } catch (err) {
    console.warn('speakWithWebSpeech error:', err);
  }
}

async function playBufferViaAudioContext(arrayBuffer, volume = 1.0, seq) {
  const ctx = getAudioContext();
  if (!ctx || !arrayBuffer) return false;
  if (ctx.state === 'suspended') {
    await ctx.resume().catch(() => {});
  }
  const cloned = arrayBuffer.slice(0);
  const decoded = await new Promise((resolve, reject) => {
    const maybePromise = ctx.decodeAudioData(cloned, resolve, reject);
    if (maybePromise && typeof maybePromise.then === 'function') {
      maybePromise.then(resolve, reject);
    }
  });
  if (seq !== speechRequestSeq) return true; // Superseded by newer utterance/cancel

  stopActiveVoiceSource();
  const source = ctx.createBufferSource();
  const gainNode = ctx.createGain();
  gainNode.gain.setValueAtTime(Math.max(0, Math.min(1, volume)), ctx.currentTime);
  source.buffer = decoded;
  source.connect(gainNode);
  gainNode.connect(ctx.destination);
  source.onended = () => {
    if (activeVoiceSource === source) activeVoiceSource = null;
  };
  activeVoiceSource = source;
  source.start(0);
  return true;
}

/**
 * Preloads unique barista stage guidance lines in background (max 2 concurrent)
 * so transitions during brewing start with 0 ms latency.
 */
export async function preloadBaristaSpeech(texts = [], options = {}) {
  if (!Array.isArray(texts) || texts.length === 0) return;
  if (Date.now() < neuralUnavailableUntil) return;
  const voice = options.voice || 'Kore';
  const unique = [...new Set(texts.map(t => String(t || '').trim()).filter(t => t.length >= 2 && t.length <= 320))];
  if (unique.length === 0) return;

  const queue = [...unique];
  const workers = Array.from({ length: Math.min(2, queue.length) }, async () => {
    while (queue.length > 0) {
      if (Date.now() < neuralUnavailableUntil) break;
      const nextText = queue.shift();
      if (nextText) {
        await fetchNeuralTtsBuffer(nextText, voice);
      }
    }
  });
  await Promise.all(workers);
}

/**
 * Speaks barista guidance instructions in real time.
 * Uses preloaded/fast Gemini neural audio first, falling back to Web Speech.
 * @param {string} text Message to speak
 * @param {object} [options] Voice options (rate, pitch, volume, voice)
 */
export function speakBaristaGuidance(text, options = {}) {
  if (typeof window === 'undefined' || !text || typeof text !== 'string') return;
  const cleanText = text.trim();
  if (!cleanText) return;

  const seq = ++speechRequestSeq;
  const voice = options.voice || 'Kore';
  const volume = options.volume !== undefined ? options.volume : 1.0;

  stopActiveVoiceSource();
  if ('speechSynthesis' in window) {
    try { window.speechSynthesis.cancel(); } catch (_) {}
  }

  const cacheKey = `${voice}::${cleanText}`;
  const cached = neuralArrayBufferCache.get(cacheKey);
  if (cached) {
    playBufferViaAudioContext(cached, volume, seq).then((played) => {
      if (!played && seq === speechRequestSeq) speakWithWebSpeech(cleanText, options);
    }).catch(() => {
      if (seq === speechRequestSeq) speakWithWebSpeech(cleanText, options);
    });
    return;
  }

  let settled = false;
  const timeoutPromise = new Promise(resolve => setTimeout(() => resolve(null), 1800));

  Promise.race([fetchNeuralTtsBuffer(cleanText, voice), timeoutPromise])
    .then(async (buf) => {
      if (settled || seq !== speechRequestSeq) return;
      settled = true;
      if (buf) {
        const played = await playBufferViaAudioContext(buf, volume, seq);
        if (played) return;
      }
      if (seq === speechRequestSeq) {
        speakWithWebSpeech(cleanText, options);
      }
    })
    .catch(() => {
      if (!settled && seq === speechRequestSeq) {
        settled = true;
        speakWithWebSpeech(cleanText, options);
      }
    });
}

/**
 * Cancels any active or scheduled speech immediately.
 */
export function cancelSpeech() {
  speechRequestSeq++;
  stopActiveVoiceSource();
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
  } catch (_) {}
}

/**
 * Primes speech synthesis & Web Audio context on user gesture to bypass mobile browser restrictions.
 */
export function primeSpeechSynthesis() {
  getAudioContext();
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    const synth = window.speechSynthesis;
    if (synth.paused) synth.resume();
    cachedVoices = synth.getVoices() || [];
  } catch (_) {}
}

export default {
  getAudioContext,
  playBeep,
  playCountdownBeep,
  playPhaseChime,
  playSuccessChime,
  requestScreenWakeLock,
  releaseScreenWakeLock,
  pickBestSpanishVoice,
  preloadBaristaSpeech,
  speakBaristaGuidance,
  cancelSpeech,
  primeSpeechSynthesis,
};
