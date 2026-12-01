import { describe, expect, it, vi } from 'vitest';
import { compareNativeFrames, compareOcrVariants, readOcrMode } from '../src/services/vision/ocrExperiment.js';
import { buildOcrVariants, findPaperBounds, grayscaleContrast, scalePixels } from '../src/services/vision/ocrPreprocess.js';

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
      return {
        getImageData: () => ({ data, width, height }),
      };
    },
  };
}

function memoryCanvas() {
  return {
    width: 0,
    height: 0,
    getContext() {
      return {
        putImageData(image) {
          this.stored = image;
        },
        stored: null,
      };
    },
  };
}

describe('OCR preprocessing', () => {
  it('crops the bright paper region and leaves the source pixels unchanged', () => {
    const data = paint(80, 60, (x, y) => {
      const paper = x >= 20 && x < 60 && y >= 15 && y < 45;
      if (paper) return [245, 245, 245];
      const skin = x < 15;
      return skin ? [200, 140, 120] : [25, 28, 32];
    });
    const before = data.slice();
    const bounds = findPaperBounds(data, 80, 60);
    expect(bounds.left).toBeLessThanOrEqual(20);
    expect(bounds.top).toBeLessThanOrEqual(15);
    expect(bounds.left + bounds.width).toBeGreaterThanOrEqual(60);
    expect(bounds.top + bounds.height).toBeGreaterThanOrEqual(45);
    expect(bounds.width).toBeLessThan(80);
    expect(bounds.height).toBeLessThan(60);

    const variants = buildOcrVariants(sourceFrom(data, 80, 60), { createCanvas: memoryCanvas });
    expect(variants.map((variant) => variant.id)).toEqual(['original', 'crop', 'crop-2x', 'gray', 'gray-2x']);
    expect(variants[0].canvas.width).toBe(80);
    expect(variants[1].width).toBe(bounds.width);
    expect(variants[2].width).toBe(bounds.width * 2);
    expect(variants[2].height).toBe(bounds.height * 2);
    expect(variants[4].width).toBe(160);
    expect(variants[4].height).toBe(120);
    expect(Array.from(data)).toEqual(Array.from(before));
  });

  it('does not invent a crop when no paper region is distinct', () => {
    const data = paint(40, 30, () => [248, 248, 248]);
    expect(findPaperBounds(data, 40, 30)).toBeNull();
    const variants = buildOcrVariants(sourceFrom(data, 40, 30), { createCanvas: memoryCanvas });
    expect(variants.find((variant) => variant.id === 'crop').skipped).toBe(true);
    expect(variants.find((variant) => variant.id === 'gray').skipped).toBe(false);
  });

  it('converts to grayscale and stretches a narrow contrast range', () => {
    const data = paint(4, 2, (x) => (x < 2 ? [110, 112, 108] : [140, 142, 138]));
    const gray = grayscaleContrast(data);
    for (let index = 0; index < gray.length; index += 4) {
      expect(gray[index]).toBe(gray[index + 1]);
      expect(gray[index + 1]).toBe(gray[index + 2]);
    }
    const values = [];
    for (let index = 0; index < gray.length; index += 4) values.push(gray[index]);
    expect(Math.max(...values) - Math.min(...values)).toBeGreaterThan(140 - 110);
    expect(data[0]).toBe(110);
  });

  it('enlarges by 2x without changing the aspect ratio', () => {
    const image = { data: paint(3, 2, () => [10, 20, 30]), width: 3, height: 2 };
    const scaled = scalePixels(image, 2);
    expect(scaled.width / scaled.height).toBeCloseTo(3 / 2);
    expect(scaled.width).toBe(6);
    expect(scaled.height).toBe(4);
  });
});

