import { assistantResponse, cameraMessage, responseFor, voiceError } from '../intent/responses.js';
import { prepareReading, speechChunks } from '../vision/ocrRead.js';
import { IntentRecognition } from '../intent/IntentRecognition.js';
import { confirmationAnswer } from '../vision/objectLabels.js';
import { getRecognitionModel, WAKE_LANGUAGE } from './recognitionModels.js';
import { voiceLog } from './voiceLog.js';
import { assertTransition, canTransition } from './assistantStates.js';
import { SpeechRecognitionAdapter } from './SpeechRecognitionAdapter.js';
import { SpeechSynthesisAdapter } from './SpeechSynthesisAdapter.js';
import { WakeWordAdapter } from './WakeWordAdapter.js';
import { sanitizeSpeechRate } from '../../state/preferences.js';
import { INACTIVITY_REMINDER_MS, RESUME_LISTENING_DELAY_MS } from './conversationTiming.js';

const CAPTURE_STATES = new Set(['WAITING_FOR_WAKE_WORD', 'COMMAND_LISTENING', 'SLEEPING']);
const READING_INTENTS = new Set([
  'READ_TEXT',
  'READ_LABEL',
  'READ_DOCUMENT',
  'READ_AGAIN',
  'READ_SLOWLY',
  'STOP_READING',
  'CONTINUE_READING',
]);
const MIN_READING_RATE = 0.7;

function idleReading() {
  return { phase: 'idle', mode: null, quality: null, text: '', message: '', withheld: false, diagnostic: null };
}

/**
 * Coordinates one microphone session, foreground phrase spotting, command recognition, and device speech.
 * The wake phrase uses the speech model. It is not a separate wake-word model.
 */
