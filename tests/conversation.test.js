import { describe, expect, it, vi } from 'vitest';
import { createAssistant, emit } from './voiceHarness.js';

const GREETING = 'Hello! How can I help you?';
const REMINDER = "I'm still here. What would you like me to do?";

function clock() {
  const jobs = [];
  return {
    jobs,
    scheduleTimeout(fn, ms) {
      const handle = { fn, ms, cleared: false, ran: false };
      jobs.push(handle);
      return handle;
    },
    clearScheduledTimeout(handle) {
      if (handle) handle.cleared = true;
    },
    pending() {
      return jobs.filter((job) => !job.cleared && !job.ran);
    },
    fireNext() {
      const job = this.pending()[0];
      if (!job) throw new Error('No timer is waiting.');
      job.ran = true;
      job.fn();
    },
  };
}

function visibilityControl() {
  let hidden = false;
  let listener = null;
  return {
    hidden: () => hidden,
    subscribe(fn) {
      listener = fn;
      return () => {
        if (listener === fn) listener = null;
      };
    },
    hide() {
      hidden = true;
      listener?.(true);
    },
    show() {
      hidden = false;
      listener?.(false);
    },
  };
}

function emitPartial(harness, text) {
  const recognizer = harness.models.models.at(-1).recognizers.at(-1);
  recognizer.handlers.partialresult({ result: { partial: text } });
}

async function activate(harness) {
  await harness.assistant.startListening({ language: harness.assistant.getStatus().language });
  emit(harness, 'hey comrade');
  await vi.waitFor(() => {
    expect(['SPEAKING', 'COMMAND_LISTENING']).toContain(harness.assistant.getStatus().state);
  });
  if (harness.assistant.getStatus().state === 'SPEAKING') harness.synthesis.finish();
  await vi.waitFor(() => expect(harness.assistant.getStatus().state).toBe('COMMAND_LISTENING'));
}

