import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { StrictMode } from 'react';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { App } from '../src/App.jsx';
import { OcrValidationScreen } from '../src/dev/OcrValidationScreen.jsx';
import { resolveScreen } from '../src/router/paths.js';
import * as OCRModule from '../src/services/vision/OCRService.js';

function canvas(width = 640, height = 480) {
  return { width, height, getContext: () => ({ drawImage() {} }) };
}

function pixelFrame(width, height, painter) {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const [red, green, blue] = painter(x, y);
      const offset = (y * width + x) * 4;
      data[offset] = red;
      data[offset + 1] = green;
      data[offset + 2] = blue;
      data[offset + 3] = 255;
    }
  }
  return {
    width,
    height,
    data,
    before: data.slice(),
    getContext() {
      return { getImageData: () => ({ data, width, height }), drawImage() {} };
    },
  };
}

function fakeCamera(frame = { ok: true, canvas: canvas(), width: 640, height: 480 }) {
  const listeners = new Set();
  const camera = {
    status: { active: false, opening: false, error: null },
    stop: vi.fn(() => {
      camera.status = { ...camera.status, active: false, opening: false };
      for (const listener of listeners) listener(camera.status);
      return camera.status;
    }),
    open: vi.fn(async () => {
      camera.status = { ...camera.status, active: true, opening: false, error: null };
      for (const listener of listeners) listener(camera.status);
      return { ...camera.status, ok: true };
    }),
    captureFrame: vi.fn(() => frame),
    attachVideo: vi.fn(),
    detachVideo: vi.fn(),
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    getStatus: () => camera.status,
  };
  return camera;
}

