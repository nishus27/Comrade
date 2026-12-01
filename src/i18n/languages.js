export const LANGUAGES = [
  { id: 'en-IN', nativeName: 'English', englishName: 'English' },
  { id: 'hi-IN', nativeName: 'हिंदी', englishName: 'Hindi' },
  { id: 'mr-IN', nativeName: 'मराठी', englishName: 'Marathi' },
];

export const DEFAULT_LANGUAGE = 'en-IN';

export function isSupportedLanguage(language) {
  return LANGUAGES.some((item) => item.id === language);
}

export function getLanguage(language) {
  return LANGUAGES.find((item) => item.id === language) ?? LANGUAGES[0];
}
