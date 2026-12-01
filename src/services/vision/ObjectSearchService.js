import { assistantResponse } from '../intent/responses.js';
import { imagePosition } from './imagePosition.js';
import { matchObjectQuery } from './objectLabels.js';

const POSITIONS = new Set(['left', 'center', 'right']);

const POSITION_KEYS = Object.freeze({
  left: 'searchPositionLeft',
  center: 'searchPositionCenter',
  right: 'searchPositionRight',
});

function fill(language, key, vars = {}) {
  return assistantResponse(language, key).replace(/\{(\w+)\}/g, (_match, name) => {
    const value = vars[name];
    return value === undefined || value === null ? '' : String(value);
  });
}

function locate(detection, imageWidth) {
  const fromBox = imagePosition(detection?.box, imageWidth);
  if (fromBox) return fromBox;
  return POSITIONS.has(detection?.position) ? detection.position : null;
}

function bestDetection(detections, label, imageWidth) {
  const expected = String(label ?? '').toLowerCase();
  let best = null;
  for (const item of detections ?? []) {
    if (String(item?.label ?? '').toLowerCase() !== expected) continue;
    const position = locate(item, imageWidth);
    if (!position) continue;
    const score = Number(item.score);
    const width = Number(item.box?.width);
    const height = Number(item.box?.height);
    const area = Number.isFinite(width) && Number.isFinite(height) ? width * height : 0;
    const ranked = Number.isFinite(score) ? score : 0;
    if (!best || ranked > best.score || (ranked === best.score && area > best.area)) {
      best = { position, score: ranked, area };
    }
  }
  return best;
}

/**
 * Watches the current MediaPipe detections for one requested category.
 * Position is left, center, or right from the box center. It is not a distance.
 * Speech is emitted only when the target appears, disappears, or the camera stops.
 */
export class ObjectSearchService {
  constructor({ detector = null, camera = null, language = 'en-IN' } = {}) {
    this.#detector = detector;
    this.#camera = camera;
    this.#language = language;
    this.#unsubscribeDetector = detector?.subscribe?.((status) => this.#onDetector(status)) ?? null;
    this.#unsubscribeCamera = camera?.subscribe?.((status) => this.#onCamera(status)) ?? null;
  }

  #detector;
  #camera;
  #language;
  #listeners = new Set();
  #unsubscribeDetector;
  #unsubscribeCamera;
  #closed = false;
  #active = false;
  #phase = 'idle';
  #requested = '';
  #label = null;
  #pendingLabel = null;
  #position = null;
  #found = false;
  #visible = false;
  #missingSpoken = false;
  #waitingNoted = false;
  #message = '';
  #announcement = null;
  #announcementId = 0;

  getAvailability() {
    return {
      implemented: true,
      local: true,
      usesDetectorLabels: true,
      reportsDistance: false,
      monitorsWhileActive: true,
    };
  }

  getStatus() {
    return {
      active: this.#active,
      phase: this.#phase,
      requested: this.#requested,
      label: this.#label,
      position: this.#position,
      found: this.#found,
      message: this.#message,
      announcement: this.#announcement,
    };
  }

  subscribe(listener) {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  }

  setLanguage(language) {
    if (language) this.#language = language;
  }

