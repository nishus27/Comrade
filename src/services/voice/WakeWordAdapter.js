import { WAKE_ENGINE, WAKE_PHRASE, isWakePhrase } from './wakePhrase.js';

/**
 * Foreground phrase check for "Hey Comrade".
 * This is not a dedicated wake-word model. It does not open a microphone.
 * openWakeWord and other ONNX wake models were not used: no verified Hey Comrade model is available.
 */
export class WakeWordAdapter {
  getConfiguredPhrase() {
    return WAKE_PHRASE;
  }

  getAvailability() {
    return {
      implemented: true,
      status: 'prototype',
      ...WAKE_ENGINE,
      phrase: WAKE_PHRASE,
      message:
        'Hey Comrade is spotted by the Vosk speech model while this tab is visible. No separate wake-word model is installed.',
    };
  }

  matches(text) {
    return isWakePhrase(text);
  }

  async start() {
    return { ok: true, listening: false, ...this.getAvailability() };
  }

  async stop() {
    return { ok: true, listening: false };
  }
}
