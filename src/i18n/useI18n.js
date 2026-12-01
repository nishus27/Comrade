import { useCallback } from 'react';
import { useAppState } from '../state/AppStateProvider.jsx';
import { translate } from './translate.js';

export function useI18n() {
  const { preferences } = useAppState();
  const t = useCallback(
    (key, vars) => translate(preferences.language, key, vars),
    [preferences.language],
  );
  return { t, language: preferences.language };
}