describe('continuous conversation', () => {
  it('activates on the English wake phrase and accepts later commands without it', async () => {
    const harness = createAssistant();
    await harness.assistant.startListening({ language: 'en-IN' });
    expect(harness.assistant.getStatus()).toMatchObject({
      state: 'WAITING_FOR_WAKE_WORD',
      conversationActive: false,
      listening: false,
      wakeListening: true,
    });
    expect(harness.models.models[0].recognizers[0].grammar).toContain('hey comrade');

    emit(harness, 'start camera');
    expect(harness.assistant.getStatus().state).toBe('WAITING_FOR_WAKE_WORD');
    expect(harness.assistant.getStatus().conversationActive).toBe(false);

    emit(harness, 'hey comrade');
    await vi.waitFor(() => expect(harness.assistant.getStatus().state).toBe('COMMAND_LISTENING'));
    expect(harness.assistant.getStatus()).toMatchObject({
      conversationActive: true,
      greetingSpoken: true,
      listening: true,
      lastResponse: GREETING,
    });
    expect(harness.synthesis.spoken.map((utterance) => utterance.text).filter((text) => text === GREETING)).toEqual([
      GREETING,
    ]);

    emit(harness, 'help me');
    await vi.waitFor(() => expect(harness.synthesis.spoken.at(-1).text).toMatch(/help me/i));
    expect(harness.assistant.getStatus()).toMatchObject({
      state: 'COMMAND_LISTENING',
      conversationActive: true,
      listening: true,
    });
    expect(harness.recognition.getSession()).toMatchObject({ streamCount: 1, mode: 'command' });
    expect(harness.getUserMedia).toHaveBeenCalledTimes(1);

    emit(harness, 'what time is it');
    await vi.waitFor(() => expect(harness.assistant.getStatus().state).toBe('COMMAND_LISTENING'));
    expect(harness.assistant.getStatus().lastResponse).toMatch(/understand/i);
    expect(harness.models.models[0].recognizers).toHaveLength(2);
    expect(harness.getUserMedia).toHaveBeenCalledTimes(1);
  });

  it('pauses recognition while speaking and resumes the same microphone after a delay', async () => {
    const timers = clock();
    const harness = createAssistant({
      manualSpeech: true,
      resumeDelayMs: 300,
      scheduleTimeout: timers.scheduleTimeout,
      clearScheduledTimeout: timers.clearScheduledTimeout,
    });
    await harness.assistant.startListening({ language: 'en-IN' });
    const recognizer = harness.models.models[0].recognizers[0];
    recognizer.handlers.result({ result: { text: 'hey comrade' } });
    await vi.waitFor(() => expect(harness.assistant.getStatus().state).toBe('SPEAKING'));
    recognizer.handlers.result({ result: { text: 'help me' } });
    harness.audio.processor.onaudioprocess?.({ inputBuffer: {} });
    expect(recognizer.accepted).toBe(0);
    expect(harness.assistant.getStatus().listening).toBe(false);

    harness.synthesis.finish();
    await vi.waitFor(() => expect(timers.pending().some((job) => job.ms === 300)).toBe(true));
    expect(harness.assistant.getStatus().state).toBe('SPEAKING');
    expect(harness.recognition.getSession().listening).toBe(false);

    timers.fireNext();
    await vi.waitFor(() => expect(harness.assistant.getStatus().state).toBe('COMMAND_LISTENING'));
    expect(harness.assistant.getStatus().listening).toBe(true);
    expect(harness.getUserMedia).toHaveBeenCalledTimes(1);
    expect(harness.recognition.getSession().streamCount).toBe(1);
  });

  it('does not restart the microphone when listening is stopped during the resume delay', async () => {
    const timers = clock();
    const harness = createAssistant({
      resumeDelayMs: 300,
      scheduleTimeout: timers.scheduleTimeout,
      clearScheduledTimeout: timers.clearScheduledTimeout,
    });
    await harness.assistant.startListening({ language: 'en-IN' });
    emit(harness, 'hey comrade');
    await vi.waitFor(() => expect(timers.jobs.some((job) => job.ms === 300 && !job.cleared)).toBe(true));
    const delay = timers.jobs.find((job) => job.ms === 300);
    await harness.assistant.stopListening();
    expect(delay.cleared).toBe(true);
    delay.fn();
    await Promise.resolve();
    expect(harness.assistant.getStatus()).toMatchObject({
      state: 'IDLE',
      listening: false,
      conversationActive: false,
      sessionActive: false,
    });
    expect(harness.recognition.getSession().streamCount).toBe(0);
    expect(harness.getUserMedia).toHaveBeenCalledTimes(1);
  });

  it('speaks the welcome once, then reminds once until the user speaks again', async () => {
    const timers = clock();
    const harness = createAssistant({
      inactivityMs: 45_000,
      getInactivityEnabled: () => true,
      scheduleTimeout: timers.scheduleTimeout,
      clearScheduledTimeout: timers.clearScheduledTimeout,
    });
    await activate(harness);
    expect(harness.synthesis.spoken.filter((utterance) => utterance.text === GREETING)).toHaveLength(1);
    expect(timers.pending().map((job) => job.ms)).toEqual([45_000]);

    const waiting = timers.pending()[0];
    emit(harness, 'help me');
    await vi.waitFor(() => expect(harness.assistant.getStatus().state).toBe('COMMAND_LISTENING'));
    expect(harness.assistant.getStatus().lastResponse).toMatch(/help me/i);
    expect(waiting.cleared).toBe(true);
    expect(timers.pending()).toHaveLength(1);

    timers.fireNext();
    await vi.waitFor(() => expect(harness.synthesis.spoken.at(-1).text).toBe(REMINDER));
    expect(harness.assistant.getStatus()).toMatchObject({
      state: 'COMMAND_LISTENING',
      conversationActive: true,
      listening: true,
    });
    expect(timers.pending()).toHaveLength(0);
    expect(harness.synthesis.spoken.filter((utterance) => utterance.text === REMINDER)).toHaveLength(1);

    emitPartial(harness, '');
    emitPartial(harness, '   ');
    expect(timers.pending()).toHaveLength(0);

    emitPartial(harness, 'find my');
    const afterSpeech = timers.pending()[0];
    emitPartial(harness, 'find my');
    expect(afterSpeech.cleared).toBe(false);
    expect(timers.pending()).toHaveLength(1);

    timers.fireNext();
    await vi.waitFor(() => expect(harness.synthesis.spoken.filter((utterance) => utterance.text === REMINDER)).toHaveLength(2));
    expect(harness.assistant.getStatus()).toMatchObject({ state: 'COMMAND_LISTENING', listening: true });
    expect(timers.pending()).toHaveLength(0);
    expect(harness.recognition.getSession().mode).toBe('command');

    emit(harness, 'help me');
    await vi.waitFor(() => expect(timers.pending()).toHaveLength(1));
    timers.fireNext();
    await vi.waitFor(() => expect(harness.synthesis.spoken.filter((utterance) => utterance.text === REMINDER)).toHaveLength(3));
    expect(timers.pending()).toHaveLength(0);
  });

  it('does not remind when the reminder is turned off or a command is still being handled', async () => {
    const timers = clock();
    const harness = createAssistant({
      manualSpeech: true,
      getInactivityEnabled: () => true,
      scheduleTimeout: timers.scheduleTimeout,
      clearScheduledTimeout: timers.clearScheduledTimeout,
    });
    await activate(harness);
    const armed = timers.pending()[0];
    emit(harness, 'help me');
    await vi.waitFor(() => expect(harness.assistant.getStatus().state).toBe('SPEAKING'));
    armed.fn();
    await Promise.resolve();
    expect(harness.synthesis.spoken.some((utterance) => utterance.text === REMINDER)).toBe(false);

    harness.synthesis.finish();
    await vi.waitFor(() => expect(harness.assistant.getStatus().state).toBe('COMMAND_LISTENING'));
    harness.assistant.setInactivityEnabled(false);
    expect(timers.pending()).toHaveLength(0);
  });

  it('keeps a single 45 second timer and drops it when the conversation or tab ends', async () => {
    const timers = clock();
    const visibility = visibilityControl();
    const harness = createAssistant({
      inactivityMs: 45_000,
      getInactivityEnabled: () => true,
      scheduleTimeout: timers.scheduleTimeout,
      clearScheduledTimeout: timers.clearScheduledTimeout,
      visibility,
    });
    await activate(harness);
    expect(timers.pending().map((job) => job.ms)).toEqual([45_000]);

    harness.assistant.setInactivityEnabled(true);
    expect(timers.pending()).toHaveLength(1);
    expect(timers.jobs.filter((job) => !job.cleared && !job.ran)).toHaveLength(1);

    const armed = timers.pending()[0];
    visibility.hide();
    expect(armed.cleared).toBe(true);
    expect(timers.pending()).toHaveLength(0);
    armed.fn();
    await Promise.resolve();
    expect(harness.synthesis.spoken.some((utterance) => utterance.text === REMINDER)).toBe(false);

    visibility.show();
    await vi.waitFor(() => expect(timers.pending()).toHaveLength(1));

    const beforeGoodbye = timers.pending()[0];
    emit(harness, 'goodbye');
    await vi.waitFor(() => expect(harness.assistant.getStatus().state).toBe('WAITING_FOR_WAKE_WORD'));
    expect(beforeGoodbye.cleared).toBe(true);
    expect(timers.pending()).toHaveLength(0);
    expect(harness.assistant.getStatus().conversationActive).toBe(false);
    beforeGoodbye.fn();
    await Promise.resolve();
    expect(harness.synthesis.spoken.filter((utterance) => utterance.text === REMINDER)).toHaveLength(0);
    expect(harness.recognition.getSession()).toMatchObject({ streamCount: 1, mode: 'wake' });

    emit(harness, 'hey comrade');
    await vi.waitFor(() => expect(harness.assistant.getStatus().state).toBe('COMMAND_LISTENING'));
    expect(timers.pending()).toHaveLength(1);
    const beforeStop = timers.pending()[0];
    emit(harness, 'stop listening');
    await vi.waitFor(() => expect(harness.assistant.getStatus().state).toBe('IDLE'));
    expect(beforeStop.cleared).toBe(true);
    expect(timers.pending()).toHaveLength(0);
    beforeStop.fn();
    await Promise.resolve();
    expect(harness.synthesis.spoken.filter((utterance) => utterance.text === REMINDER)).toHaveLength(0);
    expect(harness.getUserMedia).toHaveBeenCalledTimes(1);
    expect(harness.recognition.getSession().streamCount).toBe(0);
  });

  it('ends the conversation on goodbye and stop listening, and keeps it for camera and search', async () => {
    const camera = { open: vi.fn(async () => ({ ok: true, active: true })), switchCamera: vi.fn(), stop: vi.fn() };
    let searching = true;
    const search = {
      setLanguage() {},
      getStatus: () => ({ phase: searching ? 'searching' : 'idle', active: searching, label: 'bottle', announcement: null }),
      start: () => ({ text: 'I cannot find a bottle in the current camera view.' }),
      cancel() {
        searching = false;
        return { text: 'I stopped searching.' };
      },
    };
    const harness = createAssistant({ camera, objectSearch: search });
    await activate(harness);

    emit(harness, 'stop camera');
    await vi.waitFor(() => expect(harness.assistant.getStatus().lastResponse).toBe('Camera is off.'));
    expect(camera.stop).toHaveBeenCalledTimes(1);
    expect(harness.assistant.getStatus()).toMatchObject({
      state: 'COMMAND_LISTENING',
      conversationActive: true,
    });
    expect(harness.audio.stops).toHaveLength(0);

    emit(harness, 'find my bottle');
    await vi.waitFor(() => expect(harness.assistant.getStatus().state).toBe('COMMAND_LISTENING'));
    expect(harness.assistant.getStatus().lastResponse).toBe('I cannot find a bottle in the current camera view.');
    expect(harness.assistant.getStatus().conversationActive).toBe(true);

    emit(harness, 'stop searching');
    await vi.waitFor(() => expect(harness.assistant.getStatus().state).toBe('COMMAND_LISTENING'));
    expect(harness.assistant.getStatus().lastResponse).toBe('I stopped searching.');
    expect(search.getStatus().active).toBe(false);
    expect(harness.assistant.getStatus()).toMatchObject({
      state: 'COMMAND_LISTENING',
      conversationActive: true,
    });
    expect(harness.recognition.getSession().streamCount).toBe(1);

    emit(harness, 'goodbye');
    await vi.waitFor(() => expect(harness.assistant.getStatus().state).toBe('WAITING_FOR_WAKE_WORD'));
    expect(harness.assistant.getStatus()).toMatchObject({
      conversationActive: false,
      listening: false,
      wakeListening: true,
      lastResponse: 'Goodbye. Say Hey Comrade when you want to talk again.',
    });
    expect(harness.recognition.getSession()).toMatchObject({ streamCount: 1, mode: 'wake' });
    expect(harness.synthesis.spoken.filter((utterance) => utterance.text === GREETING)).toHaveLength(1);

    emit(harness, 'help me');
    expect(harness.assistant.getStatus().state).toBe('WAITING_FOR_WAKE_WORD');

    emit(harness, 'hey comrade');
    await vi.waitFor(() => expect(harness.assistant.getStatus().state).toBe('COMMAND_LISTENING'));
    expect(harness.synthesis.spoken.filter((utterance) => utterance.text === GREETING)).toHaveLength(1);

    emit(harness, 'stop listening');
    await vi.waitFor(() => expect(harness.assistant.getStatus().state).toBe('IDLE'));
    expect(harness.assistant.getStatus()).toMatchObject({
      listening: false,
      conversationActive: false,
      sessionActive: false,
    });
    expect(harness.recognition.getSession().streamCount).toBe(0);
    expect(harness.getUserMedia).toHaveBeenCalledTimes(1);
    emit(harness, 'hey comrade');
    expect(harness.assistant.getStatus().state).toBe('IDLE');
    expect(harness.getUserMedia).toHaveBeenCalledTimes(1);
  });

  it('keeps the Hindi recognizer for later commands and reports a dead microphone', async () => {
    const harness = createAssistant({
      language: 'hi-IN',
      voices: [
        { name: 'English', lang: 'en-US', voiceURI: 'en' },
        { name: 'Hindi', lang: 'hi-IN', voiceURI: 'hi' },
      ],
    });
    await activate(harness);
    expect(harness.recognition.getModelStatus().language).toBe('hi-IN');
    expect(harness.synthesis.spoken.at(-1).lang).toMatch(/^hi/i);

    emit(harness, 'मेरी मदद करो');
    await vi.waitFor(() => expect(harness.assistant.getStatus().state).toBe('COMMAND_LISTENING'));
    expect(harness.assistant.getStatus().lastResponse).toContain('मदद');
    expect(harness.assistant.getStatus()).toMatchObject({
      conversationActive: true,
      language: 'hi-IN',
    });
    expect(harness.recognition.getModelStatus().language).toBe('hi-IN');
    expect(harness.recognition.getSession().mode).toBe('command');
    expect(harness.getUserMedia).toHaveBeenCalledTimes(1);

    harness.audio.track.onended();
    await vi.waitFor(() => expect(harness.assistant.getStatus().state).toBe('ERROR'));
    expect(harness.assistant.getStatus()).toMatchObject({
      listening: false,
      conversationActive: false,
      sessionActive: false,
    });
    expect(harness.recognition.getSession().streamCount).toBe(0);
    expect(harness.getUserMedia).toHaveBeenCalledTimes(1);
  });

  it('drops inactivity timers when the session is disposed', async () => {
    const timers = clock();
    const harness = createAssistant({
      getInactivityEnabled: () => true,
      scheduleTimeout: timers.scheduleTimeout,
      clearScheduledTimeout: timers.clearScheduledTimeout,
    });
    await activate(harness);
    expect(timers.pending()).toHaveLength(1);
    harness.assistant.dispose();
    expect(timers.pending()).toHaveLength(0);
    expect(harness.assistant.getStatus().listening).toBe(false);
    expect(harness.audio.stops.length).toBeGreaterThan(0);
  });
});
