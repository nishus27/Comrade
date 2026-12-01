import { describeScene } from './describeDetections.js';
import { createMediaPipeDetector } from './mediapipeDetector.js';
import { DETECTION_MODEL } from './modelCard.js';
import { normalizeDetections } from './normalizeDetections.js';

function defaultYield() {
  return new Promise((resolve) => {
    setTimeout(resolve, 0);
  });
}

function isFrame(image, width, height) {
  return Boolean(image) && typeof image === 'object' && Number(width) > 0 && Number(height) > 0;
}

function isUnsupported(error) {
  return error?.code === 'unsupported_browser' || /WebAssembly|\bwasm\b/i.test(String(error?.message || error));
}

/**
 * Local object detection for one camera session.
 * Frames are passed in and dropped. Nothing is stored or uploaded.
 */
export class ObjectDetectionService {
  constructor(options = {}) {
    this.#createRuntime = options.createRuntime ?? createMediaPipeDetector;
    this.#yield = options.yield ?? defaultYield;
    this.#listeners = new Set();
  }

  #createRuntime;
  #yield;
  #listeners;
  #runtime = null;
  #loading = null;
  #generation = 0;
  #cameraActive = false;
  #status = 'idle';
  #error = null;
  #detections = [];
  #imageWidth = 0;
  #imageHeight = 0;
  #delegate = null;

  getAvailability() {
    return {
      implemented: true,
      local: true,
      uploadsFrames: false,
      storesFrames: false,
      engine: 'mediapipe-tasks-vision',
      model: 'efficientdet_lite0',
      modelFile: DETECTION_MODEL.file,
      license: DETECTION_MODEL.license,
    };
  }

  getStatus() {
    return {
      implemented: true,
      cameraActive: this.#cameraActive,
      modelStatus: this.#status,
      error: this.#error,
      detections: this.#detections,
      imageWidth: this.#imageWidth,
      imageHeight: this.#imageHeight,
      delegate: this.#delegate,
    };
  }

  subscribe(listener) {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  }

  setCameraActive(active) {
    const next = Boolean(active);
    if (next === this.#cameraActive && !(next && (this.#status === 'error' || this.#status === 'unsupported'))) {
      if (!next) this.#clearDetections();
      return;
    }
    this.#cameraActive = next;
    this.#clearDetections();
    if (next && (this.#status === 'error' || this.#status === 'unsupported')) {
      this.#status = this.#runtime ? 'ready' : 'idle';
      this.#error = null;
    }
    this.#emit();
  }

  async detect(image, options = {}) {
    const width = Number(options.width ?? image?.width);
    const height = Number(options.height ?? image?.height);
    if (!isFrame(image, width, height)) {
      return { ok: false, implemented: true, detections: [], error: { code: 'invalid_frame' } };
    }
    if (!this.#cameraActive) {
      return { ok: false, implemented: true, detections: [], error: { code: 'camera_off' } };
    }
    if (this.#status === 'error' || this.#status === 'unsupported') {
      return { ok: false, implemented: true, detections: [], error: this.#error };
    }

    const generation = this.#generation;
    const loaded = await this.#ensureRuntime(generation);
    if (!loaded.ok) return { ok: false, implemented: true, detections: [], error: loaded.error };
    if (!this.#cameraActive || generation !== this.#generation) {
      return { ok: false, implemented: true, detections: [], error: { code: 'camera_off' } };
    }

    try {
      await this.#yield();
      if (!this.#cameraActive || generation !== this.#generation || !this.#runtime) {
        return { ok: false, implemented: true, detections: [], error: { code: 'camera_off' } };
      }
      const raw = this.#runtime.detect(image);
      if (!this.#cameraActive || generation !== this.#generation) {
        return { ok: false, implemented: true, detections: [], error: { code: 'camera_off' } };
      }
      const detections = normalizeDetections(raw, width, height);
      this.#detections = detections;
      this.#imageWidth = width;
      this.#imageHeight = height;
      this.#emit();
      return { ok: true, implemented: true, detections };
    } catch {
      if (!this.#cameraActive || generation !== this.#generation) {
        return { ok: false, implemented: true, detections: [], error: { code: 'camera_off' } };
      }
      this.#status = 'error';
      this.#error = { code: 'detection_failed' };
      this.#detections = [];
      this.#emit();
      return { ok: false, implemented: true, detections: [], error: this.#error };
    }
  }

  describe(language) {
    const status = this.getStatus();
    return describeScene({
      language,
      cameraActive: status.cameraActive,
      modelStatus: status.modelStatus,
      errorCode: status.error?.code,
      detections: status.detections,
    });
  }

  async close() {
    this.#generation += 1;
    this.#cameraActive = false;
    this.#clearDetections();
    const runtime = this.#runtime;
    this.#runtime = null;
    this.#loading = null;
    this.#status = 'idle';
    this.#error = null;
    this.#delegate = null;
    try {
      runtime?.close?.();
    } catch {
      // The runtime is already being released.
    }
    this.#emit();
  }

  async #ensureRuntime(generation) {
    if (this.#runtime) return { ok: true };
    if (this.#loading) return this.#loading;
    this.#status = 'loading';
    this.#error = null;
    this.#emit();
    this.#loading = this.#load(generation).finally(() => {
      this.#loading = null;
    });
    return this.#loading;
  }

  async #load(generation) {
    try {
      const runtime = await this.#createRuntime();
      if (generation !== this.#generation) {
        runtime?.close?.();
        return { ok: false, error: { code: 'camera_off' } };
      }
      this.#runtime = runtime;
      this.#delegate = runtime?.delegate ?? null;
      this.#status = 'ready';
      this.#error = null;
      this.#emit();
      return { ok: true };
    } catch (error) {
      if (generation !== this.#generation) return { ok: false, error: { code: 'camera_off' } };
      const unsupported = isUnsupported(error);
      this.#status = unsupported ? 'unsupported' : 'error';
      this.#error = { code: unsupported ? 'unsupported_browser' : 'model_load_failed' };
      this.#detections = [];
      this.#emit();
      return { ok: false, error: this.#error };
    }
  }

  #clearDetections() {
    this.#detections = [];
    this.#imageWidth = 0;
    this.#imageHeight = 0;
  }

  #emit() {
    const status = this.getStatus();
    for (const listener of this.#listeners) listener(status);
  }
}