export class VoiceAssistant {
  constructor({
    recognition = new SpeechRecognitionAdapter(),
    synthesis = new SpeechSynthesisAdapter(),
    intent = new IntentRecognition(),
    wakeWord = new WakeWordAdapter(),
    permissions,
    camera = null,
    objectDetection = null,
    objectSearch = null,
    ocr = null,
    onLanguageChange,
    getSpeechRate,
    language = 'en-IN',
    visibility = defaultVisibility(),
    resumeDelayMs = RESUME_LISTENING_DELAY_MS,
    inactivityMs = INACTIVITY_REMINDER_MS,
    getInactivityEnabled = () => true,
    scheduleTimeout = (callback, delay) => setTimeout(callback, delay),
    clearScheduledTimeout = (id) => clearTimeout(id),
  } = {}) {
    this.recognition = recognition;
    this.synthesis = synthesis;
    this.intent = intent;
    this.wakeWord = wakeWord;
    this.permissions = permissions;
    this.camera = camera;
    this.objectDetection = objectDetection;
    this.objectSearch = objectSearch;
    this.ocr = ocr;
    this.readingToken = 0;
    this.readingActive = false;
    this.reading = null;
    this.readingView = idleReading();
    this.searchSpokenId = 0;
    this.suppressSearch = false;
    this.queuedAnnouncement = null;
    this.onLanguageChange = onLanguageChange;
    this.getSpeechRate = getSpeechRate;
    this.visibility = visibility;
    this.resumeDelayMs = Number(resumeDelayMs) >= 0 ? Number(resumeDelayMs) : RESUME_LISTENING_DELAY_MS;
    this.inactivityMs = Number(inactivityMs) > 0 ? Number(inactivityMs) : INACTIVITY_REMINDER_MS;
    this.getInactivityEnabled = getInactivityEnabled;
    this.scheduleTimeout = scheduleTimeout;
    this.clearScheduledTimeout = clearScheduledTimeout;
    this.language = language;
    this.conversationActive = false;
    this.greetingSpoken = false;
    this.welcome = null;
    this.reminderSent = false;
    this.inactivityTimer = null;
    this.inactivityEpoch = 0;
    this.resumeTimer = null;
    this.resumeWaiter = null;
    this.rate = 1;
    this.state = 'IDLE';
    this.sessionActive = false;
    this.backgroundPaused = false;
    this.transcript = '';
    this.partial = '';
    this.lastResponse = '';
    this.lastResponseLanguage = language;
    this.speech = null;
    this.error = null;
    this.responseSerial = 0;
    this.generation = 0;
    this.speakId = 0;
    this.busy = false;
    this.job = 0;
    this.operation = null;
    this.resumeMode = 'wake';
    this.disposed = false;
    this.listeners = new Set();
    this.unsubscribeRecognition = this.recognition.on?.((event) => this.#onRecognition(event));
    this.unsubscribeVisibility = this.visibility.subscribe?.((hidden) => this.#onVisibility(hidden));
    this.unsubscribeSearch = this.objectSearch?.subscribe?.((status) => this.#onSearch(status));
  }

  getStatus() {
    const activeSession = this.sessionActive && this.state !== 'IDLE' && this.state !== 'ERROR';
    const commandListening = this.state === 'COMMAND_LISTENING' && !this.backgroundPaused;
    return {
      implemented: true,
      state: this.state,
      listening: commandListening,
      wakeListening: this.state === 'WAITING_FOR_WAKE_WORD' && !this.backgroundPaused && !this.conversationActive,
      speaking: this.state === 'SPEAKING',
      conversationActive: this.conversationActive && this.sessionActive && this.state !== 'ERROR',
      greetingSpoken: this.greetingSpoken,
      welcome: this.welcome,
      sleeping: this.state === 'SLEEPING',
      sessionActive: activeSession,
      backgroundPaused: this.backgroundPaused,
      foregroundOnly: true,
      ready: Boolean(this.recognition.getModelStatus?.().ready),
      language: this.language,
      modelLanguage: this.recognition.getModelStatus?.().language ?? null,
      modelId: this.recognition.getModelStatus?.().language
        ? getRecognitionModel(this.recognition.getModelStatus().language).id
        : null,
      commandSupported: getRecognitionModel(this.language).supported,
      wakeLanguage: WAKE_LANGUAGE,
      transcript: this.transcript,
      partial: commandListening ? this.partial : '',
      lastResponse: this.lastResponse,
      lastResponseLanguage: this.lastResponseLanguage,
      speech: this.speech,
      responseSerial: this.responseSerial,
      error: this.state === 'ERROR' ? this.error : null,
      canStart: !activeSession && this.state !== 'REQUESTING_PERMISSION' && this.state !== 'LOADING_MODEL',
      canStopListening: activeSession,
      canStopSpeaking: this.state === 'SPEAKING',
      canStopReading: this.readingActive || this.readingView.phase === 'camera' || this.readingView.phase === 'recognizing',
      reading: this.readingView,
      canRepeat: Boolean(this.lastResponse) && ['IDLE', 'WAITING_FOR_WAKE_WORD', 'COMMAND_LISTENING', 'SLEEPING'].includes(this.state),
      recognition: this.recognition.getAvailability?.() ?? null,
      wake: {
        ...(this.wakeWord.getAvailability?.() ?? {}),
        verifiedForLanguage: (this.wakeWord.getAvailability?.().verifiedLanguages ?? []).includes(WAKE_LANGUAGE),
        independentOfCommandLanguage: true,
        modelLanguage: WAKE_LANGUAGE,
      },
    };
  }

  subscribe(listener) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  setCommandLanguage(language) {
    if (!language || language === this.language) return this.getStatus();
    this.language = language;
    this.objectSearch?.setLanguage?.(language);
    voiceLog('command-language', { language, commandSupported: getRecognitionModel(language).supported });
    this.#emit();
    if (this.sessionActive && this.state === 'COMMAND_LISTENING') {
      void this.#restore(this.generation, this.#listeningMode());
    }
    return this.getStatus();
  }

  async startListening({ language, rate } = {}) {
    if (this.disposed) return this.getStatus();
    if (this.operation) return this.operation;
    if (this.getStatus().sessionActive) return this.getStatus();

    this.operation = this.#startListening({ language, rate }).finally(() => {
      this.operation = null;
    });
    return this.operation;
  }

  setInactivityEnabled(enabled) {
    if (!enabled) this.#clearInactivity('settings');
    else this.#syncInactivity();
    this.#emit();
  }

  async stopListening() {
    this.generation += 1;
    this.speakId += 1;
    this.job += 1;
    this.busy = false;
    this.sessionActive = false;
    this.conversationActive = false;
    this.backgroundPaused = false;
    this.partial = '';
    this.#clearTimers('stop-listening');
    this.synthesis.cancel();
    await this.recognition.stop?.();
    if (this.state !== 'IDLE') this.#go('IDLE');
    else this.#emit();
    return this.getStatus();
  }

  async stopReading() {
    const phase = this.readingView.phase;
    const active = this.readingActive || phase === 'camera' || phase === 'recognizing' || (this.state === 'SPEAKING' && this.reading);
    if (!active) return this.getStatus();
    this.readingToken += 1;
    this.ocr?.cancel?.();
    this.readingView = { ...this.readingView, phase: 'paused' };
    this.#emit();
    if (this.state === 'SPEAKING') return this.stopSpeaking();
    this.speakId += 1;
    this.job += 1;
    this.busy = false;
    if (this.sessionActive && !this.disposed) await this.#restore(this.generation, this.resumeMode || this.#listeningMode());
    return this.getStatus();
  }

  async stopSpeaking() {
    if (this.state !== 'SPEAKING') return this.getStatus();
    this.speakId += 1;
    this.job += 1;
    this.busy = false;
    this.synthesis.cancel();
    this.speech = { ...(this.speech ?? {}), spoken: false, reason: 'cancelled' };
    this.#emit();
    if (this.sessionActive && !this.disposed) await this.#restore(this.generation, this.resumeMode);
    else if (this.state === 'SPEAKING') this.#go('IDLE');
    return this.getStatus();
  }

  async repeatResponse() {
    if (this.disposed) return this.getStatus();
    if (!this.getStatus().canRepeat) return this.getStatus();
    const generation = this.generation;
    if (CAPTURE_STATES.has(this.state)) this.recognition.pause?.();
    this.resumeMode = this.state === 'SLEEPING' ? 'sleep' : this.#listeningMode();
    const text = this.lastResponse || assistantResponse(this.language, 'nothingToRepeat');
    const language = this.lastResponse ? this.lastResponseLanguage : this.language;
    const outcome = await this.#speak(text, language);
    if (outcome.interrupted || !this.#isCurrent(generation)) return this.getStatus();
    if (this.sessionActive) await this.#restore(generation, this.resumeMode);
    else if (this.state === 'SPEAKING') this.#go('IDLE');
    return this.getStatus();
  }

  async handleUtterance(utterance, options = {}) {
    if (options.language) this.language = options.language;
    if (options.rate !== undefined) this.rate = sanitizeSpeechRate(options.rate);
    if (this.state === 'ERROR') this.#go('IDLE');
    await this.#processText(utterance ?? '', { fromSession: false });
    await this.#flushSearch();
    return this.getStatus();
  }

  async cancelObjectSearch() {
    return this.#runSearchAction(() => this.objectSearch?.cancel?.().text ?? assistantResponse(this.language, 'searchNotActive'));
  }

  async acceptObjectSearch() {
    return this.#runSearchAction(() => this.objectSearch?.accept?.().text ?? assistantResponse(this.language, 'searchNotActive'));
  }

  async declineObjectSearch() {
    return this.#runSearchAction(() => this.objectSearch?.decline?.().text ?? assistantResponse(this.language, 'searchNotActive'));
  }

  dispose() {
    this.disposed = true;
    this.generation += 1;
    this.speakId += 1;
    this.readingToken += 1;
    this.ocr?.cancel?.();
    this.sessionActive = false;
    this.conversationActive = false;
    this.backgroundPaused = false;
    this.#clearTimers('unmount');
    this.synthesis.cancel();
    this.unsubscribeSearch?.();
    this.objectSearch?.close?.();
    this.camera?.stop?.();
    this.unsubscribeRecognition?.();
    this.unsubscribeVisibility?.();
    this.recognition.dispose?.();
    if (this.state !== 'IDLE') this.#go('IDLE');
  }

  #onRecognition(event) {
    if (this.disposed || this.backgroundPaused) return;
    if (event.type === 'partial') {
      if (this.state !== 'COMMAND_LISTENING') return;
      const text = cleanPartial(event.text);
      // Vosk emits a partial for every audio chunk, including silence and a repeated hypothesis.
      if (!text || text === this.partial) return;
      this.partial = text;
      this.#noteActivity('partial');
      this.#syncInactivity();
      this.#emit();
      return;
    }
    if (event.type === 'result') {
      this.#onFinal(event.text ?? '');
      return;
    }
    if (event.type === 'ended' || event.type === 'error') {
      this.sessionActive = false;
      this.conversationActive = false;
      this.#clearTimers('recognition-error');
      void this.recognition.stop?.();
      this.#fail(event.error || 'recognizer_failed');
    }
  }

  async #onFinal(text) {
    if (!CAPTURE_STATES.has(this.state) || this.busy || !text.trim() || this.backgroundPaused) return;
    const matchLanguage = this.#matchLanguage(this.state, true);
    const result = this.intent.recognize(text, matchLanguage);
    const wake = this.wakeWord.matches?.(text) === true;
    voiceLog('heard', {
      state: this.state,
      matchLanguage,
      raw: text,
      normalized: result.text,
      wake,
      intent: result.intent,
    });
    if (!this.#acceptedWhileWaiting(this.state, result, wake)) {
      voiceLog('ignored', { state: this.state, raw: text, reason: 'not-a-command-yet' });
      return;
    }
    const job = ++this.job;
    this.busy = true;
    try {
      await this.#processText(text, { fromSession: true });
    } finally {
      if (this.job === job) {
        this.busy = false;
        await this.#flushSearch();
        if (!this.disposed) this.#syncInactivity();
      }
    }
  }

