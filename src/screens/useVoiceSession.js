import { useCallback, useEffect, useRef, useState } from 'react';
import { useAnnounce } from '../a11y/Announcer.jsx';
import { useI18n } from '../i18n/useI18n.js';
import { createServices } from '../services/createServices.js';
import { createDetectionLoop } from '../services/vision/detectionLoop.js';
import { useAppState } from '../state/AppStateProvider.jsx';
import { displayDetailKey, displayStateKey } from './assistantDisplay.js';

const INITIAL_STATUS = {
  state: 'IDLE',
  listening: false,
  sessionActive: false,
  transcript: '',
  partial: '',
  lastResponse: '',
  lastResponseLanguage: 'en-IN',
  speech: null,
  error: null,
  canStart: true,
  canStopListening: false,
  canStopSpeaking: false,
  canStopReading: false,
  canRepeat: false,
  reading: { phase: 'idle', mode: null, quality: null, text: '', message: '', withheld: false, diagnostic: null },
};

export function useVoiceSession() {
  const { t } = useI18n();
  const announce = useAnnounce();
  const { preferences, requestPermission, queryPermission, notePermission, setLanguage } = useAppState();
  const permissionRef = useRef(requestPermission);
  const queryPermissionRef = useRef(queryPermission);
  const notePermissionRef = useRef(notePermission);
  const languageSetterRef = useRef(setLanguage);
  const rateRef = useRef(preferences.speechRate);
  const inactivityRef = useRef(preferences.inactivityReminder !== false);
  const internalLanguageChange = useRef(false);
  const assistantRef = useRef(null);
  const cameraRef = useRef(null);
  const detectionRef = useRef(null);
  const videoElementRef = useRef(null);
  const [status, setStatus] = useState(INITIAL_STATUS);
  const [cameraStatus, setCameraStatus] = useState({
    active: false,
    opening: false,
    error: null,
    label: '',
    facingMode: null,
    canSwitch: false,
  });
  const [detection, setDetection] = useState({
    cameraActive: false,
    modelStatus: 'idle',
    error: null,
    detections: [],
    imageWidth: 0,
    imageHeight: 0,
    delegate: null,
  });
  const [search, setSearch] = useState({
    active: false,
    phase: 'idle',
    requested: '',
    label: null,
    position: null,
    found: false,
    message: '',
  });
  const announcedState = useRef(null);
  const announcedReply = useRef(0);

  permissionRef.current = requestPermission;
  queryPermissionRef.current = queryPermission;
  notePermissionRef.current = notePermission;
  languageSetterRef.current = setLanguage;
  rateRef.current = preferences.speechRate;
  inactivityRef.current = preferences.inactivityReminder !== false;

  useEffect(() => {
    const services = createServices({
      permissions: {
        request: (kind) => permissionRef.current(kind),
        query: (kind) => queryPermissionRef.current(kind),
      },
      onLanguageChange: (language) => {
        internalLanguageChange.current = true;
        languageSetterRef.current(language);
      },
      getSpeechRate: () => rateRef.current,
      getInactivityEnabled: () => inactivityRef.current,
      language: preferences.language,
    });
    assistantRef.current = services.voiceAssistant;
    cameraRef.current = services.camera;
    detectionRef.current = services.objectDetection;
    if (videoElementRef.current) services.camera.attachVideo(videoElementRef.current);
    setStatus(services.voiceAssistant.getStatus());
    setCameraStatus(services.camera.getStatus());
    setDetection(services.objectDetection.getStatus());
    setSearch(services.objectSearch.getStatus());
    const unsubscribe = services.voiceAssistant.subscribe(setStatus);
    const unsubscribeDetection = services.objectDetection.subscribe(setDetection);
    const unsubscribeSearch = services.objectSearch.subscribe(setSearch);
    const unsubscribeCamera = services.camera.subscribe((next) => {
      setCameraStatus(next);
      if (next.active) notePermissionRef.current('camera', 'granted');
      else if (next.error?.code === 'permission_denied') notePermissionRef.current('camera', 'denied');
      else if (next.error) notePermissionRef.current('camera', 'unavailable');
    });
    return () => {
      unsubscribe();
      unsubscribeCamera();
      unsubscribeDetection();
      unsubscribeSearch();
      services.objectSearch.close();
      services.voiceAssistant.dispose();
      services.ocr.dispose?.();
      services.objectDetection.close();
      assistantRef.current = null;
      cameraRef.current = null;
      detectionRef.current = null;
    };
    // The assistant is created once for this visit. Leaving Home stops the microphone.
  }, []);

  useEffect(() => {
    if (internalLanguageChange.current) {
      internalLanguageChange.current = false;
      return;
    }
    assistantRef.current?.setCommandLanguage?.(preferences.language);
  }, [preferences.language]);

  useEffect(() => {
    assistantRef.current?.setInactivityEnabled?.(preferences.inactivityReminder !== false);
  }, [preferences.inactivityReminder]);

  useEffect(() => {
    const detector = detectionRef.current;
    const camera = cameraRef.current;
    if (!detector || !camera || !cameraStatus.active) {
      detector?.setCameraActive(false);
      return undefined;
    }
    detector.setCameraActive(true);
    return createDetectionLoop({ camera, detector });
  }, [cameraStatus.active]);

  useEffect(() => {
    const stateKey = displayStateKey(status);
    if (announcedState.current === stateKey) return;
    const isFirst = announcedState.current === null;
    announcedState.current = stateKey;
    if (isFirst || status.state === 'ERROR') return;
    announce(
      t('announce.assistant', {
        state: t(`home.state.${stateKey}`),
        detail: t(`home.detail.${displayDetailKey(status)}`),
      }),
      stateKey === 'CAPTURE_PAUSED' ? { priority: 'assertive' } : {},
    );
  }, [announce, status, t]);

  useEffect(() => {
    if (status.state !== 'ERROR' || !status.error?.message) return;
    announce(status.error.message, { priority: 'assertive' });
  }, [announce, status.error, status.state]);

  useEffect(() => {
    if (!status.responseSerial || status.responseSerial === announcedReply.current || !status.transcript) return;
    announcedReply.current = status.responseSerial;
    announce(t('announce.heard', { command: status.transcript }));
    if (status.state !== 'ERROR' && status.lastResponse && !status.speech?.spoken) {
      announce(status.lastResponse);
    }
  }, [announce, status.lastResponse, status.responseSerial, status.speech, status.state, status.transcript, t]);

  const startCamera = useCallback(() => cameraRef.current?.open(), []);
  const stopCamera = useCallback(() => cameraRef.current?.stop(), []);
  const switchCamera = useCallback(() => cameraRef.current?.switchCamera(), []);
  const attachVideo = useCallback((video) => {
    videoElementRef.current = video ?? null;
    if (video) cameraRef.current?.attachVideo(video);
  }, []);
  const detachVideo = useCallback((video) => {
    if (videoElementRef.current === video) videoElementRef.current = null;
    cameraRef.current?.detachVideo(video);
  }, []);

  return {
    status,
    startListening: () =>
      assistantRef.current?.startListening({
        language: preferences.language,
        rate: preferences.speechRate,
      }),
    stopListening: () => assistantRef.current?.stopListening(),
    stopSpeaking: () => assistantRef.current?.stopSpeaking(),
    stopReading: () => assistantRef.current?.stopReading(),
    repeatResponse: () => assistantRef.current?.repeatResponse(),
    cameraStatus,
    startCamera,
    stopCamera,
    switchCamera,
    attachVideo,
    detachVideo,
    detection,
    search,
    cancelSearch: () => assistantRef.current?.cancelObjectSearch(),
    acceptSearch: () => assistantRef.current?.acceptObjectSearch(),
    declineSearch: () => assistantRef.current?.declineObjectSearch(),
  };
}
