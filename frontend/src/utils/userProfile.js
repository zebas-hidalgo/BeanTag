/**
 * Everyday vs Barista Pro profile preferences & human-friendly measurement cues.
 * Stored locally in localStorage so guests get instant personalization before signup.
 */

import { getActiveCompanionId, setActiveCompanionId } from './companions';

const PROFILE_KEY = 'beantag-brew-profile';
const EXPERT_KEY = 'beantag-expert-mode';

export const DEFAULT_BREW_PROFILE = {
  completed: false,
  method: 'Prensa Francesa',
  grinderMode: 'specialty', // 'specialty' | 'preground'
  measurement: 'everyday', // 'everyday' | 'precision'
  cupStyle: 'balanced', // 'clarity' | 'balanced' | 'body'
  companion: 'cat' // 'cat' | 'fox' | 'shiba' | 'owl'
};

export function emitProfileChanged() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('beantag-profile-changed'));
  }
}

export function getUserBrewProfile() {
  if (typeof localStorage === 'undefined') return { ...DEFAULT_BREW_PROFILE };
  try {
    const raw = localStorage.getItem(PROFILE_KEY);
    if (!raw) return { ...DEFAULT_BREW_PROFILE };
    const parsed = JSON.parse(raw);
    const merged = {
      ...DEFAULT_BREW_PROFILE,
      ...(parsed && typeof parsed === 'object' ? parsed : {})
    };
    merged.grinderMode = merged.grinderMode === 'preground' ? 'preground' : 'specialty';
    merged.companion = merged.companion || getActiveCompanionId();
    return merged;
  } catch (_) {
    return { ...DEFAULT_BREW_PROFILE };
  }
}

export function saveUserBrewProfile(partial) {
  const prev = getUserBrewProfile();
  const next = {
    ...prev,
    ...(partial && typeof partial === 'object' ? partial : {})
  };
  next.grinderMode = next.grinderMode === 'preground' ? 'preground' : 'specialty';
  if (partial && partial.companion) {
    next.companion = setActiveCompanionId(partial.companion);
  }
  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem(PROFILE_KEY, JSON.stringify(next));
      if (next.measurement === 'precision') {
        if (localStorage.getItem(EXPERT_KEY) === null) {
          localStorage.setItem(EXPERT_KEY, '1');
        }
      }
    } catch (_) {}
  }
  emitProfileChanged();
  return next;
}

export function isExpertMode() {
  if (typeof localStorage === 'undefined') return false;
  try {
    const explicit = localStorage.getItem(EXPERT_KEY);
    if (explicit === '1' || explicit === 'true') return true;
    if (explicit === '0' || explicit === 'false') return false;
    // Preserve Pro experience automatically for returning specialty baristas
    if (localStorage.getItem('beantag-grinder') || localStorage.getItem('beantag-v4-2027-seen')) {
      return true;
    }
    return false;
  } catch (_) {
    return false;
  }
}

export function setExpertMode(enabled) {
  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem(EXPERT_KEY, enabled ? '1' : '0');
    } catch (_) {}
  }
  emitProfileChanged();
  return Boolean(enabled);
}

/**
 * Translates coffee dose (g) into heaped tablespoons (~7.5g per tbsp).
 */
export function gramsToSpoonsLabel(grams) {
  const g = parseFloat(grams);
  if (!Number.isFinite(g) || g <= 0) return '';
  const spoons = g / 7.5;
  const rounded = Math.round(spoons * 2) / 2;
  const countStr = Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1).replace('.', ',');
  const unit = rounded === 1 ? 'cda colmada' : 'cdas colmadas';
  return `${countStr} ${unit} (~${Math.round(g)}g)`;
}

/**
 * Translates ml water into everyday cups (200 ml per standard cup, aligned with QuickBrewView).
 */
export function waterToCupsLabel(ml) {
  const w = parseFloat(ml);
  if (!Number.isFinite(w) || w <= 0) return '';
  if (w <= 80) return `Tacita concentrada (${Math.round(w)} ml)`;
  const cups = w / 200;
  const rounded = Math.max(0.5, Math.round(cups * 2) / 2);
  const countStr = Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1).replace('.', ',');
  const label = rounded === 1 ? '1 taza' : `${countStr} tazas`;
  return `${label} (${Math.round(w)} ml)`;
}

/**
 * Translates numeric °C into everyday kettle cues without a thermometer.
 */
export function tempToEverydayCue(tempC) {
  const t = parseFloat(tempC);
  if (!Number.isFinite(t) || t <= 0) return '';
  if (t >= 95) return `Recién hervida (~${Math.round(t)}°C)`;
  if (t >= 91) return `Hierve y espera 1 min (~${Math.round(t)}°C)`;
  return `Hierve y espera 2 min (~${Math.round(t)}°C)`;
}
