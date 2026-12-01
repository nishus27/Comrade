import { DEFAULT_LANGUAGE, isSupportedLanguage } from '../i18n/languages.js';

export const STORAGE_KEY = 'comrade.preferences.v1';
export const TEXT_SCALES = ['default', 'large', 'xlarge'];
export const MIN_SPEECH_RATE = 0.7;
export const MAX_SPEECH_RATE = 1.4;

export function defaultPreferences() {
  return {
    language: DEFAULT_LANGUAGE,
    onboardingComplete: false,
    speechRate: 1,
    textScale: 'default',
    reduceMotion: false,
    extraContrast: false,
    inactivityReminder: true,
  };
}

export function sanitizeSpeechRate(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return 1;
  const stepped = Math.round(number * 10) / 10;
  return Math.min(MAX_SPEECH_RATE, Math.max(MIN_SPEECH_RATE, stepped));
}

export function sanitizePreferences(input) {
  const defaults = defaultPreferences();
  if (!input || typeof input !== 'object') return defaults;
  return {
    language: isSupportedLanguage(input.language) ? input.language : defaults.language,
    onboardingComplete: input.onboardingComplete === true,
    speechRate: sanitizeSpeechRate(input.speechRate ?? defaults.speechRate),
    textScale: TEXT_SCALES.includes(input.textScale) ? input.textScale : defaults.textScale,
    reduceMotion: input.reduceMotion === true,
    extraContrast: input.extraContrast === true,
    inactivityReminder: input.inactivityReminder !== false,
  };
}

export function prefersReducedMotion() {
  return matchesMedia('(prefers-reduced-motion: reduce)');
}

export function prefersMoreContrast() {
  return matchesMedia('(prefers-contrast: more)');
}

export function loadPreferences(storage = defaultStorage()) {
  try {
    const raw = storage?.getItem(STORAGE_KEY);
    if (!raw) return null;
    return sanitizePreferences(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function savePreferences(preferences, storage = defaultStorage()) {
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(sanitizePreferences(preferences)));
    return { ok: true };
  } catch {
    return { ok: false, code: 'storage_unavailable' };
  }
}

export function initialPreferences() {
  const stored = loadPreferences();
  if (stored) return stored;
  return {
    ...defaultPreferences(),
    reduceMotion: prefersReducedMotion(),
    extraContrast: prefersMoreContrast(),
  };
}

export function applyDocumentPreferences(preferences) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.lang = preferences.language;
  root.dataset.textScale = preferences.textScale;
  root.dataset.reduceMotion = preferences.reduceMotion ? 'true' : 'false';
  root.dataset.contrast = preferences.extraContrast ? 'extra' : 'default';
}

function matchesMedia(query) {
  try {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
    return window.matchMedia(query).matches === true;
  } catch {
    return false;
  }
}

function defaultStorage() {
  if (typeof localStorage === 'undefined') return null;
  return localStorage;
}
