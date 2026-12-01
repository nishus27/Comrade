import { normalizeUtterance } from '../intent/IntentRecognition.js';

/** The phrase the foreground session waits for. Matching it is not a separate wake-word model. */
export const WAKE_PHRASE = 'Hey Comrade';

export const WAKE_ENGINE = Object.freeze({
  id: 'vosk-phrase-spotter',
  prototype: true,
  dedicatedModel: false,
  local: true,
  foregroundOnly: true,
  audioLeavesDevice: false,
  worksWhenClosed: false,
  worksWhenLocked: false,
  worksInBackground: false,
  verifiedLanguages: Object.freeze(['en-IN']),
});

const ENGLISH_WAKE_PHRASES = Object.freeze([
  'hey comrade',
  'stop listening',
  'go to sleep',
  'wake up',
  'repeat',
  'stop speaking',
]);

export function isWakePhrase(text) {
  return normalizeUtterance(text).includes('hey comrade');
}

/**
 * Phrase list for the English wake model only.
 * Command mode uses the full speech model for the selected language, so this returns null.
 * A failed grammar must fall back to the full model plus a software phrase check.
 */
export function spotterGrammar(mode) {
  if (mode === 'command') return null;
  const limited = mode === 'sleep' ? ENGLISH_WAKE_PHRASES.filter((phrase) => phrase !== 'go to sleep') : ENGLISH_WAKE_PHRASES;
  return JSON.stringify([...limited, '[unk]']);
}
