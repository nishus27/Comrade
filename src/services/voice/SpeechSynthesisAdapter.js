import { MAX_SPEECH_RATE, MIN_SPEECH_RATE, sanitizeSpeechRate } from '../../state/preferences.js';
import { voiceLog } from './voiceLog.js';

const VOICE_PREFIXES = Object.freeze({
  'en-IN': ['en-in', 'en-gb', 'en'],
  'hi-IN': ['hi-in', 'hi'],
  'mr-IN': ['mr-in', 'mr'],
});

/**
 * Speaks with a voice installed on the device.
 * Hindi requires a language code beginning with "hi". An online voice is not used.
 * A missing Hindi or Marathi voice is reported. The text is never spoken in another language.
 */
export class SpeechSynthesisAdapter {
  constructor(dependencies = {}) {
    this.synthesis = Object.prototype.hasOwnProperty.call(dependencies, 'synthesis')
      ? dependencies.synthesis
      : globalSynthesis();
    this.Utterance = dependencies.Utterance ?? globalUtterance();
    this.speakDelay = dependencies.speakDelay ?? 40;
    this.voiceWaitMs = dependencies.voiceWaitMs ?? 1000;
    this.token = 0;
    this.pending = null;
    this.voiceListSettled = false;
    this.beginTimer = null;
    this.stopVoiceWait = null;
  }

  getAvailability() {
    const supported = Boolean(this.synthesis && typeof this.synthesis.speak === 'function' && this.Utterance);
    return {
      implemented: true,
      engine: 'browser-speech-synthesis',
      supported,
      network: false,
      rateRange: [MIN_SPEECH_RATE, MAX_SPEECH_RATE],
    };
  }

  getVoices() {
    if (!this.synthesis?.getVoices) return [];
    return [...this.synthesis.getVoices()];
  }

  selectVoice(language) {
    return chooseVoice(this.getVoices(), language);
  }

  async speak({ text, language, rate }) {
    this.cancel();
    const token = this.token;
    const spokenText = String(text ?? '');
    if (!spokenText.trim()) {
      return { spoken: false, reason: 'empty', language, text: spokenText };
    }
    if (!this.getAvailability().supported) {
      return { spoken: false, reason: 'unsupported', language, text: spokenText };
    }

    const voice = await this.#voiceFor(language, token);
    if (token !== this.token) {
      return { spoken: false, reason: 'cancelled', language, text: spokenText };
    }
    if (!voice) {
      voiceLog('tts-missing', { language, voices: this.getVoices().map((item) => item.lang) });
      return { spoken: false, reason: 'voice_unavailable', language, text: spokenText };
    }
    voiceLog('tts-voice', { language, voice: voice.lang, name: voice.name || voice.voiceURI || '' });

    const utterance = new this.Utterance(spokenText);
    utterance.voice = voice;
    utterance.lang = voice.lang;
    utterance.rate = sanitizeSpeechRate(rate);

    return new Promise((resolve) => {
      let settled = false;
      const finish = (result) => {
        if (settled) return;
        settled = true;
        if (this.pending?.token === token) this.pending = null;
        resolve(result);
      };
      this.pending = { resolve: finish, token };
      utterance.onend = () => {
        finish({
          spoken: true,
          reason: null,
          language,
          text: spokenText,
          voiceName: voice.name || voice.voiceURI || voice.lang,
          voiceLang: voice.lang,
          voiceURI: voice.voiceURI ?? null,
          rate: utterance.rate,
        });
      };
      utterance.onerror = (event) => {
        const error = event?.error;
        finish({
          spoken: false,
          reason: error === 'canceled' || error === 'interrupted' ? 'cancelled' : 'speech_error',
          language,
          text: spokenText,
          error,
        });
      };
      const begin = () => {
        if (settled) return;
        if (token !== this.token) {
          finish({ spoken: false, reason: 'cancelled', language, text: spokenText });
          return;
        }
        try {
          this.synthesis.speak(utterance);
        } catch {
          finish({ spoken: false, reason: 'speech_error', language, text: spokenText });
        }
      };
      if (this.speakDelay > 0) this.beginTimer = setTimeout(begin, this.speakDelay);
      else begin();
    });
  }

  cancel() {
    this.token += 1;
    clearTimeout(this.beginTimer);
    this.beginTimer = null;
    this.stopVoiceWait?.();
    const pending = this.pending;
    this.pending = null;
    try {
      this.synthesis?.cancel?.();
    } catch {
      // The browser can throw if speech synthesis is already idle.
    }
    pending?.resolve({ spoken: false, reason: 'cancelled' });
  }

  async #voiceFor(language, token) {
    const ready = chooseVoice(this.getVoices(), language);
    if (ready) return ready;
    if (this.voiceListSettled || typeof this.synthesis?.addEventListener !== 'function') return null;

    await new Promise((resolve) => {
      let timeout;
      const finish = () => {
        clearTimeout(timeout);
        this.synthesis.removeEventListener?.('voiceschanged', onVoices);
        if (this.stopVoiceWait === finish) this.stopVoiceWait = null;
        resolve();
      };
      const onVoices = () => {
        if (token !== this.token || chooseVoice(this.getVoices(), language)) finish();
      };
      this.stopVoiceWait = finish;
      timeout = setTimeout(finish, this.voiceWaitMs);
      this.synthesis.addEventListener('voiceschanged', onVoices);
    });

    if (token !== this.token) return null;
    this.voiceListSettled = true;
    return chooseVoice(this.getVoices(), language);
  }
}

export function chooseVoice(voices, language) {
  const prefixes = VOICE_PREFIXES[language];
  if (!prefixes) return null;
  const available = (voices ?? []).filter((voice) => voiceCode(voice) && voice.localService !== false);
  for (const prefix of prefixes) {
    const exact = available.find((voice) => voiceCode(voice) === prefix);
    if (exact) return exact;
  }
  const family = prefixes[prefixes.length - 1];
  return available.find((voice) => voiceCode(voice).startsWith(family)) ?? null;
}

function voiceCode(voice) {
  return String(voice?.lang ?? '')
    .trim()
    .replaceAll('_', '-')
    .toLowerCase();
}

function globalSynthesis() {
  if (typeof window === 'undefined') return undefined;
  return window.speechSynthesis;
}

function globalUtterance() {
  if (typeof window === 'undefined' || typeof window.SpeechSynthesisUtterance !== 'function') {
    return undefined;
  }
  return window.SpeechSynthesisUtterance;
}
