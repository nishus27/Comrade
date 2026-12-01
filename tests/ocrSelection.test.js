import { describe, expect, it, vi } from 'vitest';
import { compareLabelSelection } from '../src/services/vision/ocrExperiment.js';
import { grayscaleContrast } from '../src/services/vision/ocrPreprocess.js';
import {
  assessImageQuality,
  cropCanvas,
  MILD_CONTRAST_GAIN,
  pointerToFrame,
  selectionRect,
} from '../src/services/vision/ocrSelection.js';

function paint(width, height, painter) {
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
  return data;
}

function sourceFrom(data, width, height) {
  return {
    width,
    height,
    getContext() {
      return { getImageData: () => ({ data, width, height }) };
    },
  };
}

function memoryCanvas() {
  const canvas = {
    width: 0,
    height: 0,
    context: null,
    getContext() {
      if (!this.context) {
        const store = { data: null, width: 0, height: 0 };
        this.context = {
          drawImage() {},
          putImageData(image) {
            store.data = image.data;
            store.width = image.width;
            store.height = image.height;
          },
          getImageData() {
            return store.data ? { data: store.data, width: store.width, height: store.height } : null;
          },
        };
      }
      return this.context;
    },
  };
  return canvas;
}

describe('manual label selection', () => {
  it('maps a scaled pointer position back to frame pixels', () => {
    const element = {
      width: 100,
      height: 50,
      getBoundingClientRect: () => ({ left: 10, top: 20, width: 200, height: 100 }),
    };
    expect(pointerToFrame({ clientX: 110, clientY: 70 }, element, 100, 50)).toEqual({ x: 50, y: 25 });
  });

  it('keeps a reversed drag inside the frame', () => {
    const rect = selectionRect({ x: 70, y: 40 }, { x: 10, y: 8 }, 80, 60);
    expect(rect).toMatchObject({ left: 10, top: 8, width: 60, height: 32, usable: true });
    expect(selectionRect({ x: 1, y: 1 }, { x: 4, y: 4 }, 80, 60).usable).toBe(false);
  });

  it('crops only the selected rectangle and leaves the original pixels unchanged', () => {
    const data = paint(80, 60, (x, y) => (x < 20 ? [10, 20, 30] : [200, 210, 220]));
    const before = data.slice();
    const source = sourceFrom(data, 80, 60);
    const cropped = cropCanvas(source, { left: 20, top: 10, width: 30, height: 20, usable: true }, memoryCanvas);
    expect(cropped.ok).toBe(true);
    expect(cropped.width).toBe(30);
    expect(cropped.height).toBe(20);
    const pixels = cropped.canvas.getContext('2d').getImageData(0, 0, 30, 20);
    expect(pixels.data[0]).toBe(200);
    expect(Array.from(data)).toEqual(Array.from(before));
    expect(cropped.canvas).not.toBe(source);
  });

  it('uses a milder contrast gain than the document experiment', () => {
    const data = paint(20, 8, (x) => (x < 10 ? [100, 100, 100] : [150, 150, 150]));
    const mild = grayscaleContrast(data, { gainLimit: MILD_CONTRAST_GAIN });
    const strong = grayscaleContrast(data);
    const range = (pixels) => {
      const values = [];
      for (let index = 0; index < pixels.length; index += 4) values.push(pixels[index]);
      return Math.max(...values) - Math.min(...values);
    };
    expect(range(mild)).toBeGreaterThan(50);
    expect(range(mild)).toBeLessThan(range(strong));
    expect(data[0]).toBe(100);
  });

  it('warns on a dark flat frame and stays quiet on a sharp frame', () => {
    const dark = sourceFrom(paint(32, 24, () => [18, 18, 18]), 32, 24);
    const sharp = sourceFrom(paint(32, 24, (x, y) => ((x + y) % 2 === 0 ? [0, 0, 0] : [255, 255, 255])), 32, 24);
    expect(assessImageQuality(dark).map((warning) => warning.code)).toEqual(['blur', 'dark', 'flat']);
    expect(assessImageQuality(sharp)).toEqual([]);
  });

  it('compares PSM 6, 11, and 4 without ranking an empty result or editing the source', async () => {
    const data = paint(80, 60, () => [240, 240, 240]);
    const before = data.slice();
    const source = sourceFrom(data, 80, 60);
    const seen = [];
    const service = {
      recognize: vi.fn(async (canvas, options) => {
        seen.push({ canvas, width: canvas.width, psm: options.psm });
        if (options.psm === 4 && canvas.width === 80) {
          return { ok: true, text: '   ', confidence: 95, elapsedMs: 40, initializationMs: 250 };
        }
        return { ok: true, text: `PSM ${options.psm}`, confidence: 47, elapsedMs: 80, initializationMs: 0 };
      }),
    };
    const comparison = await compareLabelSelection(
      service,
      source,
      { left: 10, top: 8, width: 40, height: 24, usable: true },
      { createCanvas: memoryCanvas },
    );
    expect(seen.map((call) => [call.width, call.psm])).toEqual([
      [80, 6], [80, 11], [80, 4],
      [40, 6], [40, 11], [40, 4],
      [40, 6], [40, 11], [40, 4],
    ]);
    expect(seen.every((call) => call.canvas !== source)).toBe(true);
    expect(comparison.rows[2]).toMatchObject({
      variant: 'Original frame',
      psm: 4,
      quality: 'no_text',
      confidence: null,
      initializationMs: 250,
      elapsedMs: 40,
    });
    expect(comparison.rows[2].note).toMatch(/95/);
    expect(comparison.rows[3]).toMatchObject({ variant: 'Selected crop', psm: 6, confidence: 47 });
    expect(comparison.rows[6]).toMatchObject({ variant: 'Grayscale and contrast crop', psm: 6 });
    expect(Array.from(data)).toEqual(Array.from(before));
  });

  it('can skip the contrast crop', async () => {
    const source = sourceFrom(paint(40, 30, () => [180, 180, 180]), 40, 30);
    const service = {
      recognize: vi.fn(async () => ({ ok: true, text: 'LABEL', confidence: 80, elapsedMs: 5, initializationMs: 0 })),
    };
    const comparison = await compareLabelSelection(
      service,
      source,
      { left: 0, top: 0, width: 24, height: 20, usable: true },
      { createCanvas: memoryCanvas, enhance: false },
    );
    expect(service.recognize).toHaveBeenCalledTimes(6);
    expect(comparison.rows.map((row) => row.variant)).toEqual([
      'Original frame', 'Original frame', 'Original frame',
      'Selected crop', 'Selected crop', 'Selected crop',
    ]);
  });
});
