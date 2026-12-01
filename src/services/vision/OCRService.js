import { purgeStaleOcrCaches } from './ocrAssetCache.js';
import { OCR_LANGUAGE, OCR_LOW_CONFIDENCE_BELOW, OCR_MAX_EDGE, ocrWorkerOptions } from './ocrAssets.js';

export const RECOGNITION_QUALITY_LABEL = Object.freeze({
  recognized: 'Text recognized',
  low_confidence: 'Low confidence',
  no_text: 'No readable text',
  error: 'Processing error',
});

/**
 * Local English OCR for one canvas.
 * Images and extracted text stay in memory for the call. They are not stored or uploaded.
 */
export class OCRService {
  constructor(options = {}) {
    this.createWorker = options.createWorker ?? defaultCreateWorker;
    this.createCanvas = options.createCanvas ?? defaultCreateCanvas;
    this.maxEdge = options.maxEdge ?? OCR_MAX_EDGE;
    this.lowConfidenceBelow = options.lowConfidenceBelow ?? OCR_LOW_CONFIDENCE_BELOW;
    this.#generation = 0;
    this.#workerPromise = null;
    this.#worker = null;
    this.#disposed = false;
  }

  #generation;
  #workerPromise;
  #worker;
  #disposed;

  getAvailability() {
    const paths = ocrWorkerOptions();
    return {
      implemented: true,
      local: true,
      language: OCR_LANGUAGE,
      engine: 'tesseract.js',
      version: '5.1.1',
      uploadsImages: false,
      storesImages: false,
      network: 'same-origin',
      offlineReady: false,
      offlineCache: 'comrade-ocr-v1',
      paths,
    };
  }

