import { describe, expect, it, vi } from 'vitest';
import { CameraService } from '../src/services/vision/CameraService.js';

function videoStream(deviceId, facingMode = 'user') {
  const track = {
    kind: 'video',
    label: deviceId,
    stop: vi.fn(),
    getSettings: () => ({ deviceId, facingMode }),
  };
  const audio = { kind: 'audio', stop: vi.fn() };
  return {
    track,
    audio,
    getTracks: () => [track, audio],
    getVideoTracks: () => [track],
    getAudioTracks: () => [audio],
  };
}

function media({ streams = [], devices = [], fail } = {}) {
  const queue = [...streams];
  const getUserMedia = vi.fn(async () => {
    if (fail) throw fail;
    const next = queue.shift();
    if (!next) throw Object.assign(new Error('missing'), { name: 'NotFoundError' });
    return next;
  });
  return {
    getUserMedia,
    devices: {
      getUserMedia,
      enumerateDevices: async () => devices,
    },
  };
}

describe('CameraService', () => {
  it('uses the front camera on a computer and the rear camera on a phone', async () => {
    const laptop = videoStream('laptop', 'user');
    const laptopMedia = media({ streams: [laptop], devices: [{ kind: 'videoinput', deviceId: 'laptop', label: 'Integrated' }] });
    const desk = new CameraService({ mediaDevices: laptopMedia.devices, preferRearCamera: false });
    await desk.open();
    expect(laptopMedia.getUserMedia).toHaveBeenCalledWith({
      audio: false,
      video: { facingMode: { ideal: 'user' } },
    });

    const phone = videoStream('rear', 'environment');
    const phoneMedia = media({ streams: [phone], devices: [{ kind: 'videoinput', deviceId: 'rear', label: 'Back' }] });
    const mobile = new CameraService({ mediaDevices: phoneMedia.devices, preferRearCamera: true });
    const opened = await mobile.open();
    expect(phoneMedia.getUserMedia).toHaveBeenCalledWith({
      audio: false,
      video: { facingMode: { ideal: 'environment' } },
    });
    expect(opened).toMatchObject({ ok: true, active: true, facingMode: 'environment', label: 'Back' });
    expect(phone.audio.stop).toHaveBeenCalled();
  });

  it('reports permission denial, a missing camera, and an unsupported browser', async () => {
    const denied = Object.assign(new Error('denied'), { name: 'NotAllowedError' });
    const deniedService = new CameraService({ mediaDevices: media({ fail: denied }).devices, preferRearCamera: false });
    await expect(deniedService.open()).resolves.toMatchObject({
      ok: false,
      active: false,
      error: { code: 'permission_denied' },
    });

    const missing = Object.assign(new Error('none'), { name: 'NotFoundError' });
    const missingService = new CameraService({ mediaDevices: media({ fail: missing }).devices, preferRearCamera: false });
    await expect(missingService.open()).resolves.toMatchObject({ ok: false, error: { code: 'camera_missing' } });

    const unreadable = Object.assign(new Error('busy'), { name: 'NotReadableError' });
    const failedService = new CameraService({ mediaDevices: media({ fail: unreadable }).devices, preferRearCamera: false });
    await expect(failedService.open()).resolves.toMatchObject({ ok: false, error: { code: 'camera_unavailable' } });

    const unsupported = new CameraService({ mediaDevices: undefined, preferRearCamera: false });
    await expect(unsupported.open()).resolves.toMatchObject({ ok: false, error: { code: 'unsupported_browser' } });
    expect(unsupported.captureFrame()).toMatchObject({ ok: false, error: { code: 'camera_off' } });
  });

  it('falls back when the preferred camera constraint is rejected', async () => {
    const stream = videoStream('any');
    const overconstrained = Object.assign(new Error('constraint'), { name: 'OverconstrainedError' });
    const getUserMedia = vi
      .fn()
      .mockRejectedValueOnce(overconstrained)
      .mockResolvedValueOnce(stream);
    const service = new CameraService({
      mediaDevices: { getUserMedia, enumerateDevices: async () => [] },
      preferRearCamera: true,
    });
    await expect(service.open()).resolves.toMatchObject({ ok: true, active: true });
    expect(getUserMedia).toHaveBeenNthCalledWith(2, { video: true, audio: false });
  });

  it('keeps one stream across repeated starts and releases every track on stop', async () => {
    const first = videoStream('cam-a');
    const second = videoStream('cam-a');
    const getUserMedia = vi.fn().mockResolvedValueOnce(first).mockResolvedValueOnce(second);
    const service = new CameraService({
      mediaDevices: { getUserMedia, enumerateDevices: async () => [{ kind: 'videoinput', deviceId: 'cam-a', label: 'A' }] },
      preferRearCamera: false,
    });

    await service.open();
    await service.open();
    expect(getUserMedia).toHaveBeenCalledTimes(1);
    expect(service.getStatus().active).toBe(true);

    service.stop();
    expect(first.track.stop).toHaveBeenCalled();
    expect(first.audio.stop).toHaveBeenCalled();
    expect(service.getStatus().active).toBe(false);

    await service.open();
    service.stop();
    expect(getUserMedia).toHaveBeenCalledTimes(2);
    expect(second.track.stop).toHaveBeenCalled();
  });

  it('switches cameras and keeps the current one when the next camera fails', async () => {
    const front = videoStream('front', 'user');
    const rear = videoStream('rear', 'environment');
    const devices = [
      { kind: 'videoinput', deviceId: 'front', label: 'Front' },
      { kind: 'videoinput', deviceId: 'rear', label: 'Rear' },
    ];
    const getUserMedia = vi.fn().mockResolvedValueOnce(front).mockResolvedValueOnce(rear);
    const service = new CameraService({
      mediaDevices: { getUserMedia, enumerateDevices: async () => devices },
      preferRearCamera: false,
    });
    await service.open();
    const switched = await service.switchCamera();
    expect(switched.ok).toBe(true);
    expect(switched.deviceId).toBe('rear');
    expect(front.track.stop).toHaveBeenCalled();
    expect(getUserMedia).toHaveBeenLastCalledWith({ audio: false, video: { deviceId: { exact: 'rear' } } });

    const only = new CameraService({
      mediaDevices: {
        getUserMedia: vi.fn().mockResolvedValue(front),
        enumerateDevices: async () => [devices[0]],
      },
      preferRearCamera: false,
    });
    await only.open();
    await expect(only.switchCamera()).resolves.toMatchObject({ ok: false, active: true, error: { code: 'single_camera' } });
    expect(front.track.stop).toHaveBeenCalledTimes(1);

    const blocked = Object.assign(new Error('busy'), { name: 'NotReadableError' });
    const kept = videoStream('front', 'user');
    const failingSwitch = vi.fn().mockResolvedValueOnce(kept).mockRejectedValue(blocked);
    const resilient = new CameraService({
      mediaDevices: { getUserMedia: failingSwitch, enumerateDevices: async () => devices },
      preferRearCamera: false,
    });
    await resilient.open();
    await expect(resilient.switchCamera()).resolves.toMatchObject({ ok: false, active: true });
    expect(kept.track.stop).not.toHaveBeenCalled();

    const idle = new CameraService({ mediaDevices: { getUserMedia: vi.fn(), enumerateDevices: async () => devices }, preferRearCamera: false });
    await expect(idle.switchCamera()).resolves.toMatchObject({ ok: false, error: { code: 'camera_off' } });
    expect(idle.getStatus().active).toBe(false);
  });

  it('captures one frame from the live video and refuses a stopped camera', async () => {
    const stream = videoStream('cam');
    const drawImage = vi.fn();
    const canvases = [];
    const service = new CameraService({
      mediaDevices: {
        getUserMedia: vi.fn().mockResolvedValue(stream),
        enumerateDevices: async () => [],
      },
      preferRearCamera: false,
      createCanvas: () => {
        const canvas = { width: 0, height: 0, getContext: () => ({ drawImage }) };
        canvases.push(canvas);
        return canvas;
      },
    });
    const video = { srcObject: null, videoWidth: 0, videoHeight: 0, muted: false, play: () => Promise.resolve() };
    service.attachVideo(video);
    await service.open();
    expect(video.srcObject).toBe(stream);
    expect(video.muted).toBe(true);
    expect(service.captureFrame()).toMatchObject({ ok: false, error: { code: 'frame_not_ready' } });

    video.videoWidth = 640;
    video.videoHeight = 480;
    const frame = service.captureFrame();
    expect(frame).toMatchObject({ ok: true, width: 640, height: 480 });
    expect(frame.image).toBe(canvases[0]);
    expect(drawImage).toHaveBeenCalledWith(video, 0, 0, 640, 480);
    expect(service.getStatus()).not.toHaveProperty('image');

    service.stop();
    const stopped = service.captureFrame();
    expect(stopped.ok).toBe(false);
    expect(stopped).not.toHaveProperty('image');
    expect(video.srcObject).toBeNull();
  });

  it('drops a stream that arrives after the camera was stopped', async () => {
    let resolve;
    const getUserMedia = vi.fn(() => new Promise((done) => { resolve = done; }));
    const service = new CameraService({ mediaDevices: { getUserMedia }, preferRearCamera: false });
    const opening = service.open();
    service.stop();
    const stream = videoStream('late');
    resolve(stream);
    await opening;
    expect(stream.track.stop).toHaveBeenCalled();
    expect(service.getStatus().active).toBe(false);
  });

  it('does not open a second stream when start is already in progress', async () => {
    let resolve;
    const stream = videoStream('only');
    const getUserMedia = vi.fn(() => new Promise((done) => { resolve = done; }));
    const service = new CameraService({
      mediaDevices: { getUserMedia, enumerateDevices: async () => [] },
      preferRearCamera: false,
    });
    const first = service.open();
    const second = service.open();
    expect(second).toBe(first);
    resolve(stream);
    await first;
    expect(getUserMedia).toHaveBeenCalledTimes(1);
  });

  it('reports track capabilities and requests 1280 × 720 on the open stream', async () => {
    const stream = sizedStream({ width: 640, height: 480, maxWidth: 1280, maxHeight: 720 });
    const getUserMedia = vi.fn(async () => stream);
    const service = new CameraService({
      mediaDevices: { getUserMedia, enumerateDevices: async () => [] },
      preferRearCamera: false,
    });
    await service.open();
    expect(getUserMedia).toHaveBeenCalledWith({
      audio: false,
      video: { facingMode: { ideal: 'user' } },
    });
    expect(service.getVideoTrackInfo()).toMatchObject({
      active: true,
      settings: { width: 640, height: 480 },
      capabilitiesAvailable: true,
      capabilities: { width: { min: 320, max: 1280 }, height: { min: 240, max: 720 } },
      preview: { width: 640, height: 480 },
    });

    const raised = await service.requestResolution(1280, 720);
    expect(stream.track.applyConstraints).toHaveBeenCalledWith({
      width: { ideal: 1280 },
      height: { ideal: 720 },
    });
    expect(raised).toMatchObject({
      ok: true,
      applied: true,
      fallback: false,
      after: { width: 1280, height: 720 },
    });
    expect(getUserMedia).toHaveBeenCalledTimes(1);
    expect(service.getVideoTrackInfo().preview).toMatchObject({ width: 1280, height: 720 });
  });

  it('reports an existing 1280 × 720 frame as already at the target', async () => {
    const stream = sizedStream({ width: 1280, height: 720, maxWidth: 1280, maxHeight: 720 });
    const getUserMedia = vi.fn(async () => stream);
    const service = new CameraService({
      mediaDevices: { getUserMedia, enumerateDevices: async () => [] },
      preferRearCamera: false,
    });
    await service.open();
    const result = await service.requestResolution(1280, 720);
    expect(result).toMatchObject({
      ok: true,
      applied: false,
      fallback: false,
      alreadyAtTarget: true,
      reason: 'already_at_target',
      after: { width: 1280, height: 720 },
    });
    expect(stream.track.applyConstraints).not.toHaveBeenCalled();
    expect(getUserMedia).toHaveBeenCalledTimes(1);
  });

  it('keeps the current resolution when 1280 × 720 is rejected', async () => {
    const stream = sizedStream({ width: 640, height: 480, maxWidth: 640, maxHeight: 480, reject: true });
    const getUserMedia = vi.fn(async () => stream);
    const service = new CameraService({
      mediaDevices: { getUserMedia, enumerateDevices: async () => [] },
      preferRearCamera: false,
    });
    await service.open();
    const result = await service.requestResolution(1280, 720);
    expect(result).toMatchObject({
      ok: true,
      applied: false,
      fallback: true,
      reason: 'OverconstrainedError',
      after: { width: 640, height: 480 },
    });
    expect(service.getStatus().active).toBe(true);
    expect(stream.track.stop).not.toHaveBeenCalled();
    expect(getUserMedia).toHaveBeenCalledTimes(1);
  });
});

function sizedStream({ width, height, maxWidth, maxHeight, reject = false }) {
  const settings = { deviceId: 'cam', facingMode: 'user', width, height };
  const track = {
    kind: 'video',
    label: 'Integrated',
    stop: vi.fn(),
    getSettings: () => ({ ...settings }),
    getCapabilities: () => ({
      width: { min: 320, max: maxWidth },
      height: { min: 240, max: maxHeight },
      facingMode: ['user'],
    }),
    applyConstraints: vi.fn(async (constraints) => {
      if (reject) {
        const error = new Error('overconstrained');
        error.name = 'OverconstrainedError';
        throw error;
      }
      settings.width = constraints.width.ideal;
      settings.height = constraints.height.ideal;
    }),
  };
  return {
    track,
    getTracks: () => [track],
    getVideoTracks: () => [track],
    getAudioTracks: () => [],
  };
}
