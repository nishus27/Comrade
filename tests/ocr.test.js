import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { normalizeOcrText, OCRService, scaleCanvas } from '../src/services/vision/OCRService.js';
import { OCR_ASSETS, ocrWorkerOptions } from '../src/services/vision/ocrAssets.js';
import { purgeStaleOcrCaches, verifyOcrAssetsCached } from '../src/services/vision/ocrAssetCache.js';

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function canvas(width = 200, height = 100) {
  return {
    width,
    height,
    getContext: () => ({ drawImage() {} }),
  };
}

function worker(recognize) {
  return {
    recognize,
    terminate: vi.fn(async () => {}),
  };
}

describe('English OCR foundation', () => {
  it('points the worker at same-origin files only', () => {
    const options = ocrWorkerOptions();
    expect(options).toEqual({
      workerPath: '/ocr/worker.min.js',
      corePath: '/ocr/tesseract-core-simd-lstm.wasm.js',
      langPath: '/ocr',
      workerBlobURL: false,
      cacheMethod: 'none',
      gzip: true,
      legacyCore: false,
      legacyLang: false,
    });
    expect(JSON.stringify(options)).not.toMatch(/jsdelivr|cdn\.|https?:/i);
    const source = [
      'src/services/vision/OCRService.js',
      'src/services/vision/ocrAssets.js',
      'src/services/vision/ocrAssetCache.js',
    ]
      .map((file) => readFileSync(path.join(process.cwd(), file), 'utf8'))
      .join('\n');
    expect(source).not.toMatch(/jsdelivr|cdn\.jsdelivr|https?:\/\//i);
    expect(OCR_ASSETS.map((asset) => asset.file)).toEqual([
      'worker.min.js',
      'tesseract-core-simd-lstm.wasm.js',
      'eng.traineddata.gz',
    ]);
  });

  it('initializes one worker and returns English text with confidence', async () => {
    const recognize = vi.fn(async () => ({ data: { text: 'EXIT\n', confidence: 91.2 } }));
    const created = worker(recognize);
    const createWorker = vi.fn(async () => created);
    const service = new OCRService({ createWorker });
    const first = await service.recognize(canvas());
    const second = await service.recognize(canvas());

    expect(createWorker).toHaveBeenCalledTimes(1);
    expect(createWorker).toHaveBeenCalledWith(ocrWorkerOptions());
    expect(first).toMatchObject({
      ok: true,
      language: 'eng',
      text: 'EXIT',
      confidence: 91.2,
      empty: false,
      lowConfidence: false,
      quality: 'recognized',
      qualityLabel: 'Text recognized',
      cancelled: false,
      stale: false,
    });
    expect(first.elapsedMs).toEqual(expect.any(Number));
    expect(first.initializationMs).toEqual(expect.any(Number));
    expect(second.text).toBe('EXIT');
    expect(recognize).toHaveBeenCalledTimes(2);
    expect(recognize).toHaveBeenCalledWith(expect.anything(), { tessedit_pageseg_mode: '6' });
    expect(JSON.stringify(first)).not.toMatch(/canvas|image|upload/i);
  });

  it('reports an empty result without inventing text', async () => {
    const service = new OCRService({
      createWorker: async () => worker(async () => ({ data: { text: '   \n', confidence: 88 } })),
    });
    const result = await service.recognize(canvas());
    expect(result).toMatchObject({
      ok: true,
      text: '',
      empty: true,
      confidence: null,
      engineConfidence: 88,
      lowConfidence: false,
      quality: 'no_text',
      qualityLabel: 'No readable text',
    });
    expect(result.note).toMatch(/88/);
    expect(result.note).toMatch(/not used/);
  });

  it('keeps worker initialization time separate from recognition time', async () => {
    const service = new OCRService({
      createWorker: async () => {
        await wait(30);
        return worker(async () => {
          await wait(30);
          return { data: { text: 'EXIT', confidence: 90 } };
        });
      },
    });
    const first = await service.recognize(canvas());
    expect(first.initializationMs).toBeGreaterThanOrEqual(25);
    expect(first.elapsedMs).toBeGreaterThanOrEqual(25);
    const second = await service.recognize(canvas());
    expect(second.initializationMs).toBeLessThan(15);
    expect(second.elapsedMs).toBeGreaterThanOrEqual(25);
    expect(second.quality).toBe('recognized');
  });

  it('keeps printed line breaks and can request another page segmentation mode', async () => {
    expect(normalizeOcrText('Hello\nworld')).toBe('Hello\nworld');
    const recognize = vi.fn(async () => ({ data: { text: 'Hello\nworld', confidence: 80 } }));
    const service = new OCRService({ createWorker: async () => worker(recognize) });
    const result = await service.recognize(canvas(), { psm: 4 });
    expect(result.text).toBe('Hello\nworld');
    expect(result.psm).toBe(4);
    expect(recognize).toHaveBeenCalledWith(expect.anything(), { tessedit_pageseg_mode: '4' });
  });

  it('keeps low-confidence text and marks it', async () => {
    const service = new OCRService({
      createWorker: async () => worker(async () => ({ data: { text: 'maybe', confidence: 42 } })),
    });
    const result = await service.recognize(canvas());
    expect(result).toMatchObject({
      ok: true,
      text: 'maybe',
      confidence: 42,
      lowConfidence: true,
      empty: false,
      quality: 'low_confidence',
      qualityLabel: 'Low confidence',
    });
  });

  it('reports a missing model without saving the canvas', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    const source = canvas();
    const service = new OCRService({
      createWorker: async () => {
        throw new Error('404 /ocr/eng.traineddata.gz');
      },
    });
    const result = await service.recognize(source);
    expect(result.ok).toBe(false);
    expect(result.error.code).toBe('model_missing');
    expect(result).not.toHaveProperty('text');
    expect(result).not.toHaveProperty('canvas');
    expect(service).not.toHaveProperty('lastImage');
    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
  });

  it('reports a worker initialization error', async () => {
    const service = new OCRService({
      createWorker: async () => {
        throw new Error('Failed to construct Worker');
      },
    });
    const result = await service.recognize(canvas());
    expect(result).toMatchObject({ ok: false, error: { code: 'worker_failed' } });
    expect(result).not.toHaveProperty('text');
  });

  it('reports a worker failure separately from a missing model', async () => {
    const service = new OCRService({
      createWorker: async () => worker(async () => {
        throw new Error('recognize exploded');
      }),
    });
    const result = await service.recognize(canvas());
    expect(result).toMatchObject({
      ok: false,
      error: { code: 'worker_failed' },
      quality: 'error',
      qualityLabel: 'Processing error',
    });
    expect(result).not.toHaveProperty('text');
  });

  it('rejects a string frame before creating a worker', async () => {
    const createWorker = vi.fn();
    const service = new OCRService({ createWorker });
    const result = await service.recognize('frame');
    expect(result.error.code).toBe('invalid_image');
    expect(result).not.toHaveProperty('text');
    expect(createWorker).not.toHaveBeenCalled();
  });

  it('cancels the worker and drops a result that arrives afterwards', async () => {
    let finish;
    const created = worker(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    const service = new OCRService({ createWorker: async () => created });
    const pending = service.recognize(canvas());
    await vi.waitFor(() => expect(finish).toBeTypeOf('function'));
    await service.cancel();
    finish({ data: { text: 'LATE SECRET', confidence: 99 } });
    const result = await pending;
    expect(created.terminate).toHaveBeenCalledTimes(1);
    expect(result).toMatchObject({ ok: false, cancelled: true, stale: true, error: { code: 'cancelled' } });
    expect(result).not.toHaveProperty('text');
    expect(JSON.stringify(result)).not.toContain('LATE SECRET');
  });

  it('starts one worker when two recognitions overlap', async () => {
    let release;
    const created = worker(async () => ({ data: { text: 'SHARED', confidence: 90 } }));
    const createWorker = vi.fn(
      () =>
        new Promise((resolve) => {
          release = () => resolve(created);
        }),
    );
    const service = new OCRService({ createWorker });
    const first = service.recognize(canvas());
    const second = service.recognize(canvas());
    await vi.waitFor(() => expect(release).toBeTypeOf('function'));
    expect(createWorker).toHaveBeenCalledTimes(1);
    release();
    await expect(first).resolves.toMatchObject({ ok: true, text: 'SHARED' });
    await expect(second).resolves.toMatchObject({ ok: true, text: 'SHARED' });
    expect(createWorker).toHaveBeenCalledTimes(1);
  });

  it('creates a fresh worker after cancellation', async () => {
    const created = [];
    const createWorker = vi.fn(async () => {
      const next = worker(async () => ({ data: { text: 'AGAIN', confidence: 94 } }));
      created.push(next);
      return next;
    });
    const service = new OCRService({ createWorker });
    await service.recognize(canvas());
    await service.cancel();
    const second = await service.recognize(canvas());
    expect(second).toMatchObject({ ok: true, text: 'AGAIN' });
    expect(createWorker).toHaveBeenCalledTimes(2);
    expect(created[0].terminate).toHaveBeenCalledTimes(1);
    expect(created[1].terminate).not.toHaveBeenCalled();
  });

  it('disposes the worker and refuses later recognition', async () => {
    const created = worker(async () => ({ data: { text: 'OPEN', confidence: 95 } }));
    const service = new OCRService({ createWorker: async () => created });
    await service.recognize(canvas());
    await service.dispose();
    const result = await service.recognize(canvas());
    expect(created.terminate).toHaveBeenCalledTimes(1);
    expect(result).toMatchObject({ ok: false, cancelled: true, error: { code: 'disposed' } });
    expect(result).not.toHaveProperty('text');
  });

  it('terminates a worker that finishes initializing after cancellation', async () => {
    let start;
    const created = worker(async () => ({ data: { text: 'NO', confidence: 90 } }));
    const service = new OCRService({
      createWorker: () =>
        new Promise((resolve) => {
          start = () => resolve(created);
        }),
    });
    const pending = service.recognize(canvas());
    await vi.waitFor(() => expect(start).toBeTypeOf('function'));
    await service.cancel();
    start();
    const result = await pending;
    expect(created.terminate).toHaveBeenCalledTimes(1);
    expect(result).toMatchObject({ ok: false, cancelled: true, stale: true });
    expect(result).not.toHaveProperty('text');
  });

  it('scales a large canvas and leaves a small canvas untouched', () => {
    const drawImage = vi.fn();
    const created = [];
    const createCanvas = () => {
      const next = canvas();
      next.getContext = () => ({ drawImage });
      created.push(next);
      return next;
    };
    const small = scaleCanvas(canvas(640, 480), 1280, createCanvas);
    expect(small.scaled).toBe(false);
    expect(created).toHaveLength(0);

    const large = scaleCanvas(canvas(2560, 1440), 1280, createCanvas);
    expect(large.scaled).toBe(true);
    expect(large.width).toBe(1280);
    expect(large.height).toBe(720);
    expect(drawImage).toHaveBeenCalledTimes(1);
  });
});

describe('OCR asset cache', () => {
  it('reports offline readiness only when every English asset is cached', async () => {
    const stored = new Map();
    const cache = {
      async match(path) {
        return stored.get(path) ?? null;
      },
    };
    const storage = {
      async open() {
        return cache;
      },
      async keys() {
        return ['comrade-ocr-v0', 'comrade-ocr-v1', 'other-cache'];
      },
      delete: vi.fn(async (name) => name === 'comrade-ocr-v0'),
    };

    const missing = await verifyOcrAssetsCached(storage);
    expect(missing.ready).toBe(false);
    expect(missing.missing).toHaveLength(3);
    expect(missing.cacheName).toBe('comrade-ocr-v1');

    for (const asset of OCR_ASSETS) stored.set(asset.path, { ok: true });
    const ready = await verifyOcrAssetsCached(storage);
    expect(ready).toMatchObject({ ready: true, missing: [], reason: null });

    const purged = await purgeStaleOcrCaches(storage);
    expect(purged).toEqual(['comrade-ocr-v0']);
    expect(storage.delete).toHaveBeenCalledTimes(1);
  });

  it('does not claim the cache when Cache Storage is unavailable', async () => {
    const result = await verifyOcrAssetsCached(undefined);
    expect(result.ready).toBe(false);
    expect(result.reason).toBe('cache_storage_unavailable');
  });
});