describe('development OCR route', () => {
  it('keeps the printed-text check out of the production screen map', () => {
    expect(resolveScreen('/dev/ocr', true)).toBe('ocrTest');
    expect(resolveScreen('/dev/ocr', false)).toBe('notFound');
    expect(resolveScreen('/home', false)).toBe('home');
    expect(resolveScreen('/home', true)).toBe('home');
  });

  it('does not open its own media stream or mention voice integration', () => {
    const source = readFileSync(path.join(process.cwd(), 'src/dev/OcrValidationScreen.jsx'), 'utf8');
    expect(source).not.toMatch(/getUserMedia|VoiceAssistant|IntentRecognition|createDetectionLoop/);
    expect(source).toMatch(/captureFrame\(/);
  });
});

describe('English OCR validation screen', () => {
  it('reads one captured frame and shows text, confidence, and time', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    const camera = fakeCamera();
    const ocr = {
      recognize: vi.fn(async () => ({
        ok: true,
        text: 'FIRE EXIT',
        confidence: 93,
        elapsedMs: 840,
        empty: false,
        lowConfidence: false,
      })),
      cancel: vi.fn(),
      dispose: vi.fn(),
    };
    render(<OcrValidationScreen camera={camera} ocr={ocr} />);

    expect(screen.getByRole('heading', { name: 'English OCR test' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Capture frame and run OCR' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Start camera' }));
    expect(await screen.findByText('Camera on')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Capture frame and run OCR' }));

    expect(await screen.findAllByText('FIRE EXIT')).toHaveLength(3);
    expect(screen.getAllByText('93').length).toBeGreaterThan(0);
    expect(screen.getAllByText('840 ms').length).toBeGreaterThan(0);
    expect(await screen.findByText(/640 × 480/)).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'Variant' })).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'PSM' })).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'Extracted text' })).toBeInTheDocument();
    expect(camera.open).toHaveBeenCalledTimes(1);
    expect(camera.captureFrame).toHaveBeenCalledTimes(1);
    await vi.waitFor(() => expect(ocr.recognize).toHaveBeenCalledTimes(3));
    expect(ocr.recognize.mock.calls.map((call) => call[1].psm)).toEqual([6, 4, 11]);
    expect(ocr.recognize.mock.calls.every((call) => call[0] === ocr.recognize.mock.calls[0][0])).toBe(true);
    expect(document.querySelector('canvas, img')).toBeNull();
    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
  });

  it('ignores a second capture while recognition is running', async () => {
    let finish;
    const camera = fakeCamera();
    const ocr = {
      recognize: vi.fn(() => new Promise((resolve) => {
        finish = resolve;
      })),
      cancel: vi.fn(),
      dispose: vi.fn(),
    };
    render(<OcrValidationScreen camera={camera} ocr={ocr} />);
    fireEvent.click(screen.getByRole('button', { name: 'Start camera' }));
    await screen.findByText('Camera on');
    fireEvent.click(screen.getByRole('button', { name: 'Capture frame and run OCR' }));
    expect(await screen.findByText(/This can take several seconds/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Reading…' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Reading…' }));
    expect(ocr.recognize).toHaveBeenCalledTimes(1);
    finish({ ok: true, text: 'OPEN', confidence: 80, elapsedMs: 10, empty: false, lowConfidence: false });
    expect((await screen.findAllByText('OPEN')).length).toBeGreaterThan(0);
  });

  it('shows an empty result, a low-confidence result, and a model error', async () => {
    const camera = fakeCamera();
    const ocr = {
      recognize: vi.fn()
        .mockResolvedValueOnce({ ok: true, text: '', confidence: 95, elapsedMs: 20, empty: true, lowConfidence: false })
        .mockResolvedValueOnce({ ok: true, text: 'maybe', confidence: 42, elapsedMs: 30, empty: false, lowConfidence: true })
        .mockResolvedValueOnce({ ok: true, text: 'CLEAR', confidence: 88, elapsedMs: 40, empty: false, lowConfidence: false })
        .mockResolvedValueOnce({ ok: false, error: { code: 'model_missing', message: '404 eng.traineddata.gz' } }),
      cancel: vi.fn(),
      dispose: vi.fn(),
    };
    render(<OcrValidationScreen camera={camera} ocr={ocr} />);
    fireEvent.click(screen.getByRole('button', { name: 'Start camera' }));
    await screen.findByText('Camera on');
    fireEvent.click(screen.getByRole('button', { name: 'Capture frame and run OCR' }));
    expect(await screen.findByText('No readable text')).toBeInTheDocument();
    expect(screen.getByText('No English text was recognized in this frame.')).toBeInTheDocument();
    expect(screen.getByText(/Engine confidence 95 was not used/)).toBeInTheDocument();
    expect(screen.queryByText('95')).not.toBeInTheDocument();
    expect(screen.getByText('Low confidence')).toBeInTheDocument();
    expect(screen.getByText('Text recognized')).toBeInTheDocument();
    expect(screen.getByText('Confidence is below 70. Compare this text with the printed page.')).toBeInTheDocument();
    await vi.waitFor(() => expect(screen.getByRole('button', { name: 'Capture frame and run OCR' })).toBeEnabled());

    fireEvent.click(screen.getByRole('button', { name: 'Capture frame and run OCR' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('The local English OCR files could not be loaded.');
    expect(screen.getByRole('alert')).toHaveTextContent('404 eng.traineddata.gz');
    expect(screen.queryByText('No English text was recognized in this frame.')).not.toBeInTheDocument();
  });

  it('stops the camera tracks and drops a late result', async () => {
    let finish;
    const camera = fakeCamera();
    const ocr = {
      recognize: vi.fn(() => new Promise((resolve) => {
        finish = resolve;
      })),
      cancel: vi.fn(),
      dispose: vi.fn(),
    };
    render(<OcrValidationScreen camera={camera} ocr={ocr} />);
    fireEvent.click(screen.getByRole('button', { name: 'Start camera' }));
    await screen.findByText('Camera on');
    fireEvent.click(screen.getByRole('button', { name: 'Capture frame and run OCR' }));
    await screen.findByText(/This can take several seconds/);
    fireEvent.click(screen.getByRole('button', { name: 'Stop camera' }));
    expect(camera.stop).toHaveBeenCalled();
    expect(ocr.cancel).toHaveBeenCalled();
    finish({ ok: true, text: 'LATE SECRET', confidence: 99, elapsedMs: 5, empty: false, lowConfidence: false });
    expect(await screen.findByRole('alert')).toHaveTextContent('Recognition was cancelled.');
    expect(screen.queryByText('LATE SECRET')).not.toBeInTheDocument();
  });

  it('keeps a live worker after React repeats the page setup', async () => {
    const instances = [];
    const spy = vi.spyOn(OCRModule, 'OCRService').mockImplementation(function MockOCRService() {
      const service = {
        recognize: vi.fn(async () => ({
          ok: true,
          text: 'PRINTED',
          confidence: 91,
          elapsedMs: 30,
          empty: false,
          lowConfidence: false,
        })),
        cancel: vi.fn(),
        dispose: vi.fn(),
      };
      instances.push(service);
      return service;
    });
    const camera = fakeCamera();
    try {
      render(
        <StrictMode>
          <OcrValidationScreen camera={camera} />
        </StrictMode>,
      );
      fireEvent.click(screen.getByRole('button', { name: 'Start camera' }));
      await screen.findByText('Camera on');
      fireEvent.click(screen.getByRole('button', { name: 'Capture frame and run OCR' }));
      expect(await screen.findAllByText('PRINTED')).toHaveLength(3);
      expect(screen.queryByText('The OCR worker has been closed.')).not.toBeInTheDocument();
      expect(instances.length).toBeGreaterThan(1);
      expect(instances[0].dispose).toHaveBeenCalled();
      expect(instances.at(-1).dispose).not.toHaveBeenCalled();
      await vi.waitFor(() => expect(instances.at(-1).recognize).toHaveBeenCalledTimes(3));
    } finally {
      spy.mockRestore();
    }
  });

  it('compares the current frame with a 1280 × 720 request on the same stream', async () => {
    const frames = [
      { ok: true, canvas: canvas(640, 480), width: 640, height: 480 },
      { ok: true, canvas: canvas(1280, 720), width: 1280, height: 720 },
    ];
    const camera = fakeCamera(frames[0]);
    camera.captureFrame = vi.fn(() => frames.shift());
    camera.getVideoTrackInfo = vi.fn(() => ({
      active: true,
      settings: { width: 640, height: 480 },
      preview: { width: 640, height: 480 },
      capabilitiesAvailable: true,
      capabilities: { width: { min: 320, max: 1280 }, height: { min: 240, max: 720 } },
    }));
    camera.requestResolution = vi.fn(async () => ({ ok: true, applied: true, fallback: false }));
    const recognized = [];
    const ocr = {
      recognize: vi.fn(async (frame, options) => {
        recognized.push([frame.width, options.psm]);
        return {
          ok: true,
          text: `PSM ${options.psm}`,
          confidence: 57,
          elapsedMs: 900,
          empty: false,
          lowConfidence: true,
        };
      }),
      cancel: vi.fn(),
      dispose: vi.fn(),
    };
    render(<OcrValidationScreen camera={camera} ocr={ocr} />);
    fireEvent.click(screen.getByRole('button', { name: 'Start camera' }));
    expect(await screen.findByText(/getCapabilities\(\) reports width 320–1280/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Compare current and 1280 × 720' }));
    expect(await screen.findByRole('heading', { name: 'Native resolution comparison' })).toBeInTheDocument();
    expect(camera.requestResolution).toHaveBeenCalledWith(1280, 720);
    expect(camera.captureFrame).toHaveBeenCalledTimes(2);
    expect(recognized).toEqual([
      [640, 6],
      [640, 4],
      [1280, 6],
      [1280, 4],
    ]);
    expect(screen.getByText(/not enlarged copies/)).toBeInTheDocument();
  });

  it('says the camera is already at 1280 × 720 instead of reporting a fallback', async () => {
    const camera = fakeCamera({ ok: true, canvas: canvas(1280, 720), width: 1280, height: 720 });
    camera.getVideoTrackInfo = vi.fn(() => ({
      active: true,
      settings: { width: 1280, height: 720 },
      preview: { width: 1280, height: 720 },
      capabilitiesAvailable: true,
      capabilities: { width: { min: 320, max: 1280 }, height: { min: 240, max: 720 } },
    }));
    camera.requestResolution = vi.fn(async () => ({
      ok: true,
      applied: false,
      fallback: false,
      alreadyAtTarget: true,
      reason: 'already_at_target',
    }));
    const ocr = {
      recognize: vi.fn(async () => ({
        ok: true,
        text: 'PAGE',
        confidence: 73,
        elapsedMs: 100,
        initializationMs: 20,
        empty: false,
        lowConfidence: false,
      })),
      cancel: vi.fn(),
      dispose: vi.fn(),
    };
    render(<OcrValidationScreen camera={camera} ocr={ocr} />);
    fireEvent.click(screen.getByRole('button', { name: 'Start camera' }));
    await screen.findByText('Camera on');
    fireEvent.click(screen.getByRole('button', { name: 'Compare current and 1280 × 720' }));
    expect((await screen.findAllByText(/Already at target resolution/)).length).toBeGreaterThan(0);
    expect(screen.queryByText(/fell back/i)).not.toBeInTheDocument();
    expect(camera.captureFrame).toHaveBeenCalledTimes(1);
    expect(camera.requestResolution).toHaveBeenCalledWith(1280, 720);
  });

  it('compares a manually selected label region with the original frame', async () => {
    const frame = pixelFrame(80, 60, () => [18, 18, 18]);
    const camera = fakeCamera({ ok: true, canvas: frame, width: 80, height: 60 });
    const seen = [];
    const ocr = {
      recognize: vi.fn(async (canvas, options) => {
        seen.push([canvas.width, options.psm]);
        if (canvas.width === 80 && options.psm === 4) {
          return { ok: true, text: '', confidence: 95, elapsedMs: 40, initializationMs: 300 };
        }
        return {
          ok: true,
          text: `PSM ${options.psm}`,
          confidence: 47,
          elapsedMs: 90,
          initializationMs: 0,
          empty: false,
          lowConfidence: true,
        };
      }),
      cancel: vi.fn(),
      dispose: vi.fn(),
    };
    render(<OcrValidationScreen camera={camera} ocr={ocr} />);
    fireEvent.click(screen.getByRole('button', { name: 'Start camera' }));
    await screen.findByText('Camera on');
    expect(screen.getByRole('button', { name: 'Compare selected region' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Capture label frame' }));
    const selection = await screen.findByLabelText('Captured frame. Drag to select the printed text.');
    expect(screen.getByText(/The region is dark/)).toBeInTheDocument();
    expect(screen.getByText(/recommend a dose/)).toBeInTheDocument();
    fireEvent.pointerDown(selection, { clientX: 8, clientY: 6 });
    fireEvent.pointerUp(selection, { clientX: 48, clientY: 36 });
    const compare = screen.getByRole('button', { name: 'Compare selected region' });
    expect(compare).toBeEnabled();
    fireEvent.click(compare);
    expect(await screen.findByText('No readable text')).toBeInTheDocument();
    expect(screen.queryByText('95')).not.toBeInTheDocument();
    expect(screen.getByText('300 ms')).toBeInTheDocument();
    expect(screen.getAllByText('90 ms').length).toBeGreaterThan(0);
    expect(seen).toEqual([
      [80, 6], [80, 11], [80, 4],
      [40, 6], [40, 11], [40, 4],
      [40, 6], [40, 11], [40, 4],
    ]);
    expect(camera.captureFrame).toHaveBeenCalledTimes(1);
    expect(Array.from(frame.data)).toEqual(Array.from(frame.before));
  });

  it('reads a product label from the original frame with PSM 4 then PSM 6', async () => {
    const camera = fakeCamera();
    const seen = [];
    const ocr = {
      recognize: vi.fn(async (frame, options) => {
        seen.push([frame.width, options.psm]);
        return {
          ok: true,
          text: options.psm === 4 ? 'LABEL' : 'LABEL\nLINE',
          confidence: options.psm === 4 ? 79 : 48,
          elapsedMs: 80,
          initializationMs: options.psm === 4 ? 500 : 0,
          empty: false,
          lowConfidence: options.psm !== 4,
        };
      }),
      cancel: vi.fn(),
      dispose: vi.fn(),
    };
    render(<OcrValidationScreen camera={camera} ocr={ocr} />);
    fireEvent.click(screen.getByRole('button', { name: 'Start camera' }));
    await screen.findByText('Camera on');
    fireEvent.click(screen.getByRole('button', { name: 'Read as product label' }));
    expect(await screen.findByText(/does not interpret the label/)).toBeInTheDocument();
    expect(seen).toEqual([[640, 4], [640, 6]]);
    expect(camera.captureFrame).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Text recognized')).toBeInTheDocument();
    expect(screen.getAllByText(/initial candidate/).length).toBeGreaterThan(0);
    expect(screen.getByText('500 ms')).toBeInTheDocument();
    expect(screen.getAllByText('80 ms').length).toBeGreaterThan(0);
    expect(screen.getByText(/LABEL\s+LINE/)).toBeInTheDocument();
  });

  it('stops the camera and terminates the worker when the page closes', () => {
    const camera = fakeCamera();
    const ocr = { recognize: vi.fn(), cancel: vi.fn(), dispose: vi.fn() };
    const view = render(<OcrValidationScreen camera={camera} ocr={ocr} />);
    view.unmount();
    expect(camera.stop).toHaveBeenCalled();
    expect(ocr.dispose).toHaveBeenCalled();
  });
});

describe('development OCR page in the app shell', () => {
  it('opens the OCR test from the development navigation link', async () => {
    const getUserMedia = vi.fn();
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: { getUserMedia },
    });
    window.history.replaceState({}, '', '/home');
    render(<App />);
    expect(screen.getByRole('heading', { level: 1, name: 'Home' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Capture frame and run OCR' })).not.toBeInTheDocument();
    await userEvent.setup().click(screen.getByRole('link', { name: 'OCR test' }));
    expect(await screen.findByRole('heading', { name: 'English OCR test' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Capture frame and run OCR' })).toBeDisabled();
    expect(window.location.pathname).toBe('/dev/ocr');
    expect(getUserMedia).not.toHaveBeenCalled();
    window.history.replaceState({}, '', '/');
  });

  it('opens from /dev/ocr during development and does not start the camera by itself', async () => {
    const getUserMedia = vi.fn();
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: { getUserMedia },
    });
    window.history.replaceState({}, '', '/dev/ocr');
    render(<App />);
    expect(await screen.findByRole('heading', { name: 'English OCR test' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { level: 1, name: 'Home' })).not.toBeInTheDocument();
    expect(getUserMedia).not.toHaveBeenCalled();
    window.history.replaceState({}, '', '/');
  });
});
