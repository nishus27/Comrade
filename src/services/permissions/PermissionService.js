const CONSTRAINTS = {
  camera: { video: true, audio: false },
  microphone: { audio: true, video: false },
};

/**
 * Browser permission helper.
 * query() only reads the current permission state and does not prompt.
 * request() must be called from an explicit user action. It asks for one
 * permission, stops every media track immediately, and does not store audio or video.
 */
export class PermissionService {
  constructor(dependencies = {}) {
    this.permissions = Object.prototype.hasOwnProperty.call(dependencies, 'permissions')
      ? dependencies.permissions
      : globalNavigatorPermissions();
    this.mediaDevices = Object.prototype.hasOwnProperty.call(dependencies, 'mediaDevices')
      ? dependencies.mediaDevices
      : globalMediaDevices();
  }

  async query(kind) {
    if (!isPermissionKind(kind)) {
      return { state: 'unavailable', supported: false, error: 'invalid_kind' };
    }
    if (!this.permissions?.query) {
      return { state: 'unknown', supported: false };
    }
    try {
      const status = await this.permissions.query({ name: kind });
      return { state: normalizePermissionState(status?.state), supported: true };
    } catch {
      return { state: 'unsupported', supported: false };
    }
  }

  async request(kind) {
    if (!isPermissionKind(kind)) {
      return { state: 'unavailable', error: 'invalid_kind' };
    }
    if (!this.mediaDevices?.getUserMedia) {
      return { state: 'unsupported', error: 'unsupported' };
    }

    let stream;
    try {
      stream = await this.mediaDevices.getUserMedia(CONSTRAINTS[kind]);
      return { state: 'granted' };
    } catch (error) {
      const name = error?.name || 'unavailable';
      if (name === 'NotAllowedError' || name === 'SecurityError') {
        return { state: 'denied', error: name };
      }
      return { state: 'unavailable', error: name };
    } finally {
      releaseStream(stream);
    }
  }
}

function isPermissionKind(kind) {
  return Object.prototype.hasOwnProperty.call(CONSTRAINTS, kind);
}

function normalizePermissionState(state) {
  if (state === 'granted' || state === 'denied' || state === 'prompt') return state;
  return 'unknown';
}

function releaseStream(stream) {
  if (!stream || typeof stream.getTracks !== 'function') return;
  for (const track of stream.getTracks()) {
    track.stop();
  }
}

function globalNavigatorPermissions() {
  if (typeof navigator === 'undefined') return undefined;
  return navigator.permissions;
}

function globalMediaDevices() {
  if (typeof navigator === 'undefined') return undefined;
  return navigator.mediaDevices;
}