  async #startListening({ language, rate }) {
    const generation = ++this.generation;
    if (language) this.language = language;
    if (rate !== undefined) this.rate = sanitizeSpeechRate(rate);
    this.error = null;
    this.sessionActive = true;
    this.backgroundPaused = false;

    const audio = this.recognition.prepareAudio?.() ?? { ok: true };
    if (!audio.ok) {
      this.sessionActive = false;
      this.#fail(audio.error || 'unsupported_browser');
      return this.getStatus();
    }

    this.#go('REQUESTING_PERMISSION');
    const permission = this.permissions?.request
      ? await this.permissions.request('microphone')
      : { state: 'unsupported' };
    if (!this.#isCurrent(generation)) return this.getStatus();
    if (permission.state !== 'granted') {
      this.sessionActive = false;
      this.#fail(permissionCode(permission.state));
      return this.getStatus();
    }

    this.#go('LOADING_MODEL');
    const loaded = await this.recognition.loadModel(WAKE_LANGUAGE);
    if (!this.#isCurrent(generation)) return this.getStatus();
    if (!loaded.ok) {
      this.sessionActive = false;
      this.#fail(loaded.error || 'model_load_failed');
      return this.getStatus();
    }

    this.recognition.setMode?.('wake');
    const started = await this.recognition.start(WAKE_LANGUAGE);
    if (!this.#isCurrent(generation)) {
      await this.recognition.stop?.();
      return this.getStatus();
    }
    if (!started.ok) {
      this.sessionActive = false;
      this.#fail(started.error || 'recognizer_failed');
      return this.getStatus();
    }
    this.#go('WAITING_FOR_WAKE_WORD');
    if (!getRecognitionModel(this.language).supported) {
      const outcome = await this.#speak(assistantResponse(this.language, 'languageUnsupported'), this.language);
      if (outcome.interrupted || !this.#isCurrent(generation)) return this.getStatus();
      await this.#restore(generation, 'wake');
    }
    if (this.visibility.hidden?.()) this.#onVisibility(true);
    return this.getStatus();
  }

  async #processText(text, { fromSession }) {
    const generation = this.generation;
    const origin = this.state;
    const matchLanguage = this.#matchLanguage(origin, fromSession);
    const result = this.intent.recognize(String(text ?? ''), matchLanguage);
    const wake = this.wakeWord.matches?.(text) === true;
    voiceLog('intent', {
      matchLanguage,
      responseLanguage: this.language,
      raw: String(text ?? ''),
      normalized: result.text,
      intent: result.intent,
      wake,
    });

    if (fromSession && !this.#acceptedWhileWaiting(origin, result, wake)) return;

    this.#noteActivity('command');
    this.#trace('command-received', { intent: result.intent });
    this.transcript = String(text ?? '');
    this.partial = '';
    if (this.state !== 'PROCESSING') this.#go('PROCESSING');
    if (fromSession) this.recognition.pause?.();
    if (!this.#isCurrent(generation)) return;

    if (wake && fromSession && !this.conversationActive) {
      this.resumeMode = 'command';
      this.conversationActive = true;
      this.#trace('conversation-activated');
      if (!this.greetingSpoken) {
        this.greetingSpoken = true;
        const greeting = assistantResponse(this.language, 'conversationGreeting');
        this.welcome = { text: greeting, language: this.language, spoken: false };
        const outcome = await this.#speak(greeting, this.language);
        if (this.welcome) this.welcome = { ...this.welcome, spoken: outcome.result?.spoken === true };
        if (outcome.interrupted || !this.#isCurrent(generation)) return;
      }
      // One result can contain both the wake phrase and a command.
      if (result.intent === 'START_CAMERA' || result.intent === 'STOP_CAMERA' || result.intent === 'SWITCH_CAMERA') {
        await this.#finishCamera(result.intent, generation, fromSession);
        return;
      }
      if (result.intent === 'DESCRIBE_SURROUNDINGS') {
        await this.#finishDescribe(generation, fromSession);
        return;
      }
      if (result.intent === 'FIND_OBJECT') {
        await this.#finishFind(result, generation, fromSession);
        return;
      }
      if (result.intent === 'CANCEL_SEARCH') {
        await this.#finishCancel(generation, fromSession);
        return;
      }
      if (result.intent === 'GOODBYE') {
        await this.#finishGoodbye(generation, fromSession);
        return;
      }
      await this.#beginCommand(generation);
      return;
    }

    if (wake && fromSession && this.conversationActive && (result.intent === 'GREETING' || result.intent === 'UNKNOWN')) {
      await this.#restore(generation, 'command');
      return;
    }

    if (result.intent === 'STOP_LISTENING') {
      this.sessionActive = false;
      this.conversationActive = false;
      this.backgroundPaused = false;
      this.#clearTimers('stop-listening');
      await this.recognition.stop?.();
      this.resumeMode = 'idle';
      const outcome = await this.#speak(assistantResponse(this.language, 'stoppedListening'), this.language);
      if (outcome.interrupted || !this.#isCurrent(generation)) return;
      if (this.state !== 'IDLE') this.#go('IDLE');
      return;
    }

    if (result.intent === 'GOODBYE') {
      await this.#finishGoodbye(generation, fromSession);
      return;
    }

    if (result.intent === 'GO_TO_SLEEP') {
      this.conversationActive = false;
      this.#clearInactivity('sleep');
      this.resumeMode = 'sleep';
      const outcome = await this.#speak(assistantResponse(this.language, 'wentToSleep'), this.language);
      if (outcome.interrupted || !this.#isCurrent(generation)) return;
      if (fromSession && this.sessionActive) await this.#restore(generation, 'sleep');
      else if (this.state === 'SPEAKING') this.#go('IDLE');
      return;
    }

    if (result.intent === 'WAKE_UP') {
      this.resumeMode = 'wake';
      const outcome = await this.#speak(assistantResponse(this.language, 'wokeUp'), this.language);
      if (outcome.interrupted || !this.#isCurrent(generation)) return;
      if (fromSession && this.sessionActive) await this.#restore(generation, 'wake');
      else if (this.state === 'SPEAKING') this.#go('IDLE');
      return;
    }

    if (result.intent === 'STOP_SPEAKING') {
      this.synthesis.cancel();
      this.lastResponse = assistantResponse(this.language, 'stoppedSpeaking');
      this.lastResponseLanguage = this.language;
      this.responseSerial += 1;
      this.speech = { spoken: false, reason: 'stopped_by_command', language: this.language, text: this.lastResponse };
      this.#emit();
      if (fromSession && this.sessionActive) {
        await this.#restore(generation, origin === 'SLEEPING' ? 'sleep' : this.#listeningMode());
      }
      else if (this.state === 'PROCESSING') this.#go('IDLE');
      return;
    }

    if (result.intent === 'REPEAT_RESPONSE') {
      const previous = this.lastResponse;
      const previousLanguage = this.lastResponseLanguage;
      const textToSay = previous || assistantResponse(this.language, 'nothingToRepeat');
      const language = previous ? previousLanguage : this.language;
      this.resumeMode = origin === 'SLEEPING' ? 'sleep' : this.#listeningMode();
      const outcome = await this.#speak(textToSay, language);
      if (outcome.interrupted || !this.#isCurrent(generation)) return;
      if (fromSession && this.sessionActive) await this.#restore(generation, this.resumeMode);
      else if (this.state === 'SPEAKING') this.#go('IDLE');
      return;
    }

    if (result.intent === 'CHANGE_LANGUAGE' && result.targetLanguage) {
      const target = result.targetLanguage;
      this.language = target;
      this.onLanguageChange?.(target);
      const unsupported = !getRecognitionModel(target).supported;
      if (unsupported) {
        this.conversationActive = false;
        this.#clearInactivity('language-unsupported');
      }
      const message = unsupported
        ? assistantResponse(target, 'languageUnsupported')
        : assistantResponse(target, 'languageChanged');
      this.resumeMode = unsupported ? 'wake' : this.#listeningMode();
      const outcome = await this.#speak(message, target);
      if (outcome.interrupted || !this.#isCurrent(generation)) return;
      if (unsupported && fromSession && this.sessionActive) {
        await this.#restore(generation, 'wake');
        return;
      }
      if (unsupported) {
        this.#fail('language_unsupported');
        return;
      }
      if (fromSession && this.sessionActive) await this.#restore(generation, this.#listeningMode());
      else if (this.state === 'SPEAKING') this.#go('IDLE');
      return;
    }

    if (result.intent === 'START_CAMERA' || result.intent === 'STOP_CAMERA' || result.intent === 'SWITCH_CAMERA') {
      await this.#finishCamera(result.intent, generation, fromSession);
      return;
    }

    if (result.intent === 'DESCRIBE_SURROUNDINGS') {
      await this.#finishDescribe(generation, fromSession);
      return;
    }

    if (result.intent === 'CANCEL_SEARCH') {
      await this.#finishCancel(generation, fromSession);
      return;
    }

    if (result.intent === 'FIND_OBJECT') {
      await this.#finishFind(result, generation, fromSession);
      return;
    }

    if (READING_INTENTS.has(result.intent)) {
      await this.#finishReading(result.intent, generation, fromSession);
      return;
    }

    if (this.#searchPhase() === 'confirm' && confirmationAnswer(result.text) === 'yes') {
      await this.#finishAccept(generation, fromSession);
      return;
    }

    if (this.#searchPhase() === 'confirm' && confirmationAnswer(result.text) === 'no') {
      await this.#finishDecline(generation, fromSession);
      return;
    }

      const message =
      this.#searchPhase() === 'confirm' && (result.intent === 'UNKNOWN' || result.intent === 'AMBIGUOUS')
        ? assistantResponse(this.language, 'searchConfirmAgain').replace('{label}', this.objectSearch.getStatus().label ?? '')
        : result.intent === 'FIND_OBJECT' && !result.entity
          ? assistantResponse(this.language, 'clarifyObject')
          : responseFor(result, this.language);
    const mode = this.#listeningMode();
    this.resumeMode = mode;
    const outcome = await this.#speak(message, this.language);
    if (outcome.interrupted || !this.#isCurrent(generation)) return;
    if (fromSession && this.sessionActive) await this.#restore(generation, mode);
    else if (this.state === 'SPEAKING') this.#go('IDLE');
  }

  async #finishFind(result, generation, fromSession) {
    let message;
    if (!result.entity) {
      message = assistantResponse(this.language, 'clarifyObject');
    } else if (!this.objectSearch) {
      message = assistantResponse(this.language, 'visionUnavailable');
    } else {
      this.objectSearch.setLanguage?.(this.language);
      message = this.objectSearch.start(result.entity, this.language).text;
    }
    await this.#speakAndResume(message, generation, fromSession);
  }

  async #finishCancel(generation, fromSession) {
    const message = this.objectSearch
      ? this.objectSearch.cancel().text
      : assistantResponse(this.language, 'searchNotActive');
    await this.#speakAndResume(message, generation, fromSession);
  }

  async #finishAccept(generation, fromSession) {
    const message = this.objectSearch
      ? this.objectSearch.accept().text
      : assistantResponse(this.language, 'searchNotActive');
    await this.#speakAndResume(message, generation, fromSession);
  }

  async #finishDecline(generation, fromSession) {
    const message = this.objectSearch
      ? this.objectSearch.decline().text
      : assistantResponse(this.language, 'searchNotActive');
    await this.#speakAndResume(message, generation, fromSession);
  }

  async #finishGoodbye(generation, fromSession) {
    this.conversationActive = false;
    this.#clearInactivity('goodbye');
    const outcome = await this.#speak(assistantResponse(this.language, 'goodbye'), this.language);
    if (outcome.interrupted || !this.#isCurrent(generation)) return;
    if (fromSession && this.sessionActive) await this.#restore(generation, 'wake');
    else if (this.state === 'SPEAKING') this.#go('IDLE');
  }

  async #speakAndResume(message, generation, fromSession) {
    if (this.disposed || !this.#isCurrent(generation)) return;
    const mode = this.#listeningMode();
    this.resumeMode = mode;
    const outcome = await this.#speak(message, this.language);
    if (outcome.interrupted || !this.#isCurrent(generation)) return;
    if (fromSession && this.sessionActive) await this.#restore(generation, mode);
    else if (this.state === 'SPEAKING') this.#go('IDLE');
  }

  async #finishDescribe(generation, fromSession) {
    let message;
    try {
      message = this.objectDetection
        ? this.objectDetection.describe(this.language)
        : responseFor({ intent: 'DESCRIBE_SURROUNDINGS' }, this.language);
    } catch {
      message = assistantResponse(this.language, 'detectionFailed');
    }
    if (this.disposed || !this.#isCurrent(generation)) return;
    const mode = this.#listeningMode();
    this.resumeMode = mode;
    const outcome = await this.#speak(message, this.language);
    if (outcome.interrupted || !this.#isCurrent(generation)) return;
    if (fromSession && this.sessionActive) await this.#restore(generation, mode);
    else if (this.state === 'SPEAKING') this.#go('IDLE');
  }

  async #finishCamera(intent, generation, fromSession) {
    if (intent === 'START_CAMERA') {
      const starting = await this.#speak(assistantResponse(this.language, 'cameraStarting'), this.language);
      if (starting.interrupted || this.disposed || !this.#isCurrent(generation)) return;
    }
    const message = await this.#cameraResult(intent);
    if (this.disposed || !this.#isCurrent(generation)) return;
    const mode = this.#listeningMode();
    this.resumeMode = mode;
    const outcome = await this.#speak(message, this.language);
    if (outcome.interrupted || !this.#isCurrent(generation)) return;
    if (fromSession && this.sessionActive) await this.#restore(generation, mode);
    else if (this.state === 'SPEAKING') this.#go('IDLE');
  }

  async #cameraResult(intent) {
    if (!this.camera) return assistantResponse(this.language, 'cameraUnavailable');
    try {
      if (intent === 'STOP_CAMERA') {
        const searching = Boolean(this.objectSearch?.getStatus?.().active);
        this.suppressSearch = true;
        this.camera.stop();
        const announced = this.objectSearch?.getStatus?.().announcement;
        this.suppressSearch = false;
        if (searching && announced?.text) {
          this.searchSpokenId = announced.id;
          return announced.text;
        }
        return this.camera.getStatus?.()?.active
          ? assistantResponse(this.language, 'cameraFailed')
          : assistantResponse(this.language, 'cameraStopped');
      }
      if (intent === 'SWITCH_CAMERA') {
        const result = await this.camera.switchCamera();
        if (!result?.ok) return cameraMessage(this.language, result?.error?.code);
        return assistantResponse(this.language, 'cameraSwitched');
      }
      const permission = await this.#cameraPermission();
      if (permission === 'prompt' || permission === 'denied') {
        return assistantResponse(this.language, 'cameraNeedsButton');
      }
      const result = await this.camera.open();
      if (result?.ok === true && result?.active === true) {
        return assistantResponse(this.language, 'cameraStarted');
      }
      if (result?.error?.code === 'permission_denied') {
        return assistantResponse(this.language, 'cameraNeedsButton');
      }
      return cameraMessage(this.language, result?.error?.code);
    } catch {
      return assistantResponse(this.language, 'cameraFailed');
    }
  }

  async #cameraPermission() {
    if (typeof this.permissions?.query !== 'function') return 'unknown';
    try {
      const result = await this.permissions.query('camera');
      return result?.state || 'unknown';
    } catch {
      return 'unknown';
    }
  }

  #matchLanguage(origin, fromSession) {
    if (!fromSession || origin === 'COMMAND_LISTENING') return this.language;
    return WAKE_LANGUAGE;
  }

  async #beginCommand(generation) {
    await this.#restore(generation, 'command');
  }

  #acceptedWhileWaiting(origin, result, wake) {
    if (origin === 'COMMAND_LISTENING' || origin === 'IDLE' || origin === 'ERROR') return true;
    if (origin !== 'WAITING_FOR_WAKE_WORD' && origin !== 'SLEEPING') return true;
    if (wake) return true;
    if (origin === 'SLEEPING' && result.intent === 'GO_TO_SLEEP') return false;
    if (origin === 'WAITING_FOR_WAKE_WORD' && result.intent === 'WAKE_UP') return false;
    return ['STOP_LISTENING', 'GO_TO_SLEEP', 'WAKE_UP', 'REPEAT_RESPONSE', 'STOP_SPEAKING', 'GOODBYE'].includes(result.intent);
  }

  async #finishReading(intent, generation, fromSession) {
    const token = this.readingToken;
    const mode = this.#listeningMode();
    this.resumeMode = mode;

    if (intent === 'STOP_READING') {
      await this.#speakAndResume(assistantResponse(this.language, 'readingStopped'), generation, fromSession);
      return;
    }

    if (intent === 'CONTINUE_READING' || intent === 'READ_AGAIN' || intent === 'READ_SLOWLY') {
      await this.#replayReading(intent, generation, fromSession, token);
      return;
    }

    if (!this.ocr) {
      await this.#speakAndResume(assistantResponse(this.language, 'visionUnavailable'), generation, fromSession);
      return;
    }

    const readMode = intent === 'READ_LABEL' ? 'label' : 'document';
    this.#setReading({ phase: 'camera', mode: readMode, quality: null, text: '', message: '', withheld: false });
    const cameraReady = await this.#ensureCameraForReading();
    if (token !== this.readingToken || !this.#isCurrent(generation)) return;
    if (!cameraReady.ok) {
      this.#setReading({ phase: 'idle', message: cameraReady.message });
      await this.#speakAndResume(cameraReady.message, generation, fromSession);
      return;
    }

    this.#setReading({ phase: 'recognizing' });
    let prepared;
    try {
      prepared = await prepareReading({
        ocr: this.ocr,
        camera: this.camera,
        mode: readMode,
        language: this.language,
        isCancelled: () => this.readingToken !== token || !this.#isCurrent(generation) || this.disposed,
      });
    } catch {
      prepared = { ok: false, error: 'worker_failed' };
    }
    if (prepared?.cancelled || this.readingToken !== token || !this.#isCurrent(generation)) return;
    if (!prepared?.ok) {
      const message = prepared.error === 'worker_failed' || prepared.error === 'model_missing'
        ? assistantResponse(this.language, 'readingFailed')
        : cameraMessage(this.language, prepared.error);
      this.#setReading({ phase: 'idle', message, quality: 'error' });
      await this.#speakAndResume(message, generation, fromSession);
      return;
    }

    const chunks = this.#readingChunks(prepared.utterances);
    this.reading = { chunks, nextIndex: 0, rate: null };
    this.#setReading({
      phase: 'speaking',
      quality: prepared.quality,
      text: prepared.displayText,
      withheld: prepared.withheld,
      message: '',
      diagnostic: prepared.diagnostic ?? null,
    });
    const outcome = await this.#playReading(generation, token);
    if (outcome === 'stopped' || !this.#isCurrent(generation)) return;
    this.#setReading({ phase: 'done' });
    if (fromSession && this.sessionActive) await this.#restore(generation, mode);
    else if (this.state === 'SPEAKING') this.#go('IDLE');
  }

  async #replayReading(intent, generation, fromSession, token) {
    if (!this.reading?.chunks?.length) {
      await this.#speakAndResume(assistantResponse(this.language, 'readingNone'), generation, fromSession);
      return;
    }
    if (intent === 'READ_AGAIN' || intent === 'READ_SLOWLY') this.reading.nextIndex = 0;
    if (intent === 'READ_SLOWLY') this.reading.rate = MIN_READING_RATE;
    if (intent === 'READ_AGAIN') this.reading.rate = null;
    if (intent === 'CONTINUE_READING' && this.reading.nextIndex >= this.reading.chunks.length) {
      await this.#speakAndResume(assistantResponse(this.language, 'readingFinished'), generation, fromSession);
      return;
    }
    this.#setReading({ phase: 'speaking' });
    const outcome = await this.#playReading(generation, token);
    if (outcome === 'stopped' || !this.#isCurrent(generation)) return;
    this.#setReading({ phase: 'done' });
    if (fromSession && this.sessionActive) await this.#restore(generation, this.#listeningMode());
    else if (this.state === 'SPEAKING') this.#go('IDLE');
  }

  async #playReading(generation, token) {
    this.readingActive = true;
    this.#setReading({ phase: 'speaking' });
    try {
      while (this.reading && this.reading.nextIndex < this.reading.chunks.length) {
        if (token !== this.readingToken || !this.#isCurrent(generation) || this.disposed) return 'stopped';
        const chunk = this.reading.chunks[this.reading.nextIndex];
        const outcome = await this.#speak(chunk.text, chunk.language, { rate: this.reading.rate, token });
        if (outcome.interrupted || token !== this.readingToken || !this.#isCurrent(generation)) return 'stopped';
        this.reading.nextIndex += 1;
        this.#emit();
      }
      return 'done';
    } finally {
      this.readingActive = false;
      this.#emit();
    }
  }

  #readingChunks(utterances) {
    const englishVoice = this.synthesis.selectVoice?.('en-IN');
    const resolved = [];
    let announced = false;
    for (const utterance of utterances ?? []) {
      if (utterance.literal && !englishVoice) {
        if (!announced) {
          resolved.push({ text: assistantResponse(this.language, 'readingVoiceMissing'), language: this.language });
          announced = true;
        }
        continue;
      }
      resolved.push({
        text: utterance.literal ? utterance.text : assistantResponse(utterance.language, utterance.text),
        language: utterance.language,
      });
    }
    return speechChunks(resolved);
  }

  async #ensureCameraForReading() {
    if (!this.camera?.captureFrame) return { ok: false, message: assistantResponse(this.language, 'cameraUnavailable') };
    if (this.camera.getStatus?.().active) return { ok: true };
    const permission = await this.#cameraPermission();
    if (permission === 'denied') return { ok: false, message: assistantResponse(this.language, 'cameraDenied') };
    if (permission === 'prompt') return { ok: false, message: assistantResponse(this.language, 'cameraNeedsButton') };
    try {
      const result = await this.camera.open();
      if (result?.ok === true && result?.active !== false) return { ok: true };
      if (result?.error?.code === 'permission_denied') {
        return { ok: false, message: assistantResponse(this.language, 'cameraNeedsButton') };
      }
      return { ok: false, message: cameraMessage(this.language, result?.error?.code) };
    } catch {
      return { ok: false, message: assistantResponse(this.language, 'cameraFailed') };
    }
  }

  #setReading(patch) {
    this.readingView = { ...this.readingView, ...patch };
    this.#emit();
  }

  async #speak(text, language, { reminder = false, rate, token } = {}) {
    if (token !== undefined && token !== this.readingToken) return { interrupted: true, result: null };
    const speakId = ++this.speakId;
    if (token !== undefined && token !== this.readingToken) return { interrupted: true, result: null };
    this.#clearInactivity(reminder ? 'reminder-speaking' : 'tts');
    this.lastResponse = text;
    this.lastResponseLanguage = language;
    if (!reminder) this.#trace('command-processing-completed');
    this.#trace(reminder ? 'reminder-tts-started' : 'tts-started', { language });
    if (this.state !== 'SPEAKING') this.#go('SPEAKING');
    const result = await this.synthesis.speak({
      text,
      language,
      rate: sanitizeSpeechRate(rate ?? this.getSpeechRate?.() ?? this.rate),
    });
    if (speakId !== this.speakId) return { interrupted: true, result };
    this.speech = result;
    this.responseSerial += 1;
    this.#emit();
    this.#trace(reminder ? 'reminder-tts-completed' : 'tts-ended', {
      spoken: result?.spoken === true,
      reason: result?.reason ?? null,
    });
    return { interrupted: false, result };
  }