  start(requested, language = this.#language) {
    if (this.#closed) return { text: fill(language, 'searchUnsupported'), code: 'closed' };
    this.#language = language || this.#language;
    const query = matchObjectQuery(requested);
    this.#clearRuntime();
    this.#requested = String(requested ?? '').trim();

    if (query.kind === 'empty') {
      this.#phase = 'idle';
      this.#requested = '';
      return this.#publish('clarifyObject', {}, false, 'empty');
    }
    if (query.kind === 'unsupported') {
      this.#phase = 'unsupported';
      this.#label = null;
      return this.#publish('searchUnsupported', {}, false, 'unsupported');
    }
    if (query.kind === 'confirm') {
      this.#phase = 'confirm';
      this.#label = query.label;
      this.#pendingLabel = query.label;
      return this.#publish(
        'searchSuggestion',
        { requested: this.#requested, label: query.label },
        false,
        'confirm',
      );
    }
    return this.#begin(query.label);
  }

  accept() {
    if (this.#phase !== 'confirm' || !this.#pendingLabel) {
      return { text: fill(this.#language, 'searchNotActive'), code: 'idle' };
    }
    return this.#begin(this.#pendingLabel);
  }

  decline() {
    if (this.#phase !== 'confirm' || !this.#label) {
      return { text: fill(this.#language, 'searchNotActive'), code: 'idle' };
    }
    const label = this.#label;
    this.#clearRuntime();
    this.#requested = '';
    this.#phase = 'idle';
    return this.#publish('searchSuggestionDeclined', { label }, false, 'declined');
  }

  cancel() {
    const engaged = this.#active || this.#phase === 'confirm';
    this.#clearRuntime();
    this.#requested = '';
    this.#phase = 'idle';
    return this.#publish(engaged ? 'searchCancelled' : 'searchNotActive', {}, false, engaged ? 'cancelled' : 'idle');
  }

  close() {
    this.#closed = true;
    this.#active = false;
    this.#unsubscribeDetector?.();
    this.#unsubscribeCamera?.();
    this.#unsubscribeDetector = null;
    this.#unsubscribeCamera = null;
  }

  #begin(label) {
    this.#label = label;
    this.#pendingLabel = null;
    this.#visible = false;
    this.#missingSpoken = false;
    this.#waitingNoted = false;
    this.#position = null;
    this.#found = false;
    const status = this.#vision();
    if (!status.cameraActive) {
      this.#active = false;
      this.#phase = 'idle';
      return this.#publish('searchCameraOff', {}, false, 'camera_off');
    }
    this.#active = true;
    this.#consider(status, false);
    return { text: this.#message, code: this.#phase };
  }

  #onDetector(status) {
    if (this.#closed || !this.#active) return;
    const vision = this.#vision(status);
    this.#consider(vision, true);
  }

  #onCamera(status) {
    if (this.#closed || !this.#active) return;
    if (status?.active) return;
    this.#halt('camera');
  }

  #vision(detection = this.#detector?.getStatus?.()) {
    const current = detection ?? {
      cameraActive: false,
      modelStatus: 'idle',
      error: null,
      detections: [],
      imageWidth: 0,
    };
    const cameraActive = this.#camera
      ? Boolean(this.#camera.getStatus?.().active)
      : Boolean(current.cameraActive);
    return { ...current, cameraActive };
  }

  #consider(status, announce) {
    if (!this.#active) return;
    if (!status.cameraActive) {
      this.#halt('camera');
      return;
    }
    if (status.modelStatus === 'unsupported') {
      this.#active = false;
      this.#phase = 'stopped';
      this.#publish('searchDetectorUnsupported', {}, announce, 'unsupported_browser');
      return;
    }
    if (status.modelStatus === 'error') {
      this.#active = false;
      this.#phase = 'stopped';
      const key = status.error?.code === 'model_load_failed' ? 'searchModelFailed' : 'searchDetectionFailed';
      this.#publish(key, {}, announce, 'detection_failed');
      return;
    }
    if (status.modelStatus !== 'ready') {
      this.#phase = 'searching';
      this.#position = null;
      this.#found = false;
      if (this.#waitingNoted) {
        this.#emit();
        return;
      }
      this.#waitingNoted = true;
      this.#publish('searchModelLoading', { label: this.#label }, announce, 'loading');
      return;
    }

    const match = bestDetection(status.detections, this.#label, status.imageWidth);
    if (match) {
      const appeared = !this.#visible;
      this.#visible = true;
      this.#missingSpoken = false;
      this.#phase = 'visible';
      this.#position = match.position;
      this.#found = true;
      const foundText = {
        label: this.#label,
        position: assistantResponse(this.#language, POSITION_KEYS[match.position]),
      };
      if (appeared) {
        this.#publish('searchFound', foundText, announce, 'visible');
        return;
      }
      this.#message = fill(this.#language, 'searchFound', foundText);
      this.#emit();
      return;
    }

    const disappeared = this.#visible;
    this.#visible = false;
    this.#position = null;
    this.#found = false;
    this.#phase = 'missing';
    if (disappeared) {
      this.#missingSpoken = true;
      this.#publish('searchDisappeared', { label: this.#label }, announce, 'missing');
      return;
    }
    if (!this.#missingSpoken) {
      this.#missingSpoken = true;
      this.#publish('searchMissing', { label: this.#label }, announce, 'missing');
      return;
    }
    this.#emit();
  }

  #halt(reason) {
    if (!this.#active) return;
    this.#active = false;
    this.#visible = false;
    this.#position = null;
    this.#found = false;
    this.#phase = 'stopped';
    const key = reason === 'camera' ? 'searchCameraStopped' : 'searchDetectionFailed';
    this.#publish(key, { label: this.#label }, true, reason);
  }

  #publish(key, vars, announce, code) {
    this.#message = fill(this.#language, key, vars);
    if (announce) {
      this.#announcement = { id: ++this.#announcementId, text: this.#message };
    }
    this.#emit();
    return { text: this.#message, code };
  }

  #clearRuntime() {
    this.#active = false;
    this.#visible = false;
    this.#missingSpoken = false;
    this.#waitingNoted = false;
    this.#position = null;
    this.#found = false;
    this.#pendingLabel = null;
    this.#label = null;
  }

  #emit() {
    const status = this.getStatus();
    for (const listener of this.#listeners) listener(status);
  }
}
