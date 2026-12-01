import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { getRecognitionModel } from '../src/services/voice/recognitionModels.js';
import { VoiceAssistant } from '../src/services/voice/VoiceAssistant.js';
import { SpeechSynthesisAdapter } from '../src/services/voice/SpeechSynthesisAdapter.js';
import { describeScene } from '../src/services/vision/describeDetections.js';
import { createDetectionLoop, DETECTION_INTERVAL_MS } from '../src/services/vision/detectionLoop.js';
import { imagePosition } from '../src/services/vision/imagePosition.js';
import { DETECTION_MODEL } from '../src/services/vision/modelCard.js';
import { normalizeDetections } from '../src/services/vision/normalizeDetections.js';
import { ObjectDetectionService } from '../src/services/vision/ObjectDetectionService.js';

function frame() {
  return { width: 300, height: 200 };
}

function box(originX, width = 30) {
  return { originX, originY: 10, width, height: 40 };
}

function named(categoryName, score, originX, extra = {}) {
  return {
    categories: [{ categoryName, score, ...extra }],
    boundingBox: box(originX),
  };
}

describe('image position', () => {
  it('uses the box center against the image width and does not invent a distance', () => {
    expect(imagePosition(box(0, 30), 300)).toBe('left');
    expect(imagePosition(box(90, 30), 300)).toBe('center');
    expect(imagePosition(box(210, 30), 300)).toBe('right');
    expect(imagePosition({ originX: 100, width: 0 }, 300)).toBe('center');
    expect(imagePosition({ originX: 99, width: 0 }, 300)).toBe('left');
    expect(imagePosition({ originX: 201, width: 0 }, 300)).toBe('right');
    expect(imagePosition(null, 300)).toBeNull();
    expect(imagePosition(box(0), 0)).toBeNull();
  });
});

describe('detection results', () => {
  it('keeps model names and drops unnamed, weak, or boxless results', () => {
    const detections = normalizeDetections(
      {
        detections: [
          named('person', 0.91, 0),
          named('chair', 0.8, 120),
          named('bottle', 0.49, 240),
          { categories: [{ displayName: 'Laptop', score: 0.99 }], boundingBox: box(240) },
          { categories: [{ categoryName: 'laptop', score: 0.7 }] },
          { categories: [{ categoryName: '  ', score: 0.9 }], boundingBox: box(0) },
        ],
      },
      300,
      200,
    );

    expect(detections.map((item) => item.label)).toEqual(['person', 'chair']);
    expect(detections.map((item) => item.position)).toEqual(['left', 'center']);
    expect(detections[0]).not.toHaveProperty('distance');
  });

  it('matches the label list stored in the model file', () => {
    const text = readFileSync('public/models/efficientdet_lite0.tflite').toString('latin1');
    const match = text.match(/person\nbicycle\ncar[\s\S]{0,2500}?toothbrush/);
    const labels = match[0]
      .split('\n')
      .map((line) => line.replace(/[^a-z ].*$/g, '').trim())
      .filter((line) => /^[a-z]+(?: [a-z]+)*$/.test(line));
    expect(labels).toEqual([...DETECTION_MODEL.labels]);
    expect(DETECTION_MODEL.labels).toEqual(expect.arrayContaining(['person', 'bottle', 'chair', 'laptop']));
    expect(DETECTION_MODEL.bytes).toBe(7254339);
  });
});