  async recognize(source, options = {}) {
    const generation = this.#generation;
    const psm = psmValue(options.psm);
    if (this.#disposed) return this.#fail('disposed', { cancelled: true });
    const scaled = scaleCanvas(source, this.maxEdge, this.createCanvas);
    if (!scaled.ok) return this.#fail(scaled.error || 'invalid_image');

    try {
      let worker;
      const initStarted = now();
      try {
        worker = await this.#ensureWorker();
      } catch (error) {
        if (this.#disposed || generation !== this.#generation) return this.#fail('cancelled', { cancelled: true, stale: true });
        return this.#fail(modelErrorCode(error), { message: errorMessage(error) });
      }
      const initializationMs = Math.max(0, Math.round(now() - initStarted));
      if (this.#disposed || generation !== this.#generation) return this.#fail('cancelled', { cancelled: true, stale: true });

      const started = now();
      ocrLog(`Recognition started, PSM ${psm}`);
      try {
        const result = await worker.recognize(scaled.canvas, { tessedit_pageseg_mode: String(psm) });
        if (this.#disposed || generation !== this.#generation) return this.#fail('cancelled', { cancelled: true, stale: true });
        const presented = presentRecognition(
          { ok: true, text: result?.data?.text, confidence: result?.data?.confidence },
          this.lowConfidenceBelow,
        );
        const elapsedMs = Math.max(0, Math.round(now() - started));
        ocrLog(`Recognition completed in ${elapsedMs} ms, PSM ${psm}`);
        return {
          implemented: true,
          ok: true,
          language: OCR_LANGUAGE,
          width: scaled.width,
          height: scaled.height,
          text: presented.text,
          psm,
          confidence: presented.confidence,
          engineConfidence: presented.engineConfidence,
          empty: presented.empty,
          lowConfidence: presented.lowConfidence,
          quality: presented.quality,
          qualityLabel: presented.qualityLabel,
          note: presented.note,
          initializationMs,
          elapsedMs,
          cancelled: false,
          stale: false,
          error: null,
        };
      } catch (error) {
        if (this.#disposed || generation !== this.#generation) return this.#fail('cancelled', { cancelled: true, stale: true });
        return this.#fail('worker_failed', { message: errorMessage(error) });
      }
    } finally {
      if (scaled.canvas && scaled.canvas !== source) releaseCanvas(scaled.canvas);
    }
  }

  async cancel() {
    ocrLog('Cancellation requested');
    return this.#stop();
  }

  async dispose() {
    this.#disposed = true;
    return this.#stop();
  }

  async #ensureWorker() {
    if (this.#disposed) {
      const error = new Error('OCR was disposed.');
      error.code = 'disposed';
      throw error;
    }
    if (!this.#workerPromise) {
      this.#workerPromise = this.#startWorker();
    }
    return this.#workerPromise;
  }

  async #startWorker() {
    const generation = this.#generation;
    ocrLog('Worker initialization started');
    try {
      await purgeStaleOcrCaches();
      const worker = await this.createWorker(ocrWorkerOptions());
      if (this.#disposed || generation !== this.#generation) {
        await worker?.terminate?.();
        ocrLog('Worker terminated');
        const error = new Error('OCR was cancelled.');
        error.code = 'cancelled';
        throw error;
      }
      this.#worker = worker;
      ocrLog('Worker initialization completed');
      return worker;
    } catch (error) {
      if (generation === this.#generation) {
        this.#workerPromise = null;
        this.#worker = null;
      }
      throw error;
    }
  }

  async #stop() {
    this.#generation += 1;
    const worker = this.#worker;
    this.#worker = null;
    this.#workerPromise = null;
    try {
      await worker?.terminate?.();
    } catch {
      // The worker may already have stopped.
    }
    ocrLog('Worker terminated');
    return { ok: true, cancelled: true };
  }

  #fail(code, extra = {}) {
    ocrLog(`Recognition error: ${code}`);
    return rejected(code, extra);
  }
}

/**
 * Empty text is not a successful read. An engine confidence on an empty result is kept
 * only as engineConfidence and is not returned as the ranking confidence.
 */
export function presentRecognition(result, lowConfidenceBelow = OCR_LOW_CONFIDENCE_BELOW) {
  if (!result || result.ok === false || result.error) {
    return {
      quality: 'error',
      qualityLabel: RECOGNITION_QUALITY_LABEL.error,
      confidence: null,
      engineConfidence: null,
      text: '',
      empty: false,
      lowConfidence: false,
      note: '',
    };
  }
  const text = normalizeOcrText(result.text);
  const empty = text.length === 0;
  const engineConfidence = numberOrNull(result.engineConfidence ?? result.confidence);
  const confidence = empty ? null : engineConfidence;
  const lowConfidence = !empty && confidence != null && confidence < lowConfidenceBelow;
  const quality = empty ? 'no_text' : lowConfidence ? 'low_confidence' : 'recognized';
  const note = empty && engineConfidence != null
    ? `Engine confidence ${engineConfidence} was not used because no text was returned.`
    : '';
  return {
    quality,
    qualityLabel: RECOGNITION_QUALITY_LABEL[quality],
    confidence,
    engineConfidence,
    text,
    empty,
    lowConfidence,
    note,
  };
}

export function normalizeOcrText(value) {
  const lines = String(value ?? '')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n')
    .map((line) => line.replace(/[ \t\f\v]+/g, ' ').trim());
  return lines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

function psmValue(psm) {
  const value = Number(psm);
  if (!Number.isInteger(value) || value < 0 || value > 13) return 6;
  return value;
}

function releaseCanvas(canvas) {
  try {
    canvas.width = 0;
    canvas.height = 0;
  } catch {
    // The scaled copy is already out of use.
  }
}

export function scaleCanvas(source, maxEdge, createCanvas) {
  const width = source?.width ?? 0;
  const height = source?.height ?? 0;
  if (width < 2 || height < 2 || typeof source?.getContext !== 'function') {
    return { ok: false, error: 'invalid_image' };
  }
  const longest = Math.max(width, height);
  if (longest <= maxEdge) return { ok: true, canvas: source, scaled: false, width, height };
  const scale = maxEdge / longest;
  const targetWidth = Math.max(1, Math.round(width * scale));
  const targetHeight = Math.max(1, Math.round(height * scale));
  const canvas = createCanvas?.();
  if (!canvas || typeof canvas.getContext !== 'function') return { ok: false, error: 'scale_unavailable' };
  canvas.width = targetWidth;
  canvas.height = targetHeight;
  const context = canvas.getContext('2d');
  if (!context || typeof context.drawImage !== 'function') return { ok: false, error: 'scale_unavailable' };
  context.drawImage(source, 0, 0, targetWidth, targetHeight);
  return { ok: true, canvas, scaled: true, width: targetWidth, height: targetHeight };
}

function rejected(code, extra = {}) {
  return {
    implemented: true,
    ok: false,
    language: OCR_LANGUAGE,
    confidence: null,
    empty: false,
    lowConfidence: false,
    elapsedMs: null,
    cancelled: Boolean(extra.cancelled),
    stale: Boolean(extra.stale),
    quality: 'error',
    qualityLabel: RECOGNITION_QUALITY_LABEL.error,
    initializationMs: null,
    error: { code, message: extra.message || code },
  };
}

function modelErrorCode(error) {
  const message = errorMessage(error);
  if (/404|traineddata|failed to load|network|not found/i.test(message)) return 'model_missing';
  return 'worker_failed';
}

function errorMessage(error) {
  return String(error?.message ?? error ?? 'worker_failed');
}

function numberOrNull(value) {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function now() {
  return typeof performance !== 'undefined' && typeof performance.now === 'function' ? performance.now() : Date.now();
}

function defaultCreateCanvas() {
  if (typeof document !== 'undefined' && typeof document.createElement === 'function') {
    return document.createElement('canvas');
  }
  return null;
}

function ocrLog(event) {
  if (!import.meta.env.DEV || import.meta.env.MODE === 'test') return;
  console.info(`[comrade-ocr] ${event}`);
}

async function defaultCreateWorker(options) {
  const { createWorker } = await import('tesseract.js');
  return createWorker(OCR_LANGUAGE, 1, options);
}
