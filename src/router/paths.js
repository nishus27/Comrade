import { initialPreferences } from '../state/preferences.js';

export const PATHS = {
  welcome: '/',
  onboarding: '/onboarding',
  home: '/home',
  settings: '/settings',
};

export function normalizePath(pathname) {
  if (!pathname) return PATHS.welcome;
  const withLeadingSlash = pathname.startsWith('/') ? pathname : `/${pathname}`;
  const withoutQuery = withLeadingSlash.split(/[?#]/)[0];
  if (withoutQuery.length > 1 && withoutQuery.endsWith('/')) {
    return withoutQuery.slice(0, -1);
  }
  return withoutQuery || PATHS.welcome;
}

export function screenFromPath(pathname) {
  return resolveScreen(normalizePath(pathname), import.meta.env.DEV);
}

/** `dev` is true only in the Vite development build. Production treats the OCR check as unknown. */
export function resolveScreen(path, dev) {
  if (dev && path === '/dev/ocr') return 'ocrTest';
  if (path === PATHS.onboarding) return 'onboarding';
  if (path === PATHS.home) return 'home';
  if (path === PATHS.settings) return 'settings';
  if (path === PATHS.welcome) return 'welcome';
  return 'notFound';
}

export function readInitialPath() {
  const current = normalizePath(window.location.pathname);
  const preferences = initialPreferences();
  if (preferences.onboardingComplete && current === PATHS.welcome) {
    window.history.replaceState({ path: PATHS.home }, '', PATHS.home);
    return PATHS.home;
  }
  return current;
}
