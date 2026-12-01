import { messages as enIN } from './locales/en-IN.js';
import { messages as hiIN } from './locales/hi-IN.js';
import { messages as mrIN } from './locales/mr-IN.js';
import { DEFAULT_LANGUAGE } from './languages.js';

export const dictionaries = {
  'en-IN': enIN,
  'hi-IN': hiIN,
  'mr-IN': mrIN,
};

export function translate(language, key, vars = {}) {
  const dictionary = dictionaries[language] ?? dictionaries[DEFAULT_LANGUAGE];
  const template = dictionary[key] ?? dictionaries[DEFAULT_LANGUAGE][key];
  if (typeof template !== 'string') return key;
  return template.replace(/\{(\w+)\}/g, (_match, name) => {
    const value = vars[name];
    return value === undefined || value === null ? '' : String(value);
  });
}
