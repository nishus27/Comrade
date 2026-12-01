import { describe, expect, it, vi } from 'vitest';
import { createServices } from '../src/services/createServices.js';
import { NOT_IMPLEMENTED_MESSAGE } from '../src/services/notImplemented.js';
import { PermissionService } from '../src/services/permissions/PermissionService.js';
import { WAKE_PHRASE } from '../src/services/voice/wakePhrase.js';

describe('service boundaries', () => {
  it('keeps vision unimplemented while voice and the wake phrase check report their real limits', async () => {
    const services = createServices();
    const voice = services.voiceAssistant.getStatus();
    const recognition = services.speechRecognition.getAvailability();
    const synthesis = services.speechSynthesis.getAvailability();

    expect(voice.implemented).toBe(true);
    expect(voice.listening).toBe(false);
    expect(voice.state).toBe('IDLE');
    expect(recognition.engine).toBe('vosk');
    expect(recognition.audioLeavesDevice).toBe(false);
    expect(recognition.languages.find((item) => item.language === 'en-IN').supported).toBe(true);
    expect(recognition.languages.find((item) => item.language === 'hi-IN').supported).toBe(true);
    expect(recognition.languages.find((item) => item.language === 'mr-IN')).toMatchObject({
      supported: false,
      model: null,
    });
    expect(synthesis.implemented).toBe(true);
    expect(synthesis.network).toBe(false);

    const wake = await services.wakeWord.start();
    expect(wake.implemented).toBe(true);
    expect(wake.prototype).toBe(true);
    expect(wake.dedicatedModel).toBe(false);
    expect(wake.foregroundOnly).toBe(true);
    expect(wake.worksInBackground).toBe(false);
    expect(wake.phrase).toBe(WAKE_PHRASE);
    expect(wake.verifiedLanguages).toEqual(['en-IN']);
    expect(services.wakeWord.matches('Hey Comrade')).toBe(true);
    expect(services.wakeWord.matches('help me')).toBe(false);

    expect(services.camera.getAvailability()).toMatchObject({
      implemented: true,
      local: true,
      uploadsImages: false,
      storesRecordings: false,
      objectDetection: false,
    });
    expect(services.camera.getStatus().active).toBe(false);
    const frame = services.camera.captureFrame();
    expect(frame.ok).toBe(false);
    expect(frame.error.code).toBe('camera_off');
    expect(frame).not.toHaveProperty('image');

    const detection = await services.objectDetection.detect('frame');
    expect(detection.implemented).toBe(true);
    expect(detection.ok).toBe(false);
    expect(detection.detections).toEqual([]);
    expect(detection.error.code).toBe('invalid_frame');
    expect(detection).not.toHaveProperty('objects');
    expect(services.objectDetection.getAvailability()).toMatchObject({
      implemented: true,
      local: true,
      uploadsFrames: false,
      storesFrames: false,
      engine: 'mediapipe-tasks-vision',
      model: 'efficientdet_lite0',
    });
    expect(services.objectDetection.getStatus().detections).toEqual([]);
    expect(services.objectSearch.getAvailability()).toMatchObject({
      implemented: true,
      local: true,
      reportsDistance: false,
    });
    expect(services.objectSearch.getStatus()).toMatchObject({ active: false, phase: 'idle' });
    expect(services.objectSearch.getStatus()).not.toHaveProperty('distance');

    const ocr = await services.ocr.recognize('frame');
    expect(ocr.implemented).toBe(true);
    expect(ocr.ok).toBe(false);
    expect(ocr.error.code).toBe('invalid_image');
    expect(ocr).not.toHaveProperty('text');
    expect(ocr).not.toHaveProperty('image');
    expect(ocr).not.toHaveProperty('canvas');
    expect(services.ocr.getAvailability()).toMatchObject({
      implemented: true,
      local: true,
      language: 'eng',
      uploadsImages: false,
      storesImages: false,
      network: 'same-origin',
      offlineReady: false,
    });
    expect(JSON.stringify(services.ocr.getAvailability().paths)).not.toMatch(/jsdelivr|cdn\.|https?:/i);

    const scene = await services.sceneUnderstanding.describe('frame');
    expect(scene.implemented).toBe(false);
    expect(scene.status).toBe('not_implemented');
    expect(scene.message).toContain(NOT_IMPLEMENTED_MESSAGE);

    expect(services.wakeWord.getConfiguredPhrase()).toBe(WAKE_PHRASE);
    await expect(services.ocr.recognize('frame')).resolves.not.toHaveProperty('text');
  });

  it('does not open a camera or the browser speech recognizer while idle', async () => {
    const getUserMedia = vi.fn();
    const SpeechRecognition = vi.fn();
    vi.stubGlobal('SpeechRecognition', SpeechRecognition);
    vi.stubGlobal('webkitSpeechRecognition', SpeechRecognition);
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: { getUserMedia },
    });

    const services = createServices();
    services.speechRecognition.getAvailability();
    services.speechSynthesis.getAvailability();
    services.voiceAssistant.getStatus();
    services.camera.getStatus();
    services.camera.captureFrame();
    await services.wakeWord.start();

    expect(getUserMedia).not.toHaveBeenCalled();
    expect(SpeechRecognition).not.toHaveBeenCalled();
  });
});

describe('PermissionService', () => {
  it('does not prompt while querying permission state', async () => {
    const query = vi.fn().mockResolvedValue({ state: 'prompt' });
    const getUserMedia = vi.fn();
    const service = new PermissionService({
      permissions: { query },
      mediaDevices: { getUserMedia },
    });

    await expect(service.query('microphone')).resolves.toMatchObject({ state: 'prompt' });
    expect(getUserMedia).not.toHaveBeenCalled();
  });

  it('stops every track after a successful request and keeps no stream', async () => {
    const stop = vi.fn();
    const stream = { getTracks: () => [{ stop }, { stop }] };
    const getUserMedia = vi.fn().mockResolvedValue(stream);
    const service = new PermissionService({
      permissions: { query: vi.fn() },
      mediaDevices: { getUserMedia },
    });

    await expect(service.request('camera')).resolves.toEqual({ state: 'granted' });
    expect(getUserMedia).toHaveBeenCalledWith({ video: true, audio: false });
    expect(stop).toHaveBeenCalledTimes(2);
    expect(stream.stored).toBeUndefined();
  });

  it('reports an unsupported browser without throwing', async () => {
    const service = new PermissionService({ permissions: undefined, mediaDevices: undefined });
    await expect(service.query('camera')).resolves.toMatchObject({ state: 'unknown' });
    await expect(service.request('microphone')).resolves.toMatchObject({ state: 'unsupported' });
  });
});