describe('object detection service', () => {
  it('does not load the runtime or invent objects for an invalid frame', async () => {
    const createRuntime = vi.fn();
    const service = new ObjectDetectionService({ createRuntime });
    const result = await service.detect('frame');
    expect(result).toMatchObject({ ok: false, implemented: true, detections: [] });
    expect(result).not.toHaveProperty('objects');
    expect(createRuntime).not.toHaveBeenCalled();
    expect(service.describe('en-IN')).toBe('The camera is off. Start the camera before I describe anything.');
  });

  it('describes only the objects returned by the runtime', async () => {
    const runtime = {
      delegate: 'CPU',
      detect: vi.fn(() => ({
        detections: [named('person', 0.88, 0), named('chair', 0.77, 120), named('laptop', 0.66, 240)],
      })),
      close: vi.fn(),
    };
    const service = new ObjectDetectionService({
      createRuntime: async () => runtime,
      yield: async () => {},
    });
    service.setCameraActive(true);
    const result = await service.detect(frame(), { width: 300, height: 200 });

    expect(runtime.detect).toHaveBeenCalledTimes(1);
    expect(result.detections.map((item) => `${item.label}:${item.position}`)).toEqual([
      'person:left',
      'chair:center',
      'laptop:right',
    ]);
    expect(service.getStatus()).not.toHaveProperty('canvas');
    expect(service.describe('en-IN')).toBe(
      'I see a person on the left, a chair in the center, and a laptop on the right.',
    );
    expect(service.describe('hi-IN')).toBe('मैं person है बाईं ओर, chair है बीच में और laptop है दाईं ओर देख रहा हूँ।');
    expect(service.describe('mr-IN')).toContain('person');
    expect(service.describe('mr-IN')).toMatch(/मला/);

    runtime.detect.mockReturnValue({ detections: [] });
    await service.detect(frame(), { width: 300, height: 200 });
    expect(service.describe('en-IN')).toBe('No recognizable objects were detected.');
    expect(service.describe('hi-IN')).toBe('कोई पहचानने योग्य वस्तु नहीं मिली।');

    service.setCameraActive(false);
    expect(service.getStatus().detections).toEqual([]);
    expect(service.describe('en-IN')).toMatch(/camera is off/i);
    expect(runtime.close).not.toHaveBeenCalled();
    await service.close();
    expect(runtime.close).toHaveBeenCalledTimes(1);
  });

  it('does not publish a result after the camera turns off during loading', async () => {
    let finish;
    const runtime = {
      detect: vi.fn(() => ({ detections: [named('person', 0.9, 0)] })),
      close: vi.fn(),
    };
    const service = new ObjectDetectionService({
      createRuntime: () =>
        new Promise((resolve) => {
          finish = () => resolve(runtime);
        }),
      yield: async () => {},
    });
    service.setCameraActive(true);
    const pending = service.detect(frame(), { width: 300, height: 200 });
    service.setCameraActive(false);
    finish();
    const result = await pending;
    expect(result.ok).toBe(false);
    expect(service.getStatus().detections).toEqual([]);
    expect(service.describe('en-IN')).toMatch(/camera is off/i);
  });

  it('reports a model failure without inventing a scene', async () => {
    const service = new ObjectDetectionService({
      createRuntime: async () => {
        throw new Error('model missing');
      },
      yield: async () => {},
    });
    service.setCameraActive(true);
    const result = await service.detect(frame(), { width: 300, height: 200 });
    expect(result.ok).toBe(false);
    expect(result.error.code).toBe('model_load_failed');
    expect(result.detections).toEqual([]);
    expect(service.describe('en-IN')).toBe(
      'The object detection model could not be loaded. I will not guess what is in view.',
    );
    expect(service.describe('mr-IN')).toMatch(/मॉडेल/);
  });

  it('reports an unsupported browser without a scene', async () => {
    const service = new ObjectDetectionService({
      createRuntime: async () => {
        const error = new Error('WebAssembly is not available.');
        error.code = 'unsupported_browser';
        throw error;
      },
    });
    service.setCameraActive(true);
    const result = await service.detect(frame(), { width: 300, height: 200 });
    expect(result.error.code).toBe('unsupported_browser');
    expect(service.describe('hi-IN')).toBe('यह ब्राउज़र स्थानीय वस्तु पहचान नहीं चला सकता।');
  });
});

