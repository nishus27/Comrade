import { getRecognitionModel, RECOGNITION_ENGINE, RECOGNITION_MODELS } from './recognitionModels.js';
import { spotterGrammar } from './wakePhrase.js';
import { voiceLog } from './voiceLog.js';

const AUDIO_CONSTRAINTS = Object.freeze({
  audio: {
    echoCancellation: true,
    noiseSuppression: true,
    channelCount: 1,
  },
  video: false,
});

/**
 * On-device speech recognition through Vosk in a browser worker.
 * Model loading does not open the microphone. Audio is not uploaded or stored.
 */
export class SpeechRecognitionAdapter {
  constructor(dependencies = {}) {
    this.createModel = dependencies.createModel ?? defaultCreateModel;
    this.resolveModelUrl = dependencies.resolveModelUrl ?? defaultResolveModelUrl;
    this.mediaDevices = Object.prototype.hasOwnProperty.call(dependencies, 'mediaDevices')
      ? dependencies.mediaDevices
      : globalMediaDevices();
    this.AudioContextImpl = Object.prototype.hasOwnProperty.call(dependencies, 'AudioContext')
      ? dependencies.AudioContext
      : globalAudioContext();
    this.listeners = new Set();
    this.model = null;
    this.modelReady = false;
    this.modelLanguage = null;
    this.objectUrl = null;
    this.modelCache = new Map();
    this.recognizer = null;
    this.stream = null;
    this.audioContext = null;
    this.source = null;
    this.processor = null;
    this.mute = null;
    this.listening = false;
    this.paused = false;
    this.stopping = false;
    this.mode = 'wake';
    this.activeGrammar = null;
    this.grammarFallback = false;
    this.starting = null;
    this.loading = null;
    this.loadingLanguage = null;
    this.disposed = false;
  }

  getAvailability() {
    const canCapture = Boolean(this.mediaDevices?.getUserMedia);
    const canProcess = typeof this.AudioContextImpl === 'function';
    return {
      implemented: true,
      engine: RECOGNITION_ENGINE.id,
      runtime: RECOGNITION_ENGINE.runtime,
      license: RECOGNITION_ENGINE.license,
      browserSupported: canCapture && canProcess,
      audioLeavesDevice: false,
      storesAudio: false,
      languages: Object.values(RECOGNITION_MODELS).map((model) => ({
        language: model.language,
        supported: model.supported,
        model: model.id,
        reason: model.reason ?? null,
      })),
    };
  }

  getModelStatus() {
    return {
      ready: this.modelReady,
      language: this.modelLanguage,
    };
  }

  getSession() {
    return {
      listening: this.listening && !this.paused,
      paused: this.paused,
      streamCount: this.stream ? 1 : 0,
      mode: this.mode,
      constrained: Boolean(this.activeGrammar),
    };
  }

  on(listener) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  prepareAudio() {
    if (typeof this.AudioContextImpl !== 'function') {
      return { ok: false, error: 'unsupported_browser' };
    }
    try {
      if (!this.audioContext || this.audioContext.state === 'closed') {
        this.audioContext = new this.AudioContextImpl();
      }
      this.audioContext.resume?.();
      return { ok: true };
    } catch {
      return { ok: false, error: 'unsupported_browser' };
    }
  }