  async #restore(generation, mode) {
    const target = mode === 'command' ? 'COMMAND_LISTENING' : mode === 'sleep' ? 'SLEEPING' : 'WAITING_FOR_WAKE_WORD';
    const captureMode = mode === 'command' ? 'command' : mode === 'sleep' ? 'sleep' : 'wake';
    const recognizerLanguage = mode === 'command' ? this.language : WAKE_LANGUAGE;
    if (!this.#isCurrent(generation) || !this.sessionActive || this.disposed) {
      if (this.state !== 'IDLE' && this.state !== 'ERROR') this.#go('IDLE');
      return;
    }
    if (mode === 'command' && !getRecognitionModel(recognizerLanguage).supported) {
      this.conversationActive = false;
      this.#clearInactivity('language-unsupported');
      const outcome = await this.#speak(assistantResponse(this.language, 'languageUnsupported'), this.language);
      if (outcome.interrupted || !this.#isCurrent(generation)) return;
      await this.#restore(generation, 'wake');
      return;
    }
    const current = this.recognition.getModelStatus?.() ?? { ready: false, language: null };
    const session = this.recognition.getSession?.() ?? { streamCount: 0, mode: null };
    const sameModel = current.ready && current.language === recognizerLanguage && session.streamCount;
    if (!sameModel) {
      if (this.state !== 'LOADING_MODEL') this.#go('LOADING_MODEL');
      const loaded = await this.recognition.loadModel(recognizerLanguage);
      if (!this.#isCurrent(generation)) return;
      if (!loaded.ok) {
        this.sessionActive = false;
        this.conversationActive = false;
        this.#fail(loaded.error || 'model_load_failed');
        return;
      }
    }
    const ready = await this.#delay(this.resumeDelayMs, generation);
    if (!ready) return;
    if (session.mode !== captureMode) this.recognition.setMode?.(captureMode);
    if (!sameModel) {
      const started = await this.recognition.start(recognizerLanguage);
      if (!this.#isCurrent(generation)) {
        await this.recognition.stop?.();
        return;
      }
      if (!started.ok) {
        this.sessionActive = false;
        this.#fail(started.error || 'recognizer_failed');
        return;
      }
    } else {
      const resumed = this.recognition.resume?.() ?? { ok: true };
      if (!this.#isCurrent(generation)) return;
      if (!resumed.ok) {
        this.sessionActive = false;
        this.#fail(resumed.error || 'recognizer_failed');
        return;
      }
    }
    if (this.backgroundPaused) this.recognition.pause?.();
    if (this.state !== target) this.#go(target);
    else if (target === 'COMMAND_LISTENING') this.#trace('listening-for-command');
    if (captureMode === 'command' && target === 'COMMAND_LISTENING') this.#trace('recognition-resumed');
    this.#syncInactivity();
  }

  #onVisibility(hidden) {
    if (this.disposed || !this.sessionActive || !CAPTURE_STATES.has(this.state) && this.state !== 'SPEAKING' && this.state !== 'PROCESSING') {
      return;
    }
    if (hidden) {
      if (!this.backgroundPaused && CAPTURE_STATES.has(this.state)) this.recognition.pause?.();
      this.backgroundPaused = true;
      this.#clearInactivity('tab-hidden');
      this.#emit();
      return;
    }
    if (!this.backgroundPaused) return;
    this.backgroundPaused = false;
    if (CAPTURE_STATES.has(this.state)) this.recognition.resume?.();
    this.#syncInactivity();
    this.#emit();
  }

  #listeningMode() {
    return this.conversationActive ? 'command' : 'wake';
  }

