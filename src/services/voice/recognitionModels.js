/**
 * Offline speech models that this app can actually load.
 * Marathi is listed so the gap is explicit. It is never replaced with Hindi or English.
 */
/** Hey Comrade is English. The Hindi model must not be asked to hear it. */
export const WAKE_LANGUAGE = 'en-IN';

export const RECOGNITION_ENGINE = Object.freeze({
  id: 'vosk',
  name: 'Vosk',
  runtime: 'vosk-browser',
  license: 'Apache-2.0',
  audioLeavesDevice: false,
});

export const RECOGNITION_MODELS = Object.freeze({
  'en-IN': Object.freeze({
    language: 'en-IN',
    supported: true,
    id: 'vosk-model-small-en-in-0.4',
    url: '/models/vosk-model-small-en-in-0.4.tar.gz',
    license: 'Apache-2.0',
    notes: 'Small Indian English model from Alpha Cephei. It is a compact model, so short commands are more reliable than long sentences.',
  }),
  'hi-IN': Object.freeze({
    language: 'hi-IN',
    supported: true,
    id: 'vosk-model-small-hi-0.22',
    url: '/models/vosk-model-small-hi-0.22.tar.gz',
    license: 'Apache-2.0',
    notes: 'Small Hindi model from Alpha Cephei. Recognized Hindi is written in Devanagari.',
  }),
  'mr-IN': Object.freeze({
    language: 'mr-IN',
    supported: false,
    id: null,
    url: null,
    reason: 'no_compatible_model',
    notes:
      'Vosk does not publish a Marathi model. Shruti Marathi and IndicConformer were not shipped: neither was verified here with spoken Marathi in this browser, and IndicConformer is a large non-streaming export. Comrade does not substitute Hindi or English.',
  }),
});

export function getRecognitionModel(language) {
  return (
    RECOGNITION_MODELS[language] ?? {
      language,
      supported: false,
      id: null,
      url: null,
      reason: 'unknown_language',
    }
  );
}