  async loadModel(language) {
    const spec = getRecognitionModel(language);
    if (!spec.supported || !spec.url) {
      return { ok: false, error: 'language_unsupported', language };
    }
    if (this.modelReady && this.modelLanguage === language && this.model) {
      return { ok: true, language, modelId: spec.id, cached: true };
    }
    if (this.loading && this.loadingLanguage === language) return this.loading;

    this.loadingLanguage = language;
    this.loading = this.#load(spec).finally(() => {
      this.loading = null;
      this.loadingLanguage = null;
    });
    return this.loading;
  }

  async start(language) {
    if (this.disposed) return { ok: false, error: 'stopped' };
    if (this.stream && this.recognizer && this.modelLanguage === language) {
      if (this.paused) this.resume();
      else this.#connect();
      this.listening = true;
      return { ok: true, language, alreadyRunning: true };
    }
    if (this.starting) return this.starting;
    this.starting = this.#start(language).finally(() => {
      this.starting = null;
    });
    return this.starting;
  }

  setMode(mode) {
    this.mode = mode === 'command' || mode === 'sleep' ? mode : 'wake';
    if (!this.recognizer || !this.model || !this.audioContext) return { ok: true, mode: this.mode };
    this.recognizer.remove?.();
    this.recognizer = this.#bindRecognizer();
    return { ok: true, mode: this.mode, constrained: Boolean(this.activeGrammar) };
  }

  pause() {
    this.paused = true;
    this.#disconnect();
    return { ok: true, paused: true };
  }

  resume() {
    if (!this.stream || !this.recognizer) return { ok: false, error: 'not_listening' };
    this.#connect();
    this.paused = false;
    this.listening = true;
    return { ok: true, paused: false };
  }

  async stop() {
    this.stopping = true;
    this.listening = false;
    this.paused = false;
    this.#releaseAudio(true);
    this.stopping = false;
    return { ok: true };
  }

  dispose() {
    this.disposed = true;
    this.listening = false;
    this.paused = false;
    this.#releaseAudio(true);
    this.#destroyModel();
    if (this.audioContext && this.audioContext.state !== 'closed') {
      this.audioContext.close?.();
    }
    this.audioContext = null;
  }

  async #load(spec) {
    this.#releaseAudio(false);
    const cached = this.modelCache.get(spec.language);
    if (cached) {
      this.model = cached.model;
      this.objectUrl = cached.objectUrl;
      this.modelReady = true;
      this.modelLanguage = spec.language;
      voiceLog('model-activated', { language: spec.language, modelId: spec.id, cached: true });
      return { ok: true, language: spec.language, modelId: spec.id, cached: true };
    }
    let objectUrl;
    try {
      objectUrl = await this.resolveModelUrl(spec.url);
      const model = await this.createModel(objectUrl);
      if (this.disposed) {
        model?.terminate?.();
        revokeObjectUrl(objectUrl);
        return { ok: false, error: 'stopped', language: spec.language };
      }
      this.modelCache.set(spec.language, { model, objectUrl });
      this.model = model;
      this.modelReady = true;
      this.modelLanguage = spec.language;
      this.objectUrl = objectUrl;
      voiceLog('model-loaded', { language: spec.language, modelId: spec.id, url: spec.url, cached: false });
      return { ok: true, language: spec.language, modelId: spec.id, cached: false };
    } catch (error) {
      revokeObjectUrl(objectUrl);
      voiceLog('model-error', { language: spec.language, modelId: spec.id, message: error?.message ?? null });
      return {
        ok: false,
        error: error?.code === 'model_missing' ? 'model_missing' : 'model_load_failed',
        language: spec.language,
        detail: error?.message ?? null,
      };
    }
  }

  async #start(language) {
    if (!this.mediaDevices?.getUserMedia || typeof this.AudioContextImpl !== 'function') {
      return { ok: false, error: 'unsupported_browser' };
    }
    const loaded = await this.loadModel(language);
    if (!loaded.ok) return loaded;
    if (this.disposed) return { ok: false, error: 'stopped' };
    if (this.stream) {
      try {
        this.#attach(this.stream);
      } catch (error) {
        return { ok: false, error: error.code || 'recognizer_failed', detail: error.message };
      }
      return { ok: true, language, reusedStream: true };
    }

    let stream;
    try {
      stream = await this.mediaDevices.getUserMedia(AUDIO_CONSTRAINTS);
    } catch (error) {
      const name = error?.name || '';
      if (name === 'NotAllowedError' || name === 'SecurityError') {
        return { ok: false, error: 'permission_denied' };
      }
      return { ok: false, error: 'microphone_unavailable', detail: name };
    }

    if (this.disposed || !this.model) {
      releaseStream(stream);
      return { ok: false, error: 'stopped' };
    }

    try {
      this.#attach(stream);
    } catch (error) {
      releaseStream(stream);
      return { ok: false, error: error.code || 'recognizer_failed', detail: error.message };
    }
    return { ok: true, language };
  }

  #attach(stream) {
    if (!this.audioContext || this.audioContext.state === 'closed') {
      this.audioContext = new this.AudioContextImpl();
    }
    if (typeof this.audioContext.createScriptProcessor !== 'function') {
      const error = new Error('This browser cannot process microphone audio.');
      error.code = 'unsupported_browser';
      throw error;
    }

    const source = this.audioContext.createMediaStreamSource(stream);
    const processor = this.audioContext.createScriptProcessor(4096, 1, 1);
    const mute = this.audioContext.createGain();
    mute.gain.value = 0;
    processor.onaudioprocess = (event) => {
      if (!this.listening || this.paused || !this.recognizer) return;
      try {
        this.recognizer.acceptWaveform(event.inputBuffer);
      } catch (error) {
        this.#emit({ type: 'error', error: 'recognizer_failed', detail: error?.message });
      }
    };

    this.recognizer = this.#bindRecognizer();
    this.source = source;
    this.processor = processor;
    this.mute = mute;
    this.stream = stream;
    this.listening = true;
    this.paused = false;
    for (const track of stream.getAudioTracks?.() ?? []) {
      track.onended = () => {
        if (this.stopping || this.disposed || !this.listening) return;
        this.listening = false;
        this.#emit({ type: 'ended', error: 'microphone_unavailable' });
      };
    }
    this.#connect();
  }

  #bindRecognizer() {
    const sampleRate = this.audioContext?.sampleRate || 16000;
    const grammar = spotterGrammar(this.mode);
    voiceLog('recognizer', {
      language: this.modelLanguage,
      mode: this.mode,
      sampleRate,
      constrained: Boolean(grammar),
    });
    let recognizer;
    try {
      recognizer = grammar
        ? new this.model.KaldiRecognizer(sampleRate, grammar)
        : new this.model.KaldiRecognizer(sampleRate);
      this.activeGrammar = grammar;
      this.grammarFallback = false;
    } catch {
      recognizer = new this.model.KaldiRecognizer(sampleRate);
      this.activeGrammar = null;
      this.grammarFallback = true;
    }
    recognizer.on?.('result', (message) => {
      if (!this.listening || this.paused) return;
      const raw = String(message?.result?.text ?? '');
      const text = raw
        .replace(/\[unk\]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
      voiceLog('transcript', { language: this.modelLanguage, mode: this.mode, raw, text });
      if (!text) return;
      this.#emit({ type: 'result', text, raw });
    });
    recognizer.on?.('partialresult', (message) => {
      if (!this.listening || this.paused || this.mode !== 'command') return;
      this.#emit({ type: 'partial', text: message?.result?.partial ?? '' });
    });
    return recognizer;
  }

  #connect() {
    if (!this.source || !this.processor || !this.mute || !this.audioContext) return;
    this.#disconnect();
    this.source.connect(this.processor);
    this.processor.connect(this.mute);
    this.mute.connect(this.audioContext.destination);
  }

  #disconnect() {
    try {
      this.source?.disconnect();
    } catch {
      // The node may already be disconnected.
    }
    try {
      this.processor?.disconnect();
    } catch {
      // The node may already be disconnected.
    }
  }

  #releaseAudio(stopTracks) {
    this.#disconnect();
    this.recognizer?.remove?.();
    this.recognizer = null;
    this.source = null;
    this.processor = null;
    this.mute = null;
    if (stopTracks) {
      releaseStream(this.stream);
      this.stream = null;
    }
  }

  #destroyModel() {
    for (const entry of this.modelCache.values()) {
      entry.model?.terminate?.();
      revokeObjectUrl(entry.objectUrl);
    }
    this.modelCache.clear();
    this.model = null;
    this.modelReady = false;
    this.modelLanguage = null;
    this.objectUrl = null;
  }

  #emit(event) {
    for (const listener of this.listeners) listener(event);
  }
}