  #noteActivity(reason) {
    this.reminderSent = false;
    this.#clearInactivity(reason);
  }

  #syncInactivity() {
    const ready =
      this.conversationActive &&
      this.sessionActive &&
      !this.disposed &&
      !this.busy &&
      !this.backgroundPaused &&
      !this.reminderSent &&
      this.state === 'COMMAND_LISTENING' &&
      this.getInactivityEnabled?.() !== false;
    if (!ready) {
      this.#clearInactivity(this.#inactivityBlockReason());
      return;
    }
    this.#clearInactivity('reschedule');
    const epoch = this.inactivityEpoch;
    this.inactivityTimer = this.scheduleTimeout(() => {
      if (epoch !== this.inactivityEpoch) return;
      this.inactivityTimer = null;
      this.#trace('inactivity-timer-fired');
      void this.#onInactivity();
    }, this.inactivityMs);
    this.#trace('inactivity-timer-scheduled', { delayMs: this.inactivityMs });
  }

  async #onInactivity() {
    this.#trace('reminder-callback');
    if (this.disposed || !this.sessionActive || !this.conversationActive || this.reminderSent) return;
    if (this.busy || this.state !== 'COMMAND_LISTENING' || this.backgroundPaused) return;
    if (this.visibility.hidden?.()) return;
    if (this.getInactivityEnabled?.() === false) return;
    this.reminderSent = true;
    this.partial = '';
    const generation = this.generation;
    this.recognition.pause?.();
    let outcome;
    try {
      outcome = await this.#speak(assistantResponse(this.language, 'inactivityReminder'), this.language, { reminder: true });
    } catch (error) {
      this.#trace('reminder-tts-failed', { reason: error?.message ?? 'speech_error' });
      outcome = { interrupted: false, result: { spoken: false, reason: 'speech_error' } };
    }
    if (outcome.result?.spoken !== true && !outcome.interrupted) {
      this.#trace('reminder-tts-failed', { reason: outcome.result?.reason ?? 'speech_error' });
    }
    if (outcome.interrupted || !this.#isCurrent(generation)) return;
    if (this.sessionActive && this.conversationActive) await this.#restore(generation, 'command');
  }

  #inactivityBlockReason() {
    if (this.disposed) return 'unmount';
    if (!this.sessionActive || !this.conversationActive) return 'conversation-ended';
    if (this.getInactivityEnabled?.() === false) return 'settings';
    if (this.backgroundPaused || this.visibility.hidden?.()) return 'tab-hidden';
    if (this.busy || this.state === 'SPEAKING' || this.state === 'PROCESSING') return 'not-ready';
    if (this.reminderSent) return 'already-reminded';
    return 'not-listening';
  }

  #clearInactivity(reason = 'cleared') {
    this.inactivityEpoch += 1;
    if (this.inactivityTimer == null) return;
    this.clearScheduledTimeout(this.inactivityTimer);
    this.inactivityTimer = null;
    this.#trace('inactivity-timer-cleared', { reason });
  }

  #trace(event, details = {}) {
    voiceLog(event, {
      at: new Date().toISOString(),
      state: this.state,
      conversationActive: this.conversationActive,
      ...details,
    });
  }

  #clearTimers(reason = 'session-ended') {
    this.#clearInactivity(reason);
    if (this.resumeTimer != null) {
      this.clearScheduledTimeout(this.resumeTimer);
      this.resumeTimer = null;
    }
    const release = this.resumeWaiter;
    this.resumeWaiter = null;
    release?.();
  }

  async #delay(ms, generation) {
    if (!(ms > 0)) return this.#isCurrent(generation) && this.sessionActive && !this.disposed;
    const pending = await new Promise((resolve) => {
      let settled = false;
      const finish = (value) => {
        if (settled) return;
        settled = true;
        resolve(value);
      };
      this.resumeWaiter = () => finish(false);
      this.resumeTimer = this.scheduleTimeout(() => {
        this.resumeTimer = null;
        this.resumeWaiter = null;
        finish(this.#isCurrent(generation) && this.sessionActive && !this.disposed);
      }, ms);
    });
    return pending === true;
  }

  #searchPhase() {
    return this.objectSearch?.getStatus?.().phase ?? 'idle';
  }

  #onSearch(status) {
    const announcement = status?.announcement;
    if (!announcement || announcement.id === this.searchSpokenId || this.disposed) return;
    if (this.suppressSearch) return;
    const busy =
      this.busy ||
      this.state === 'SPEAKING' ||
      this.state === 'PROCESSING' ||
      this.state === 'LOADING_MODEL' ||
      this.state === 'REQUESTING_PERMISSION';
    if (busy) {
      this.queuedAnnouncement = announcement;
      return;
    }
    void this.#speakSearchNow(announcement);
  }

  async #flushSearch() {
    const next = this.queuedAnnouncement;
    if (!next || next.id === this.searchSpokenId || this.disposed || this.busy) return;
    if (['SPEAKING', 'PROCESSING', 'LOADING_MODEL', 'REQUESTING_PERMISSION'].includes(this.state)) return;
    this.queuedAnnouncement = null;
    await this.#speakSearchNow(next);
  }

  async #speakSearchNow(announcement) {
    if (this.disposed || !announcement || announcement.id === this.searchSpokenId) return;
    const generation = this.generation;
    const origin = this.state;
    if (origin !== 'SPEAKING' && origin !== 'PROCESSING' && !canTransition(origin, 'PROCESSING')) {
      this.queuedAnnouncement = announcement;
      return;
    }
    this.searchSpokenId = announcement.id;
    const mode =
      origin === 'SLEEPING'
        ? 'sleep'
        : origin === 'COMMAND_LISTENING'
          ? 'command'
          : origin === 'WAITING_FOR_WAKE_WORD'
            ? 'wake'
            : 'idle';
    if (CAPTURE_STATES.has(origin)) this.recognition.pause?.();
    if (origin !== 'SPEAKING' && origin !== 'PROCESSING') this.#go('PROCESSING');
    const outcome = await this.#speak(announcement.text, this.language);
    if (outcome.interrupted || !this.#isCurrent(generation)) return;
    const extra = this.queuedAnnouncement;
    if (extra && extra.id !== this.searchSpokenId) {
      this.queuedAnnouncement = null;
      await this.#speakSearchNow(extra);
      return;
    }
    if (mode === 'idle') {
      if (this.state === 'SPEAKING') this.#go('IDLE');
      return;
    }
    if (this.sessionActive) await this.#restore(generation, mode);
    else if (this.state === 'SPEAKING') this.#go('IDLE');
  }

  async #runSearchAction(action) {
    if (this.disposed) return this.getStatus();
    const generation = this.generation;
    const origin = this.state;
    if (origin === 'ERROR') this.#go('IDLE');
    const mode =
      origin === 'SLEEPING'
        ? 'sleep'
        : origin === 'COMMAND_LISTENING'
          ? 'command'
          : origin === 'WAITING_FOR_WAKE_WORD'
            ? 'wake'
            : 'idle';
    if (CAPTURE_STATES.has(this.state)) this.recognition.pause?.();
    if (this.state !== 'PROCESSING' && this.state !== 'SPEAKING') {
      if (!canTransition(this.state, 'PROCESSING')) return this.getStatus();
      this.#go('PROCESSING');
    }
    const message = action();
    const outcome = await this.#speak(message, this.language);
    if (outcome.interrupted || !this.#isCurrent(generation)) return this.getStatus();
    if (mode === 'idle' || !this.sessionActive) {
      if (this.state === 'SPEAKING') this.#go('IDLE');
    } else {
      await this.#restore(generation, mode);
    }
    return this.getStatus();
  }

  #fail(code) {
    const message = voiceError(this.language, code);
    this.error = { code, message };
    this.lastResponse = message;
    this.lastResponseLanguage = this.language;
    this.responseSerial += 1;
    this.speech = { spoken: false, reason: 'error_shown', language: this.language, text: message };
    voiceLog('error', { code, language: this.language, message });
    if (this.state !== 'ERROR') this.#go('ERROR');
    else this.#emit();
  }

  #go(next) {
    if (this.state === next) {
      this.#emit();
      return;
    }
    assertTransition(this.state, next);
    this.state = next;
    if (next !== 'COMMAND_LISTENING') this.partial = '';
    if (next === 'COMMAND_LISTENING') this.#trace('listening-for-command');
    this.#emit();
  }

  #emit() {
    const status = this.getStatus();
    for (const listener of this.listeners) listener(status);
  }

  #isCurrent(generation) {
    return !this.disposed && generation === this.generation;
  }
}

function cleanPartial(value) {
  return String(value ?? '')
    .replace(/\[unk\]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function permissionCode(state) {
  if (state === 'denied') return 'permission_denied';
  if (state === 'unsupported') return 'unsupported_browser';
  return 'microphone_unavailable';
}

function defaultVisibility() {
  if (typeof document === 'undefined') {
    return { hidden: () => false, subscribe() { return () => {}; } };
  }
  return {
    hidden: () => document.visibilityState === 'hidden',
    subscribe(listener) {
      const onChange = () => listener(document.visibilityState === 'hidden');
      document.addEventListener('visibilitychange', onChange);
      return () => document.removeEventListener('visibilitychange', onChange);
    },
  };
}
