import { vi } from 'vitest';
import { SpeechRecognitionAdapter } from '../src/services/voice/SpeechRecognitionAdapter.js';
import { SpeechSynthesisAdapter } from '../src/services/voice/SpeechSynthesisAdapter.js';
import { VoiceAssistant } from '../src/services/voice/VoiceAssistant.js';

function createModelFactory() {
  const models = [];
  return {
    models,
    async createModel() {
      const recognizers = [];
      const model = {
        terminated: false,
        terminate() {
          this.terminated = true;
        },
        KaldiRecognizer: class {
          constructor(sampleRate, grammar = null) {
            this.sampleRate = sampleRate;
            this.grammar = grammar;
            this.handlers = {};
            this.accepted = 0;
            recognizers.push(this);
          }
          on(event, callback) {
            this.handlers[event] = callback;
          }
          acceptWaveform() {
            this.accepted += 1;
          }
          remove() {
            this.removed = true;
          }
        },
        recognizers,
      };
      models.push(model);
      return model;
    },
  };
}

function createAudio() {
  const stops = [];
  let processor = null;
  class FakeAudioContext {
    constructor() {
      this.sampleRate = 16000;
      this.state = 'running';
      this.destination = {};
    }
    resume() {
      return Promise.resolve();
    }
    close() {
      this.state = 'closed';
      return Promise.resolve();
    }
    createMediaStreamSource() {
      return { connect() {}, disconnect() {} };
    }
    createGain() {
      return { gain: { value: 1 }, connect() {}, disconnect() {} };
    }
    createScriptProcessor() {
      processor = { onaudioprocess: null, connect() {}, disconnect() {} };
      return processor;
    }
  }
  const track = { kind: 'audio', stop: () => stops.push(true) };
  const stream = {
    getTracks: () => [track],
    getAudioTracks: () => [track],
  };
  return {
    FakeAudioContext,
    stream,
    track,
    stops,
    get processor() {
      return processor;
    },
  };
}

function createSynthesis(voices, manual = false) {
  const spoken = [];
  let pending = null;
  return {
    spoken,
    getVoices: () => voices,
    speak(utterance) {
      spoken.push(utterance);
      if (manual) pending = utterance;
      else utterance.onend?.();
    },
    cancel() {
      pending?.onerror?.({ error: 'canceled' });
      pending = null;
    },
    finish() {
      pending?.onend?.();
      pending = null;
    },
  };
}

class FakeUtterance {
  constructor(text) {
    this.text = text;
    this.rate = 1;
    this.lang = '';
    this.voice = null;
  }
}

export function createAssistant({
  language = 'en-IN',
  voices = [{ name: 'English', lang: 'en-US', voiceURI: 'en' }],
  permission = async () => ({ state: 'granted' }),
  manualSpeech = false,
  resolveModelUrl = async () => 'blob:model',
  rate = 1,
  visibility,
  camera = null,
  cameraPermission = 'granted',
  objectSearch = null,
  ocr = null,
  resumeDelayMs = 0,
  inactivityMs = 45_000,
  getInactivityEnabled = () => false,
  scheduleTimeout = (callback, delay) => setTimeout(callback, delay),
  clearScheduledTimeout = (id) => clearTimeout(id),
} = {}) {
  const models = createModelFactory();
  const audio = createAudio();
  const getUserMedia = vi.fn().mockResolvedValue(audio.stream);
  const synthesis = createSynthesis(voices, manualSpeech);
  const recognition = new SpeechRecognitionAdapter({
    createModel: models.createModel,
    resolveModelUrl,
    mediaDevices: { getUserMedia },
    AudioContext: audio.FakeAudioContext,
  });
  const onLanguageChange = vi.fn();
  const assistant = new VoiceAssistant({
    recognition,
    synthesis: new SpeechSynthesisAdapter({ synthesis, Utterance: FakeUtterance, speakDelay: 0 }),
    permissions: {
      request: permission,
      query: async (kind) => ({ state: kind === 'camera' ? cameraPermission : 'granted' }),
    },
    camera,
    objectSearch,
    ocr,
    onLanguageChange,
    getSpeechRate: () => rate,
    language,
    visibility,
    resumeDelayMs,
    inactivityMs,
    getInactivityEnabled,
    scheduleTimeout,
    clearScheduledTimeout,
  });
  return { assistant, models, audio, getUserMedia, synthesis, onLanguageChange, recognition };
}

export function emit(harness, text) {
  const recognizer = harness.models.models.at(-1).recognizers.at(-1);
  recognizer.handlers.result({ result: { text } });
}