async function defaultCreateModel(url) {
  const { createModel } = await import('vosk-browser');
  return createModel(url, -1);
}

async function defaultResolveModelUrl(url) {
  let response;
  try {
    response = await fetch(url);
  } catch (error) {
    const failure = new Error(error?.message || 'Model request failed.');
    failure.code = 'model_load_failed';
    throw failure;
  }
  if (response.status === 404) {
    const missing = new Error(`Missing model file: ${url}`);
    missing.code = 'model_missing';
    throw missing;
  }
  if (!response.ok) {
    const failure = new Error(`Model request failed with status ${response.status}.`);
    failure.code = 'model_load_failed';
    throw failure;
  }
  const blob = await response.blob();
  if (!blob.size) {
    const missing = new Error(`Model file was empty: ${url}`);
    missing.code = 'model_missing';
    throw missing;
  }
  return URL.createObjectURL(blob);
}

function releaseStream(stream) {
  if (!stream || typeof stream.getTracks !== 'function') return;
  for (const track of stream.getTracks()) track.stop?.();
}

function revokeObjectUrl(url) {
  if (url && typeof URL !== 'undefined' && url.startsWith('blob:')) {
    URL.revokeObjectURL(url);
  }
}

function globalMediaDevices() {
  if (typeof navigator === 'undefined') return undefined;
  return navigator.mediaDevices;
}

function globalAudioContext() {
  if (typeof window === 'undefined') return undefined;
  return window.AudioContext || window.webkitAudioContext;
}
