import { describe, expect, it } from 'vitest';
import {
  defaultPreferences,
  loadPreferences,
  sanitizePreferences,
  sanitizeSpeechRate,
  savePreferences,
  STORAGE_KEY,
} from '../src/state/preferences.js';

describe('preference storage', () => {
  it('rejects unsupported values', () => {
    expect(
      sanitizePreferences({
        language: 'fr-FR',
        onboardingComplete: 'yes',
        speechRate: 4,
        textScale: 'huge',
        reduceMotion: true,
        extraContrast: false,
      }),
    ).toEqual({
      ...defaultPreferences(),
      speechRate: 1.4,
      reduceMotion: true,
    });
  });

  it('rounds speech rate to one decimal inside the supported range', () => {
    expect(sanitizeSpeechRate(0.74)).toBe(0.7);
    expect(sanitizeSpeechRate(1.26)).toBe(1.3);
    expect(sanitizeSpeechRate('nope')).toBe(1);
  });

  it('returns null for corrupt storage and writes a sanitized copy', () => {
    const storage = memoryStorage({ [STORAGE_KEY]: '{not json' });
    expect(loadPreferences(storage)).toBeNull();

    const saved = savePreferences({ language: 'mr-IN', speechRate: 0.2 }, storage);
    expect(saved.ok).toBe(true);
    expect(loadPreferences(storage)).toMatchObject({
      language: 'mr-IN',
      speechRate: 0.7,
      onboardingComplete: false,
    });
  });

  it('reports a storage failure without throwing', () => {
    const storage = {
      setItem() {
        throw new Error('private mode');
      },
    };
    expect(savePreferences(defaultPreferences(), storage)).toEqual({
      ok: false,
      code: 'storage_unavailable',
    });
  });
});

function memoryStorage(seed = {}) {
  const values = new Map(Object.entries(seed));
  return {
    getItem(key) {
      return values.has(key) ? values.get(key) : null;
    },
    setItem(key, value) {
      values.set(key, value);
    },
  };
}