describe('OCR comparison', () => {
  it('reads one frame with PSM 6, 4, and 11 on the same canvas', async () => {
    const source = { width: 20, height: 10, getContext: () => ({}) };
    const seen = [];
    const service = {
      recognize: vi.fn(async (canvas, options) => {
        seen.push({ canvas, psm: options.psm });
        return { ok: true, text: `Line one\nPSM ${options.psm}`, confidence: 50, elapsedMs: 880, cancelled: false, stale: false };
      }),
    };
    const comparison = await compareOcrVariants(service, source);
    expect(comparison.ok).toBe(true);
    expect(seen.map((call) => call.psm)).toEqual([6, 4, 11]);
    expect(new Set(seen.map((call) => call.canvas))).toEqual(new Set([source]));
    expect(comparison.rows[0]).toMatchObject({ variant: 'A. Original', psm: 6, baseline: true, text: 'Line one\nPSM 6' });
    expect(comparison.rows.map((row) => row.psm).filter((psm) => psm != null)).toEqual([6, 4, 11]);
  });

  it('compares native frames with PSM 6 and PSM 4 and does not enlarge them', async () => {
    const small = { width: 640, height: 480, getContext: () => ({}) };
    const large = { width: 1280, height: 720, getContext: () => ({}) };
    const seen = [];
    const service = {
      recognize: vi.fn(async (canvas, options) => {
        seen.push({ width: canvas.width, psm: options.psm });
        return { ok: true, text: `${canvas.width} PSM ${options.psm}`, confidence: 40, elapsedMs: 100, cancelled: false, stale: false };
      }),
    };
    const comparison = await compareNativeFrames(service, [
      { label: 'Current 640 × 480', canvas: small, width: 640, height: 480 },
      { label: 'Native 1280 × 720', canvas: large, width: 1280, height: 720 },
    ]);
    expect(seen.map((call) => call.width)).toEqual([640, 640, 1280, 1280]);
    expect(seen.map((call) => call.psm)).toEqual([6, 4, 6, 4]);
    expect(comparison.rows[0]).toMatchObject({ resolution: 'Current 640 × 480', psm: 6, text: '640 PSM 6' });
    expect(comparison.rows.filter((row) => row.psm != null).at(-1)).toMatchObject({
      frameWidth: 1280,
      frameHeight: 720,
      psm: 4,
    });
  });

  it('reads a product label from the original frame and does not rank an empty result', async () => {
    const data = paint(80, 60, (x, y) => (x >= 20 && x < 60 && y >= 15 && y < 45 ? [245, 245, 245] : [25, 28, 32]));
    const source = sourceFrom(data, 80, 60);
    const seen = [];
    const service = {
      recognize: vi.fn(async (canvas, options) => {
        seen.push({ width: canvas.width, psm: options.psm });
        if (options.psm === 4) return { ok: true, text: '   ', confidence: 95, elapsedMs: 50, initializationMs: 400 };
        return { ok: true, text: 'IBUPROFEN\n200 mg', confidence: 79, elapsedMs: 80, initializationMs: 0 };
      }),
    };
    const comparison = await readOcrMode(service, source, 'label', { createCanvas: memoryCanvas });
    expect(seen).toEqual([{ width: 80, psm: 4 }, { width: 80, psm: 6 }]);
    expect(comparison.rows).toHaveLength(2);
    expect(comparison.rows[0]).toMatchObject({
      mode: 'Product label',
      initialCandidate: true,
      psm: 4,
      quality: 'no_text',
      confidence: null,
      text: '',
    });
    expect(comparison.rows[0].note).toMatch(/95/);
    expect(comparison.rows[1]).toMatchObject({
      psm: 6,
      quality: 'recognized',
      confidence: 79,
      text: 'IBUPROFEN\n200 mg',
      initializationMs: 0,
      elapsedMs: 80,
    });
    expect(source.width).toBe(80);
  });

  it('keeps the original document frame and also tries a paper crop', async () => {
    const data = paint(80, 60, (x, y) => (x >= 20 && x < 60 && y >= 15 && y < 45 ? [245, 245, 245] : [25, 28, 32]));
    const source = sourceFrom(data, 80, 60);
    const seen = [];
    const service = {
      recognize: vi.fn(async (canvas, options) => {
        seen.push({ width: canvas.width, psm: options.psm });
        return { ok: true, text: 'PAGE', confidence: 73, elapsedMs: 10, initializationMs: 0 };
      }),
    };
    const comparison = await readOcrMode(service, source, 'document', { createCanvas: memoryCanvas });
    expect(seen.map((call) => call.psm)).toEqual([4, 6, 4, 6]);
    expect(seen[0].width).toBe(80);
    expect(seen[2].width).toBeLessThan(80);
    expect(comparison.rows[0].initialCandidate).toBe(true);
    expect(comparison.rows.some((row) => row.variant === 'B. Document crop')).toBe(true);
    expect(source.width).toBe(80);
    expect(Array.from(data).slice(0, 4)).toEqual([25, 28, 32, 255]);
  });

  it('stops the remaining settings when recognition is cancelled', async () => {
    let calls = 0;
    const service = {
      recognize: vi.fn(async () => {
        calls += 1;
        if (calls === 2) return { ok: false, cancelled: true, stale: true };
        return { ok: true, text: 'Kept', confidence: 80, elapsedMs: 5, cancelled: false, stale: false };
      }),
    };
    const comparison = await compareOcrVariants(service, { width: 20, height: 10, getContext: () => ({}) });
    expect(comparison.cancelled).toBe(true);
    expect(service.recognize).toHaveBeenCalledTimes(2);
    expect(comparison.rows.map((row) => row.text)).toEqual(['Kept']);
  });
});
