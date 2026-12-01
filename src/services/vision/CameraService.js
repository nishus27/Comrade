/**
 * One local camera stream for preview and still frames.
 * Pictures are not stored or uploaded. This service does not detect objects or read text.
 */
export class CameraService {
  constructor(options = {}) {
    this.mediaDevices = Object.prototype.hasOwnProperty.call(options, 'mediaDevices')
      ? options.mediaDevices
      : defaultMediaDevices();
    this.preferRear = Object.prototype.hasOwnProperty.call(options, 'preferRearCamera')
      ? Boolean(options.preferRearCamera)
      : defaultPreferRear();
    this.createCanvas = options.createCanvas ?? defaultCanvas;
    this.#listeners = new Set();
  }

  #stream = null;
  #video = null;
  #listeners;
  #opening = null;
  #generation = 0;
  #error = null;
  #devices = [];
  #deviceId = null;
  #label = '';
  #facingMode = null;

  getAvailability() {
    return {
      implemented: true,
      local: true,
      uploadsImages: false,
      storesRecordings: false,
      objectDetection: false,
      ocr: false,
      sceneUnderstanding: false,
    };
  }

  getStatus() {
    return {
      implemented: true,
      active: Boolean(this.#stream),
      opening: Boolean(this.#opening),
      error: this.#error,
      deviceId: this.#deviceId,
      label: this.#label,
      facingMode: this.#facingMode,
      cameraCount: this.#devices.length,
      canSwitch: Boolean(this.#stream) && this.#devices.length > 1,
    };
  }

  subscribe(listener) {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  }

  attachVideo(video) {
    this.#video = video ?? null;
    this.#bindPreview();
  }

  detachVideo(video) {
    if (video && this.#video !== video) return;
    if (this.#video) this.#video.srcObject = null;
    this.#video = null;
  }

  open(options = {}) {
    if (this.#opening) return this.#opening;
    if (this.#stream && !options.deviceId) {
      return Promise.resolve({ ...this.getStatus(), ok: true });
    }
    const run = this.#open(options).finally(() => {
      if (this.#opening === run) this.#opening = null;
      this.#emit();
    });
    this.#opening = run;
    this.#emit();
    return run;
  }

  async switchCamera() {
    if (this.#opening) await this.#opening;
    if (!this.#stream) return { ...this.getStatus(), ok: false, error: { code: 'camera_off' } };
    await this.#refreshDevices();
    if (this.#devices.length < 2) {
      return { ...this.getStatus(), ok: false, error: { code: 'single_camera' } };
    }
    const ids = this.#devices.map((device) => device.deviceId).filter(Boolean);
    if (ids.length < 2) {
      return { ...this.getStatus(), ok: false, error: { code: 'camera_unavailable' } };
    }
    const index = Math.max(0, ids.indexOf(this.#deviceId));
    const next = ids[(index + 1) % ids.length];
    if (!next || next === this.#deviceId) {
      return { ...this.getStatus(), ok: false, error: { code: 'single_camera' } };
    }
    return this.open({ deviceId: next, fallbackDeviceId: this.#deviceId });
  }

  stop() {
    this.#generation += 1;
    this.#releaseStream();
    this.#error = null;
    this.#deviceId = null;
    this.#label = '';
    this.#facingMode = null;
    this.#emit();
    return this.getStatus();
  }

  async close() {
    return { ...this.stop(), ok: true };
  }

  getVideoTrackInfo() {
    const track = this.#videoTrack();
    if (!track) return { active: false, settings: null, capabilities: null, capabilitiesAvailable: false };
    const settings = track.getSettings?.() ?? {};
    const size = this.captureSize();
    const capabilities = typeof track.getCapabilities === 'function' ? track.getCapabilities() : null;
    return {
      active: true,
      label: track.label || this.#label,
      settings: {
        width: numberOrNull(settings.width),
        height: numberOrNull(settings.height),
        frameRate: numberOrNull(settings.frameRate),
        facingMode: settings.facingMode || this.#facingMode,
        deviceId: settings.deviceId || this.#deviceId,
      },
      preview: size,
      capabilities: capabilities ? describeCapabilities(capabilities) : null,
      capabilitiesAvailable: Boolean(capabilities),
    };
  }

  /**
   * Asks the open video track for a larger native frame.
   * Uses ideal constraints on the existing stream. A failure leaves the current resolution in place.
   */
  async requestResolution(width, height) {
    const track = this.#videoTrack();
    if (!track) return { ok: false, applied: false, fallback: true, error: { code: 'camera_off' } };
    const before = this.captureSize();
    const requested = { width, height };
    if (before.width >= width && before.height >= height && before.width > 0 && before.height > 0) {
      return {
        ok: true,
        applied: false,
        fallback: false,
        alreadyAtTarget: true,
        reason: 'already_at_target',
        requested,
        before,
        after: before,
      };
    }
    if (typeof track.applyConstraints !== 'function') {
      return { ok: true, applied: false, fallback: true, reason: 'apply_constraints_unavailable', requested, before, after: before };
    }
    try {
      await track.applyConstraints({
        width: { ideal: width },
        height: { ideal: height },
      });
    } catch (error) {
      const after = this.captureSize();
      return {
        ok: true,
        applied: false,
        fallback: true,
        reason: error?.name || 'constraint_failed',
        requested,
        before,
        after,
      };
    }
    const after = await this.#waitForPreviewSize(before);
    const increased = after.width > before.width || after.height > before.height;
    return {
      ok: true,
      applied: true,
      fallback: !increased,
      reason: increased ? null : 'size_unchanged',
      requested,
      before,
      after,
    };
  }

  captureFrame() {
    if (!this.#stream) {
      return { ok: false, implemented: true, error: { code: 'camera_off' } };
    }
    const video = this.#video;
    const width = video?.videoWidth ?? 0;
    const height = video?.videoHeight ?? 0;
    if (!video || width < 1 || height < 1) {
      return { ok: false, implemented: true, error: { code: 'frame_not_ready' } };
    }
    try {
      const canvas = this.createCanvas();
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext?.('2d');
      if (!context || typeof context.drawImage !== 'function') {
        return { ok: false, implemented: true, error: { code: 'frame_capture_failed' } };
      }
      context.drawImage(video, 0, 0, width, height);
      return { ok: true, implemented: true, canvas, image: canvas, width, height, error: null };
    } catch {
      return { ok: false, implemented: true, error: { code: 'frame_capture_failed' } };
    }
  }

  async #open(options) {
    if (!this.mediaDevices?.getUserMedia) {
      this.#error = { code: 'unsupported_browser' };
      this.#emit();
      return { ...this.getStatus(), ok: false };
    }

    const generation = this.#generation;
    const first = await this.#requestStream(this.#constraints(options), generation);
    if (first === ABANDONED) return this.getStatus();
    let stream = first?.failed ? null : first;
    let failure = first?.failed ?? null;
    if (!stream && options.fallbackDeviceId) {
      const second = await this.#requestStream(this.#constraints({ deviceId: options.fallbackDeviceId }), generation);
      if (second === ABANDONED) return this.getStatus();
      stream = second?.failed ? null : second;
      failure = second?.failed ?? failure;
    }
    if (!stream) {
      const code = mapMediaError(failure);
      if (!this.#stream) this.#error = { code };
      this.#emit();
      return { ...this.getStatus(), ok: false, error: { code } };
    }

    this.#adopt(stream);
    await this.#refreshDevices();
    if (generation !== this.#generation) return this.getStatus();
    this.#error = null;
    this.#emit();
    return { ...this.getStatus(), ok: true };
  }

  async #requestStream(constraints, generation) {
    const attempt = async (value) => {
      const stream = await this.mediaDevices.getUserMedia(value);
      if (generation !== this.#generation) {
        releaseStream(stream);
        return ABANDONED;
      }
      return stream;
    };
    try {
      return await attempt(constraints);
    } catch (error) {
      if (error?.name === 'OverconstrainedError') {
        try {
          return await attempt({ video: true, audio: false });
        } catch (retryError) {
          if (generation !== this.#generation) return ABANDONED;
          return { failed: retryError };
        }
      }
      if (generation !== this.#generation) return ABANDONED;
      return { failed: error };
    }
  }

  #constraints(options) {
    if (options.deviceId) {
      return { audio: false, video: { deviceId: { exact: options.deviceId } } };
    }
    const facing = options.facingMode || (this.preferRear ? 'environment' : 'user');
    return { audio: false, video: { facingMode: { ideal: facing } } };
  }

  #adopt(stream) {
    for (const track of stream.getAudioTracks?.() ?? []) track.stop();
    releaseStream(this.#stream);
    this.#stream = stream;
    const track = stream.getVideoTracks?.()[0];
    const settings = track?.getSettings?.() ?? {};
    this.#deviceId = settings.deviceId || null;
    this.#facingMode = settings.facingMode || null;
    this.#label = track?.label || '';
    this.#bindPreview();
  }

  async #refreshDevices() {
    if (!this.mediaDevices?.enumerateDevices) return;
    try {
      const listed = await this.mediaDevices.enumerateDevices();
      this.#devices = (listed ?? []).filter((device) => device.kind === 'videoinput');
    } catch {
      this.#devices = [];
    }
    const match = this.#devices.find((device) => device.deviceId === this.#deviceId);
    if (match?.label) this.#label = match.label;
  }

  #videoTrack() {
    return this.#stream?.getVideoTracks?.()[0] ?? null;
  }

  captureSize() {
    const settings = this.#videoTrack()?.getSettings?.() ?? {};
    const width = this.#video?.videoWidth || settings.width || 0;
    const height = this.#video?.videoHeight || settings.height || 0;
    return {
      width,
      height,
      settingsWidth: numberOrNull(settings.width),
      settingsHeight: numberOrNull(settings.height),
    };
  }

  async #waitForPreviewSize(previous) {
    const deadline = Date.now() + 800;
    let latest = this.captureSize();
    while (Date.now() < deadline) {
      latest = this.captureSize();
      if (latest.width !== previous.width || latest.height !== previous.height) return latest;
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    return latest;
  }

  #bindPreview() {
    const video = this.#video;
    if (!video) return;
    if (!this.#stream) {
      video.srcObject = null;
      return;
    }
    video.srcObject = this.#stream;
    video.muted = true;
    try {
      const play = video.play?.();
      play?.catch?.(() => {});
    } catch {
      // A test DOM may not implement playback. The stream is still attached.
    }
  }

  #releaseStream() {
    releaseStream(this.#stream);
    this.#stream = null;
    if (this.#video) this.#video.srcObject = null;
  }

  #emit() {
    const status = this.getStatus();
    for (const listener of this.#listeners) listener(status);
  }
}

const ABANDONED = Symbol('abandoned-camera-request');

function mapMediaError(error) {
  const name = error?.name || '';
  if (name === 'NotAllowedError' || name === 'PermissionDeniedError' || name === 'SecurityError') {
    return 'permission_denied';
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') return 'camera_missing';
  return 'camera_unavailable';
}

function releaseStream(stream) {
  if (!stream || typeof stream.getTracks !== 'function') return;
  for (const track of stream.getTracks()) track.stop();
}

function defaultMediaDevices() {
  if (typeof navigator === 'undefined') return undefined;
  return navigator.mediaDevices;
}

function defaultPreferRear() {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  try {
    return window.matchMedia('(pointer: coarse)').matches && window.matchMedia('(max-width: 48rem)').matches;
  } catch {
    return false;
  }
}

function defaultCanvas() {
  return document.createElement('canvas');
}

function numberOrNull(value) {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function describeCapabilities(capabilities) {
  return {
    width: rangeOf(capabilities.width),
    height: rangeOf(capabilities.height),
    frameRate: rangeOf(capabilities.frameRate),
    facingMode: Array.isArray(capabilities.facingMode) ? capabilities.facingMode.slice() : [],
  };
}

function rangeOf(value) {
  if (!value || typeof value !== 'object') return null;
  return {
    min: numberOrNull(value.min),
    max: numberOrNull(value.max),
  };
}
