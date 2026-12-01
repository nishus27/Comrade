import { describe, expect, it, vi } from 'vitest';
import { CameraService } from '../src/services/vision/CameraService.js';
import { SpeechRecognitionAdapter } from '../src/services/voice/SpeechRecognitionAdapter.js';
import { SpeechSynthesisAdapter } from '../src/services/voice/SpeechSynthesisAdapter.js';
import { VoiceAssistant } from '../src/services/voice/VoiceAssistant.js';
import { createAssistant, emit } from './voiceHarness.js';

function visibilityDouble() {
  return {
    hidden() {
      return this.hiddenValue === true;
    },
    subscribe(listener) {
      this.listener = listener;
      return () => {
        this.listener = null;
      };
    },
    hide() {
      this.hiddenValue = true;
      this.listener?.(true);
    },
    show() {
      this.hiddenValue = false;
      this.listener?.(false);
    },
  };
}

describe('voice assistant', () => {
  it('listens after permission and does not open a second microphone', async () => {
    const harness = createAssistant();
    const first = harness.assistant.startListening({ language: 'en-IN' });
    const second = harness.assistant.startListening({ language: 'en-IN' });
    await first;
    await second;

    expect(harness.getUserMedia).toHaveBeenCalledTimes(1);
    expect(harness.models.models).toHaveLength(1);
    expect(harness.assistant.getStatus()).toMatchObject({
      state: 'WAITING_FOR_WAKE_WORD',
      listening: false,
      wakeListening: true,
    });
    expect(harness.models.models[0].recognizers[0].grammar).toContain('hey comrade');
    expect(harness.assistant.getStatus().recognition.audioLeavesDevice).toBe(false);
  });

  it('reports a denied microphone without starting recognition', async () => {
    const harness = createAssistant({ permission: async () => ({ state: 'denied' }) });
    await harness.assistant.startListening({ language: 'en-IN' });

    expect(harness.getUserMedia).not.toHaveBeenCalled();
    expect(harness.models.models).toHaveLength(0);
    expect(harness.assistant.getStatus()).toMatchObject({
      state: 'ERROR',
      listening: false,
      error: { code: 'permission_denied' },
    });
  });

  it('reports an unsupported browser without opening a model', async () => {
    const recognition = new SpeechRecognitionAdapter({
      createModel: vi.fn(),
      mediaDevices: undefined,
      AudioContext: undefined,
    });
    const assistant = new VoiceAssistant({
      recognition,
      synthesis: new SpeechSynthesisAdapter({ synthesis: { getVoices: () => [], speak() {}, cancel() {} }, speakDelay: 0 }),
      permissions: { request: async () => ({ state: 'unsupported' }) },
    });

    await assistant.startListening({ language: 'en-IN' });
    expect(assistant.getStatus().error.code).toBe('unsupported_browser');
    expect(recognition.createModel).not.toHaveBeenCalled();
  });

  it('reports a missing model file', async () => {
    const resolveModelUrl = vi.fn(async () => {
      const error = new Error('missing');
      error.code = 'model_missing';
      throw error;
    });
    const harness = createAssistant({ resolveModelUrl });
    await harness.assistant.startListening({ language: 'en-IN' });
    expect(harness.assistant.getStatus().error.code).toBe('model_missing');
    expect(harness.getUserMedia).not.toHaveBeenCalled();
  });

  it('recognizes an English command and speaks it at the saved rate', async () => {
    const harness = createAssistant({ rate: 1.3 });
    const status = await harness.assistant.handleUtterance('Hello Comrade.', { language: 'en-IN' });
    expect(status.lastResponse).toBe('Hello! I am COMRADE. How can I help you?');
    expect(status.state).toBe('IDLE');
    expect(harness.synthesis.spoken[0]).toMatchObject({
      text: 'Hello! I am COMRADE. How can I help you?',
      lang: 'en-US',
      rate: 1.3,
    });
  });

  it('recognizes Hindi when a Hindi voice is installed', async () => {
    const harness = createAssistant({
      voices: [{ name: 'Hindi', lang: 'hi-IN', voiceURI: 'hi' }],
    });
    const status = await harness.assistant.handleUtterance('नमस्ते कॉमरेड।', { language: 'hi-IN' });
    expect(status.lastResponse).toBe('नमस्ते! मैं COMRADE हूँ। मैं आपकी कैसे मदद कर सकता हूँ?');
    expect(harness.synthesis.spoken[0].lang).toBe('hi-IN');
    expect(harness.synthesis.spoken[0].text).not.toMatch(/^Hello/);
  });

  it('recognizes Marathi text but does not listen with another language model', async () => {
    const harness = createAssistant({
      voices: [{ name: 'Marathi', lang: 'mr-IN', voiceURI: 'mr' }],
    });
    const heard = await harness.assistant.handleUtterance('नमस्कार कॉम्रेड।', { language: 'mr-IN' });
    expect(heard.lastResponse).toBe('नमस्कार! मी COMRADE आहे. मी तुमची कशी मदत करू शकतो?');
    expect(harness.synthesis.spoken[0].lang).toBe('mr-IN');

    await harness.assistant.startListening({ language: 'mr-IN' });
    expect(harness.recognition.getModelStatus().language).toBe('en-IN');
    expect(harness.assistant.getStatus().state).toBe('WAITING_FOR_WAKE_WORD');
    expect(harness.assistant.getStatus().error).toBeNull();
    expect(harness.assistant.getStatus().lastResponse).toMatch(/मराठी/);
    expect(harness.assistant.getStatus().lastResponse).not.toMatch(/Hindi|हिंदी मॉडल/);
    expect(harness.assistant.getStatus().commandSupported).toBe(false);
  });

  it('switches spoken replies from English to Hindi and back', async () => {
    const harness = createAssistant({
      voices: [
        { name: 'Microsoft David - English (United States)', lang: 'en-US', voiceURI: 'david' },
        { name: 'Microsoft Hemant - Hindi (India)', lang: 'hi-IN', voiceURI: 'hemant' },
      ],
    });

    const english = await harness.assistant.handleUtterance('Hello Comrade.', { language: 'en-IN' });
    expect(english.speech.voiceLang).toMatch(/^en/i);
    expect(harness.synthesis.spoken.at(-1).text).toMatch(/^Hello/);

    const hindi = await harness.assistant.handleUtterance('नमस्ते कॉमरेड।', { language: 'hi-IN' });
    expect(hindi.speech).toMatchObject({ spoken: true, voiceName: 'Microsoft Hemant - Hindi (India)', voiceLang: 'hi-IN' });
    expect(harness.synthesis.spoken.at(-1).text).toMatch(/[\u0900-\u097F]/);
    expect(harness.synthesis.spoken.at(-1).lang).toBe('hi-IN');

    const again = await harness.assistant.handleUtterance('Hello Comrade.', { language: 'en-IN' });
    expect(again.speech.voiceLang).toMatch(/^en/i);
    expect(harness.synthesis.spoken.at(-1).voice.lang).toMatch(/^en/i);
    expect(harness.synthesis.spoken.at(-1).text).toMatch(/^Hello/);
  });

  it('cancels the current utterance when speaking is stopped', async () => {
    const harness = createAssistant({ manualSpeech: true });
    const pending = harness.assistant.handleUtterance('Hello Comrade.', { language: 'en-IN' });
    await vi.waitFor(() => expect(harness.assistant.getStatus().state).toBe('SPEAKING'));
    expect(harness.synthesis.spoken).toHaveLength(1);

    await harness.assistant.stopSpeaking();
    await pending;

    expect(harness.synthesis.spoken).toHaveLength(1);
    expect(harness.assistant.getStatus().speech.reason).toBe('cancelled');
    expect(harness.assistant.getStatus().state).toBe('IDLE');
  });

  it('does not speak Hindi with an English voice', async () => {
    const harness = createAssistant();
    const status = await harness.assistant.handleUtterance('नमस्ते कॉमरेड।', { language: 'hi-IN' });
    expect(status.lastResponse).toMatch(/[\u0900-\u097F]/);
    expect(status.speech).toMatchObject({ spoken: false, reason: 'voice_unavailable' });
    expect(harness.synthesis.spoken).toHaveLength(0);
  });

  it('stops speech, repeats the last reply, and stops the microphone', async () => {
    const harness = createAssistant({ manualSpeech: true });
    await harness.assistant.startListening({ language: 'en-IN' });
    emit(harness, 'hey comrade');
    await vi.waitFor(() => expect(harness.assistant.getStatus().state).toBe('SPEAKING'));

    await harness.assistant.stopSpeaking();
    expect(harness.assistant.getStatus().state).toBe('COMMAND_LISTENING');
    expect(harness.recognition.getSession()).toMatchObject({ listening: true, paused: false, streamCount: 1, mode: 'command' });

    harness.synthesis.speak = (utterance) => {
      harness.synthesis.spoken.push(utterance);
      utterance.onend?.();
    };
    emit(harness, 'help me');
    await vi.waitFor(() => expect(harness.assistant.getStatus().state).toBe('COMMAND_LISTENING'));
    expect(harness.assistant.getStatus().lastResponse).toMatch(/help me/i);
    expect(harness.assistant.getStatus().conversationActive).toBe(true);

    await harness.assistant.repeatResponse();
    expect(harness.synthesis.spoken.at(-1).text).toMatch(/help me/i);
    expect(harness.assistant.getStatus().state).toBe('COMMAND_LISTENING');

    await harness.assistant.stopListening();
    expect(harness.audio.stops.length).toBeGreaterThan(0);
    expect(harness.assistant.getStatus()).toMatchObject({ state: 'IDLE', listening: false });
    expect(harness.recognition.getSession().streamCount).toBe(0);
  });

  it('pauses recognition while speaking so the reply is not heard as a command', async () => {
    const harness = createAssistant({ manualSpeech: true });
    await harness.assistant.startListening({ language: 'en-IN' });
    const recognizer = harness.models.models[0].recognizers[0];
    recognizer.handlers.result({ result: { text: 'hey comrade' } });
    await vi.waitFor(() => expect(harness.assistant.getStatus().state).toBe('SPEAKING'));

    recognizer.handlers.result({ result: { text: 'help me' } });
    harness.audio.processor.onaudioprocess?.({ inputBuffer: {} });
    expect(recognizer.accepted).toBe(0);
    expect(harness.assistant.getStatus().lastResponse).toBe('Hello! How can I help you?');

    harness.synthesis.finish();
    await vi.waitFor(() => expect(harness.assistant.getStatus().state).toBe('COMMAND_LISTENING'));
    expect(harness.assistant.getStatus().lastResponse).not.toMatch(/help me/i);
  });

  it('changes to Hindi and refuses to recognize Marathi by substituting a model', async () => {
    const harness = createAssistant({
      voices: [
        { name: 'English', lang: 'en-US', voiceURI: 'en' },
        { name: 'Hindi', lang: 'hi-IN', voiceURI: 'hi' },
      ],
    });
    await harness.assistant.handleUtterance('Speak in Hindi.', { language: 'en-IN' });
    expect(harness.onLanguageChange).toHaveBeenCalledWith('hi-IN');
    expect(harness.synthesis.spoken.at(-1).text).toBe('मैं हिंदी में बात करूँगा।');
    expect(harness.synthesis.spoken.at(-1).lang).toBe('hi-IN');

    await harness.assistant.handleUtterance('Speak in Marathi.', { language: 'en-IN' });
    expect(harness.onLanguageChange).toHaveBeenCalledWith('mr-IN');
    expect(harness.assistant.getStatus().error.code).toBe('language_unsupported');
    expect(harness.models.models).toHaveLength(0);
    expect(harness.synthesis.spoken.some((utterance) => utterance.lang.startsWith('mr'))).toBe(false);
  });

  it('returns to the wake phrase after a command without another button press', async () => {
    const harness = createAssistant();
    await harness.assistant.startListening({ language: 'en-IN' });
    emit(harness, 'help me');
    expect(harness.assistant.getStatus().state).toBe('WAITING_FOR_WAKE_WORD');

    emit(harness, 'hey comrade');
    await vi.waitFor(() => expect(harness.assistant.getStatus().state).toBe('COMMAND_LISTENING'));
    expect(harness.assistant.getStatus().lastResponse).toBe('Hello! How can I help you?');

    emit(harness, 'help me');
    await vi.waitFor(() => expect(harness.assistant.getStatus().state).toBe('COMMAND_LISTENING'));
    expect(harness.synthesis.spoken.at(-1).text).toMatch(/help me/i);

    emit(harness, 'hey comrade');
    await vi.waitFor(() => expect(harness.assistant.getStatus().state).toBe('COMMAND_LISTENING'));
    expect(harness.getUserMedia).toHaveBeenCalledTimes(1);
    expect(harness.assistant.getStatus().wake).toMatchObject({ dedicatedModel: false, verifiedForLanguage: true });
  });

  it('sleeps, ignores commands, then wakes without opening another microphone', async () => {
    const harness = createAssistant();
    await harness.assistant.startListening({ language: 'en-IN' });
    emit(harness, 'go to sleep');
    await vi.waitFor(() => expect(harness.assistant.getStatus().state).toBe('SLEEPING'));
    expect(harness.recognition.getSession().streamCount).toBe(1);

    emit(harness, 'help me');
    expect(harness.assistant.getStatus().state).toBe('SLEEPING');
    expect(harness.assistant.getStatus().lastResponse).toMatch(/Going to sleep/);

    emit(harness, 'wake up');
    await vi.waitFor(() => expect(harness.assistant.getStatus().state).toBe('WAITING_FOR_WAKE_WORD'));
    expect(harness.getUserMedia).toHaveBeenCalledTimes(1);
  });

  it('pauses wake detection when the tab is hidden and resumes when it is visible', async () => {
    const visibility = visibilityDouble();
    const harness = createAssistant({ visibility });
    await harness.assistant.startListening({ language: 'en-IN' });
    visibility.hide();
    expect(harness.assistant.getStatus().backgroundPaused).toBe(true);
    expect(harness.recognition.getSession().paused).toBe(true);

    emit(harness, 'hey comrade');
    expect(harness.assistant.getStatus().state).toBe('WAITING_FOR_WAKE_WORD');

    visibility.show();
    expect(harness.assistant.getStatus().backgroundPaused).toBe(false);
    emit(harness, 'hey comrade');
    await vi.waitFor(() => expect(harness.assistant.getStatus().state).toBe('COMMAND_LISTENING'));
  });

  it('hears Hey Comrade with the English model and the Hindi command with the Hindi model', async () => {
    const harness = createAssistant({
      voices: [
        { name: 'English', lang: 'en-US', voiceURI: 'en' },
        { name: 'Hindi', lang: 'hi-IN', voiceURI: 'hi' },
      ],
    });
    await harness.assistant.startListening({ language: 'hi-IN' });
    expect(harness.recognition.getModelStatus()).toMatchObject({ language: 'en-IN', ready: true });
    expect(harness.assistant.getStatus()).toMatchObject({
      state: 'WAITING_FOR_WAKE_WORD',
      language: 'hi-IN',
      modelLanguage: 'en-IN',
      wakeLanguage: 'en-IN',
    });
    expect(harness.assistant.getStatus().wake.independentOfCommandLanguage).toBe(true);
    expect(harness.models.models[0].recognizers.at(-1).grammar).toContain('hey comrade');
    expect(harness.models.models[0].recognizers.at(-1).grammar).not.toContain('सुनना');

    emit(harness, 'मुरार');
    expect(harness.assistant.getStatus().state).toBe('WAITING_FOR_WAKE_WORD');
    expect(harness.recognition.getModelStatus().language).toBe('en-IN');

    emit(harness, 'hey comrade');
    await vi.waitFor(() => expect(harness.assistant.getStatus().state).toBe('COMMAND_LISTENING'));
    expect(harness.recognition.getModelStatus().language).toBe('hi-IN');
    expect(harness.recognition.getSession().mode).toBe('command');
    expect(harness.getUserMedia).toHaveBeenCalledTimes(1);

    emit(harness, 'मेरी मदद करो');
    await vi.waitFor(() => expect(harness.assistant.getStatus().state).toBe('COMMAND_LISTENING'));
    expect(harness.assistant.getStatus().lastResponse).toContain('मदद');
    expect(harness.recognition.getModelStatus().language).toBe('hi-IN');
    expect(harness.synthesis.spoken.at(-1).lang).toMatch(/^hi/i);

    emit(harness, 'कुछ और');
    await vi.waitFor(() => expect(harness.assistant.getStatus().state).toBe('COMMAND_LISTENING'));
    expect(harness.assistant.getStatus().lastResponse).toBe('माफ़ कीजिए, मैं समझ नहीं पाया। कृपया दोबारा बोलें।');
  });

  it('runs camera commands after Hey Comrade and keeps the microphone open', async () => {
    const camera = {
      open: vi.fn(async () => ({ ok: true, active: true })),
      switchCamera: vi.fn(async () => ({ ok: true, active: true })),
      stop: vi.fn(),
    };
    const harness = createAssistant({ camera });
    await harness.assistant.startListening({ language: 'en-IN' });

    emit(harness, 'start camera');
    expect(camera.open).not.toHaveBeenCalled();
    expect(harness.assistant.getStatus().state).toBe('WAITING_FOR_WAKE_WORD');

    emit(harness, 'hey comrade');
    await vi.waitFor(() => expect(harness.assistant.getStatus().state).toBe('COMMAND_LISTENING'));
    emit(harness, 'open camera');
    await vi.waitFor(() => expect(harness.assistant.getStatus().state).toBe('COMMAND_LISTENING'));
    expect(camera.open).toHaveBeenCalledTimes(1);
    expect(harness.assistant.getStatus().lastResponse).toBe('Camera is on.');
    expect(harness.synthesis.spoken.map((utterance) => utterance.text)).toContain('Starting camera.');
    expect(harness.synthesis.spoken.at(-1).text).toBe('Camera is on.');
    expect(harness.recognition.getSession()).toMatchObject({ streamCount: 1, mode: 'command' });
    expect(harness.assistant.getStatus().conversationActive).toBe(true);

    emit(harness, 'hey comrade');
    await vi.waitFor(() => expect(harness.assistant.getStatus().state).toBe('COMMAND_LISTENING'));
    emit(harness, 'switch camera');
    await vi.waitFor(() => expect(harness.assistant.getStatus().lastResponse).toBe('Switched camera.'));
    expect(camera.switchCamera).toHaveBeenCalledTimes(1);

    emit(harness, 'hey comrade');
    await vi.waitFor(() => expect(harness.assistant.getStatus().state).toBe('COMMAND_LISTENING'));
    emit(harness, 'close camera');
    await vi.waitFor(() => expect(harness.assistant.getStatus().lastResponse).toBe('Camera is off.'));
    expect(camera.stop).toHaveBeenCalledTimes(1);
    expect(harness.audio.stops).toHaveLength(0);
    expect(harness.getUserMedia).toHaveBeenCalledTimes(1);
  });

  it('starts the shared camera from one wake result and does not open a second stream', async () => {
    const track = {
      kind: 'video',
      label: 'Integrated',
      stop: vi.fn(),
      getSettings: () => ({ deviceId: 'cam', facingMode: 'user' }),
    };
    const stream = { getTracks: () => [track], getVideoTracks: () => [track], getAudioTracks: () => [] };
    const getUserMedia = vi.fn().mockResolvedValue(stream);
    const camera = new CameraService({
      mediaDevices: {
        getUserMedia,
        enumerateDevices: async () => [{ kind: 'videoinput', deviceId: 'cam', label: 'Integrated' }],
      },
      preferRearCamera: false,
    });
    const video = { srcObject: null, muted: false, videoWidth: 640, videoHeight: 480, play: () => Promise.resolve() };
    camera.attachVideo(video);
    const harness = createAssistant({ camera });
    await harness.assistant.startListening({ language: 'en-IN' });

    emit(harness, 'hey comrade start camera');
    await vi.waitFor(() => expect(harness.assistant.getStatus().lastResponse).toBe('Camera is on.'));
    expect(video.srcObject).toBe(stream);
    expect(getUserMedia).toHaveBeenCalledTimes(1);
    expect(harness.synthesis.spoken.map((utterance) => utterance.text)).toEqual([
      'Hello! How can I help you?',
      'Starting camera.',
      'Camera is on.',
    ]);

    emit(harness, 'hey comrade');
    await vi.waitFor(() => expect(harness.assistant.getStatus().state).toBe('COMMAND_LISTENING'));
    emit(harness, 'turn on camera');
    await vi.waitFor(() => expect(harness.synthesis.spoken.at(-1).text).toBe('Camera is on.'));
    expect(getUserMedia).toHaveBeenCalledTimes(1);

    emit(harness, 'hey comrade');
    await vi.waitFor(() => expect(harness.assistant.getStatus().state).toBe('COMMAND_LISTENING'));
    emit(harness, 'stop camera');
    await vi.waitFor(() => expect(harness.assistant.getStatus().lastResponse).toBe('Camera is off.'));
    expect(track.stop).toHaveBeenCalled();
    expect(video.srcObject).toBeNull();
    expect(harness.recognition.getSession().streamCount).toBe(1);
  });

  it('does not claim the camera is on when permission still needs the button', async () => {
    const camera = { open: vi.fn(), switchCamera: vi.fn(), stop: vi.fn() };
    const harness = createAssistant({ camera, cameraPermission: 'prompt' });
    await harness.assistant.startListening({ language: 'en-IN' });
    emit(harness, 'hey comrade');
    await vi.waitFor(() => expect(harness.assistant.getStatus().state).toBe('COMMAND_LISTENING'));
    emit(harness, 'turn on camera');
    await vi.waitFor(() =>
      expect(harness.assistant.getStatus().lastResponse).toBe(
        'Camera permission is needed. Press Start camera and allow the camera.',
      ),
    );
    expect(camera.open).not.toHaveBeenCalled();
    expect(harness.synthesis.spoken.map((utterance) => utterance.text)).toContain('Starting camera.');
    expect(harness.synthesis.spoken.map((utterance) => utterance.text)).not.toContain('Camera is on.');

    const blockedCamera = { open: vi.fn(), switchCamera: vi.fn(), stop: vi.fn() };
    const denied = createAssistant({ camera: blockedCamera, cameraPermission: 'denied' });
    const status = await denied.assistant.handleUtterance('Start camera.');
    expect(blockedCamera.open).not.toHaveBeenCalled();
    expect(status.lastResponse).toBe('Camera permission is needed. Press Start camera and allow the camera.');
  });

  it('speaks a camera denial and does not treat Marathi text as a working speech model', async () => {
    const camera = {
      open: vi
        .fn()
        .mockResolvedValueOnce({ ok: false, error: { code: 'permission_denied' } })
        .mockResolvedValueOnce({ ok: true, active: true }),
      switchCamera: vi.fn(),
      stop: vi.fn(),
    };
    const harness = createAssistant({
      camera,
      voices: [{ name: 'Marathi', lang: 'mr-IN', voiceURI: 'mr' }],
    });
    const denied = await harness.assistant.handleUtterance('Start camera.', { language: 'en-IN' });
    expect(denied.lastResponse).toBe('Camera permission is needed. Press Start camera and allow the camera.');
    expect(camera.open).toHaveBeenCalledTimes(1);

    const marathi = await harness.assistant.handleUtterance('कॅमेरा सुरू करा', { language: 'mr-IN' });
    expect(marathi.lastResponse).toBe('कॅमेरा सुरू आहे.');
    expect(camera.open).toHaveBeenCalledTimes(2);

    await harness.assistant.startListening({ language: 'mr-IN' });
    expect(harness.recognition.getModelStatus().language).toBe('en-IN');
    expect(harness.assistant.getStatus().state).toBe('WAITING_FOR_WAKE_WORD');
    expect(harness.assistant.getStatus().error).toBeNull();
    expect(harness.assistant.getStatus().lastResponse).toMatch(/मराठी/);
    expect(harness.assistant.getStatus().commandSupported).toBe(false);

    emit(harness, 'hey comrade');
    await vi.waitFor(() => expect(harness.assistant.getStatus().state).toBe('WAITING_FOR_WAKE_WORD'));
    expect(harness.recognition.getModelStatus().language).toBe('en-IN');
    expect(harness.recognition.getSession().mode).toBe('wake');
  });

  it('stops audio tracks when the assistant is disposed', async () => {
    const harness = createAssistant();
    await harness.assistant.startListening({ language: 'en-IN' });
    harness.assistant.dispose();
    expect(harness.audio.stops.length).toBeGreaterThan(0);
    expect(harness.models.models[0].terminated).toBe(true);
    expect(harness.assistant.getStatus().listening).toBe(false);
  });

  it('stops the camera when the assistant is disposed', async () => {
    const camera = { open: vi.fn(async () => ({ ok: true, active: true })), switchCamera: vi.fn(), stop: vi.fn() };
    const harness = createAssistant({ camera });
    await harness.assistant.handleUtterance('Start camera.');
    harness.assistant.dispose();
    expect(camera.stop).toHaveBeenCalledTimes(1);
  });
});