describe('detection loop', () => {
  it('runs on an interval, skips overlap and a hidden tab, and stops with the camera', async () => {
    expect(DETECTION_INTERVAL_MS).toBeGreaterThanOrEqual(500);
    const detect = vi.fn(() => new Promise(() => {}));
    const setCameraActive = vi.fn();
    let scheduled;
    const stop = createDetectionLoop({
      camera: {
        captureFrame: () => ({ ok: true, canvas: frame(), width: 300, height: 200 }),
      },
      detector: { detect, setCameraActive },
      schedule(callback) {
        scheduled = callback;
        return 1;
      },
      cancel: vi.fn(),
      isHidden: () => false,
    });
    scheduled();
    expect(detect).toHaveBeenCalledTimes(1);
    stop();
    expect(setCameraActive).toHaveBeenCalledWith(false);

    const skipped = vi.fn();
    createDetectionLoop({
      camera: { captureFrame: () => ({ ok: false }) },
      detector: { detect: skipped, setCameraActive: vi.fn() },
      schedule: () => 1,
      cancel: () => {},
      isHidden: () => true,
    });
    expect(skipped).not.toHaveBeenCalled();
  });

  it('skips a tick while OCR pause is requested and resumes when it is cleared', () => {
    const detect = vi.fn();
    let paused = true;
    let scheduled;
    createDetectionLoop({
      camera: {
        captureFrame: () => ({ ok: true, canvas: frame(), width: 300, height: 200 }),
      },
      detector: { detect, setCameraActive: vi.fn() },
      schedule(callback) {
        scheduled = callback;
        return 1;
      },
      cancel: () => {},
      isHidden: () => false,
      isPaused: () => paused,
    });
    expect(detect).not.toHaveBeenCalled();
    scheduled();
    expect(detect).not.toHaveBeenCalled();
    paused = false;
    scheduled();
    expect(detect).toHaveBeenCalledTimes(1);
  });
});

describe('spoken surroundings', () => {
  function assistantWith(detections, language = 'en-IN') {
    const objectDetection = {
      describe: vi.fn((selected) =>
        describeScene({
          language: selected,
          cameraActive: true,
          modelStatus: 'ready',
          detections,
        }),
      ),
    };
    const spoken = [];
    const assistant = new VoiceAssistant({
      language,
      objectDetection,
      synthesis: new SpeechSynthesisAdapter({
        Utterance: class FakeUtterance {
          constructor(text) {
            this.text = text;
          }
        },
        synthesis: {
          getVoices: () => [{ name: 'English', lang: 'en-US' }],
          speak(utterance) {
            spoken.push(utterance);
            utterance.onend?.();
          },
          cancel() {},
        },
        speakDelay: 0,
      }),
    });
    return { assistant, spoken, objectDetection };
  }

  it('speaks the current detections in English and does not invent objects', async () => {
    const { assistant, spoken } = assistantWith([
      { label: 'person', position: 'left' },
      { label: 'bottle', position: 'right' },
    ]);
    const status = await assistant.handleUtterance('Describe my surroundings.');
    expect(status.lastResponse).toBe('I see a person on the left and a bottle on the right.');
    expect(spoken[0].text).toBe(status.lastResponse);
    expect(status.lastResponse).not.toMatch(/chair|laptop|distance/i);
  });

  it('speaks Hindi text for the same labels and keeps Marathi recognition unsupported', async () => {
    const hindi = assistantWith([{ label: 'person', position: 'center' }], 'hi-IN');
    const hindiStatus = await hindi.assistant.handleUtterance('मेरे आसपास क्या है', { language: 'hi-IN' });
    expect(hindiStatus.lastResponse).toBe('मैं बीच में person देख रहा हूँ।');
    expect(hindiStatus.lastResponse).toMatch(/[\u0900-\u097F]/);

    const marathi = assistantWith([], 'mr-IN');
    const marathiStatus = await marathi.assistant.handleUtterance('माझ्या आजूबाजूला काय आहे', { language: 'mr-IN' });
    expect(marathiStatus.lastResponse).toBe('ओळखता येण्याजोगी कोणतीही वस्तू आढळली नाही.');
    expect(getRecognitionModel('mr-IN').supported).toBe(false);
  });

  it('keeps find and read unavailable when no detector is connected', async () => {
    const assistant = new VoiceAssistant({ language: 'en-IN' });
    const described = await assistant.handleUtterance('Describe my surroundings.');
    expect(described.lastResponse).toBe('This feature is not available yet.');
    const found = await assistant.handleUtterance('Find my bottle.');
    expect(found.lastResponse).toBe('This feature is not available yet.');
  });
});
