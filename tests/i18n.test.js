import { describe, expect, it } from 'vitest';
import { dictionaries, translate } from '../src/i18n/translate.js';
import { LANGUAGES } from '../src/i18n/languages.js';

describe('translations', () => {
  it('uses the same keys for English, Hindi, and Marathi', () => {
    const [english, ...others] = Object.values(dictionaries);
    const keys = Object.keys(english).sort();
    expect(keys.length).toBeGreaterThan(50);
    for (const dictionary of others) {
      expect(Object.keys(dictionary).sort()).toEqual(keys);
    }
  });

  it('falls back to English for an unknown language and fills placeholders', () => {
    expect(translate('fr-FR', 'welcome.title')).toBe('Welcome');
    expect(translate('hi-IN', 'language.changed', { language: 'हिन्दी' })).toBe('भाषा हिन्दी पर सेट की गई।');
  });

  it('offers the three supported language identifiers', () => {
    expect(LANGUAGES.map((language) => language.id)).toEqual(['en-IN', 'hi-IN', 'mr-IN']);
  });
});
