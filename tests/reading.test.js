import { describe, expect, it, vi } from 'vitest';
import { assistantResponse } from '../src/services/intent/responses.js';
import { splitSpeechChunks } from '../src/services/vision/ocrRead.js';
import { createAssistant, emit } from './voiceHarness.js';

function canvas() {
  return { width: 640, height: 480, getContext: () => null };
}

function cameraDouble({ active = false } = {}) {
  const shot = canvas();
  const camera = {
    status: { active },
    getStatus: () => camera.status,
    open: vi.fn(async () => {
      camera.status.active = true;
      return { ok: true, active: true };
    }),
    requestResolution: vi.fn(async () => ({ ok: true, width: 1280, height: 720 })),
    captureFrame: vi.fn(() => ({ ok: true, canvas: shot, width: shot.width, height: shot.height })),
    stop: vi.fn(),
    shot,
  };
  return camera;
}

function ocrDouble(result) {
  return {
    recognize: vi.fn(async () => result),
    cancel: vi.fn(),
    dispose: vi.fn(),
  };
}

describe('voice reading', () => {
  it('keeps the unavailable reply when no OCR service is connected', async () => {
    const harness = createAssistant({ camera: cameraDouble() });
    const status = await harness.assistant.handleUtterance('Read this text.');
    expect(status.lastResponse).toBe('This feature is not available yet.');
    expect(harness.assistant.getStatus().reading.phase).not.toBe('recognizing');
  });

  it('starts an allowed camera from the voice command and resumes command listening', async () => {
    const camera = cameraDouble();
    const ocr = ocrDouble({ ok: true, text: 'Printed line', confidence: 88 });
    const harness = createAssistant({ camera, ocr, cameraPermission: 'granted' });
    await harness.assistant.startListening({ language: 'en-IN' });
    emit(harness, 'hey comrade');
    await vi.waitFor(() => expect(harness.assistant.getStatus().state).toBe('COMMAND_LISTENING'));
    emit(harness, 'read this');
    await vi.waitFor(() => expect(harness.assistant.getStatus().state).toBe('COMMAND_LISTENING'));
    expect(camera.open).toHaveBeenCalledTimes(1);
    expect(camera.requestResolution).toHaveBeenCalledWith(1280, 720);
    expect(camera.captureFrame).toHaveBeenCalledTimes(1);
    expect(ocr.recognize).toHaveBeenCalledWith(expect.anything(), { psm: 4 });
    expect(camera.shot.width).toBe(0);
    expect(harness.assistant.getStatus().conversationActive).toBe(true);
    expect(harness.assistant.getStatus().reading.text).toBe('Printed line');
    expect(harness.synthesis.spoken.map((item) => item.text)).toContain('Printed line');
  });

  it('does not open the camera again when it is already on', async () => {
    const camera = cameraDouble({ active: true });
    const ocr = ocrDouble({ ok: true, text: 'Already framed', confidence: 90 });
    const harness = createAssistant({ camera, ocr });
    await harness.assistant.handleUtterance('Read this document.');
    expect(camera.open).not.toHaveBeenCalled();
    expect(camera.captureFrame).toHaveBeenCalledTimes(1);
    expect(harness.assistant.getStatus().reading.text).toBe('Already framed');
  });

  it('explains a prompt or a denied camera without calling getUserMedia', async () => {
    const prompted = cameraDouble();
    const promptHarness = createAssistant({ camera: prompted, ocr: ocrDouble({ ok: true, text: 'Hidden', confidence: 90 }), cameraPermission: 'prompt' });
    const promptStatus = await promptHarness.assistant.handleUtterance('Read this.');
    expect(prompted.open).not.toHaveBeenCalled();
    expect(promptStatus.lastResponse).toBe('Camera permission is needed. Press Start camera and allow the camera.');

    const blocked = cameraDouble();
    const deniedHarness = createAssistant({ camera: blocked, ocr: ocrDouble({ ok: true, text: 'Hidden', confidence: 90 }), cameraPermission: 'denied' });
    const deniedStatus = await deniedHarness.assistant.handleUtterance('Read the label.');
    expect(blocked.open).not.toHaveBeenCalled();
    expect(deniedStatus.lastResponse).toBe('Camera access was blocked. The camera is off.');
  });

  it('does not read an uncertain label aloud and does not give dosage advice', async () => {
    const camera = cameraDouble({ active: true });
    const ocr = ocrDouble({ ok: true, text: 'TAKE TWO TABLETS', confidence: 32 });
    const harness = createAssistant({ camera, ocr });
    const status = await harness.assistant.handleUtterance('Read this label.');
    const spoken = harness.synthesis.spoken.map((item) => item.text).join(' ');
    expect(spoken).toMatch(/not certain/i);
    expect(spoken).toMatch(/read the label again/i);
    expect(spoken).toMatch(/dosage or treatment/i);
    expect(spoken).not.toMatch(/TABLETS/);
    expect(status.reading.withheld).toBe(true);
    expect(status.reading.text).toBe('TAKE TWO TABLETS');
    expect(ocr.recognize.mock.calls[0][1]).toEqual({ psm: 6 });
  });

  it('stops the current chunk and continues from the next unfinished chunk', async () => {
    const body = 'alpha beta gamma delta epsilon zeta eta theta iota kappa '.repeat(8).trim();
    const camera = cameraDouble({ active: true });
    const ocr = ocrDouble({ ok: true, text: body, confidence: 91 });
    const harness = createAssistant({ camera, ocr, manualSpeech: true });
    const pending = harness.assistant.handleUtterance('Read this.');
    await vi.waitFor(() => expect(harness.synthesis.spoken.length).toBe(1));
    harness.synthesis.finish();
    await vi.waitFor(() => expect(harness.synthesis.spoken.length).toBe(2));
    harness.synthesis.finish();
    await vi.waitFor(() => expect(harness.synthesis.spoken.length).toBe(3));
    const completed = harness.synthesis.spoken.slice(0, 2).map((item) => item.text);
    const interrupted = harness.synthesis.spoken[2].text;
    await harness.assistant.stopReading();
    await pending;
    expect(harness.assistant.getStatus().reading.phase).toBe('paused');
    expect(harness.synthesis.spoken).toHaveLength(3);
    expect(interrupted).toBe(splitSpeechChunks(body)[1]);

    const continued = harness.assistant.handleUtterance('Continue reading.');
    await vi.waitFor(() => expect(harness.synthesis.spoken.length).toBeGreaterThan(3));
    const resumed = harness.synthesis.spoken[3].text;
    expect(completed).not.toContain(resumed);
    expect(resumed).toBe(interrupted);
    await harness.assistant.stopReading();
    await continued;
  });

  it('reads again from the start and reads slowly without saving the speech rate', async () => {
    const camera = cameraDouble({ active: true });
    const ocr = ocrDouble({ ok: true, text: 'Short notice', confidence: 93 });
    const harness = createAssistant({ camera, ocr, rate: 1.1 });
    await harness.assistant.handleUtterance('Read this.');
    await harness.assistant.handleUtterance('Read slowly.');
    const slow = harness.synthesis.spoken.filter((item) => item.text === 'Short notice').at(-1);
    expect(slow.rate).toBe(0.7);
    await harness.assistant.handleUtterance('Help me.');
    expect(harness.synthesis.spoken.at(-1).rate).toBe(1.1);
    await harness.assistant.handleUtterance('Read again.');
    expect(harness.synthesis.spoken.at(-1).text).toBe('Short notice');
    expect(harness.synthesis.spoken.at(-1).rate).toBe(1.1);
  });

  it('shows English text when this device has no English voice', async () => {
    const camera = cameraDouble({ active: true });
    const ocr = ocrDouble({ ok: true, text: 'Visible only', confidence: 90 });
    const harness = createAssistant({
      camera,
      ocr,
      voices: [{ name: 'Hindi', lang: 'hi-IN', voiceURI: 'hi' }],
    });
    const status = await harness.assistant.handleUtterance('इसे पढ़ो।', { language: 'hi-IN' });
    expect(status.reading.text).toBe('Visible only');
    const spoken = harness.synthesis.spoken.map((item) => item.text).join(' ');
    expect(spoken).toContain(assistantResponse('hi-IN', 'readingVoiceMissing'));
    expect(spoken).not.toContain('Visible only');
  });
});
