import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { isSupportedLanguage } from '../i18n/languages.js';
import { PermissionService } from '../services/permissions/PermissionService.js';
import {
  applyDocumentPreferences,
  initialPreferences,
  loadPreferences,
  sanitizePreferences,
  savePreferences,
} from './preferences.js';

const AppStateContext = createContext(null);

export function useAppState() {
  const value = useContext(AppStateContext);
  if (!value) {
    throw new Error('useAppState must be used within AppStateProvider.');
  }
  return value;
}

export function AppStateProvider({ children, permissionService }) {
  const permissionsRef = useRef(permissionService ?? null);
  if (!permissionsRef.current) {
    permissionsRef.current = new PermissionService();
  }

  const [preferences, setPreferences] = useState(initialPreferences);
  const [shouldPersist, setShouldPersist] = useState(() => loadPreferences() !== null);
  const [storageWarning, setStorageWarning] = useState(false);
  const [permissionStatus, setPermissionStatus] = useState({
    camera: 'unknown',
    microphone: 'unknown',
  });
  const [permissionPending, setPermissionPending] = useState(null);

  useEffect(() => {
    applyDocumentPreferences(preferences);
  }, [preferences]);

  useEffect(() => {
    if (!shouldPersist) return;
    const result = savePreferences(preferences);
    setStorageWarning(!result.ok);
  }, [preferences, shouldPersist]);

  useEffect(() => {
    let cancelled = false;
    const service = permissionsRef.current;
    Promise.all([service.query('camera'), service.query('microphone')]).then(([camera, microphone]) => {
      if (cancelled) return;
      setPermissionStatus({
        camera: camera.state,
        microphone: microphone.state,
      });
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const commit = useCallback((partial) => {
    setShouldPersist(true);
    setPreferences((current) => sanitizePreferences({ ...current, ...partial }));
  }, []);

  const setLanguage = useCallback(
    (language) => {
      if (!isSupportedLanguage(language)) return;
      document.documentElement.lang = language;
      commit({ language });
    },
    [commit],
  );

  const requestPermission = useCallback(async (kind) => {
    setPermissionPending(kind);
    try {
      const result = await permissionsRef.current.request(kind);
      setPermissionStatus((current) => ({ ...current, [kind]: result.state }));
      return result;
    } finally {
      setPermissionPending(null);
    }
  }, []);

  const queryPermission = useCallback((kind) => permissionsRef.current.query(kind), []);

  const notePermission = useCallback((kind, state) => {
    if (kind !== 'camera' && kind !== 'microphone') return;
    setPermissionStatus((current) => (current[kind] === state ? current : { ...current, [kind]: state }));
  }, []);

  const completeOnboarding = useCallback(() => {
    commit({ onboardingComplete: true });
  }, [commit]);

  const resetSetup = useCallback(() => {
    commit({ onboardingComplete: false });
  }, [commit]);

  const value = useMemo(
    () => ({
      preferences,
      storageWarning,
      permissionStatus,
      permissionPending,
      setLanguage,
      setSpeechRate: (speechRate) => commit({ speechRate }),
      setTextScale: (textScale) => commit({ textScale }),
      setReduceMotion: (reduceMotion) => commit({ reduceMotion }),
      setExtraContrast: (extraContrast) => commit({ extraContrast }),
      setInactivityReminder: (inactivityReminder) => commit({ inactivityReminder }),
      requestPermission,
      queryPermission,
      notePermission,
      completeOnboarding,
      resetSetup,
    }),
    [
      preferences,
      storageWarning,
      permissionStatus,
      permissionPending,
      setLanguage,
      requestPermission,
      queryPermission,
      notePermission,
      completeOnboarding,
      resetSetup,
      commit,
    ],
  );

  return <AppStateContext.Provider value={value}>{children}</AppStateContext.Provider>;
}
