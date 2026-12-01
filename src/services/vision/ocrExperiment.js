import { presentRecognition } from './OCRService.js';
import { buildOcrVariants } from './ocrPreprocess.js';
import { copyCanvas, cropCanvas, LABEL_SELECTION_PSMS, mildEnhanceCanvas } from './ocrSelection.js';

export const OCR_EXPERIMENT_PSMS = Object.freeze([6, 4, 11]);
export const OCR_RESOLUTION_PSMS = Object.freeze([6, 4]);
export const OCR_MODE_PSMS = Object.freeze([4, 6]);

/** Document mode may add a paper crop. Product-label mode keeps the original frame only. */
export const OCR_READ_MODES = Object.freeze({
  document: Object.freeze({
    id: 'document',
    label: 'Document',
    ids: Object.freeze(['original', 'crop']),
  }),
  label: Object.freeze({
    id: 'label',
    label: 'Product label',
    ids: Object.freeze(['original']),
  }),
});

/**
 * Reads one captured frame under each preprocessing variant and PSM.
 * The source canvas is left unchanged. Derived canvases are released after the run.
 */
export async function compareOcrVariants(service, source, options = {}) {
  const variants = buildOcrVariants(source, options);
  const rows = [];
  try {
    for (const variant of variants) {
      if (variant.skipped) {
        rows.push({
          variant: variant.label,
          psm: null,
          confidence: null,
          elapsedMs: null,
          text: '',
          note: variant.reason,
          baseline: false,
        });
        options.onRow?.(rows[rows.length - 1]);
        continue;
      }
      for (const psm of OCR_EXPERIMENT_PSMS) {
        if (options.isCancelled?.()) return { ok: false, cancelled: true, rows };
        const result = await service.recognize(variant.canvas, { psm });
        if (options.isCancelled?.() || result?.cancelled || result?.stale) {
          return { ok: false, cancelled: true, rows };
        }
        if (!result?.ok) return { ok: false, cancelled: false, error: result?.error, rows };
        const row = {
          variant: variant.label,
          psm,
          ...recognitionFields(result),
          baseline: variant.id === 'original' && psm === 6,
        };
        rows.push(row);
        options.onRow?.(row);
      }
    }
    return { ok: true, cancelled: false, rows };
  } finally {
    for (const variant of variants) {
      if (variant.canvas && variant.canvas !== source) releaseCanvas(variant.canvas);
    }
  }
}

/**
 * Compares native frames only. Enlarged copies are not sent to Tesseract.
 * Document crop remains available when a paper region is found.
 */
export async function compareNativeFrames(service, samples, options = {}) {
  const rows = [];
  const copies = [];
  try {
    for (const sample of samples) {
      const variants = buildOcrVariants(sample.canvas, { ...options, ids: ['original', 'crop'] });
      for (const variant of variants) {
        if (variant.canvas && variant.canvas !== sample.canvas) copies.push(variant.canvas);
        if (variant.skipped) {
          const row = resolutionRow(sample, variant, { psm: null, confidence: null, elapsedMs: null, text: '', note: variant.reason });
          rows.push(row);
          options.onRow?.(row);
          continue;
        }
        for (const psm of OCR_RESOLUTION_PSMS) {
          if (options.isCancelled?.()) return { ok: false, cancelled: true, rows };
          const result = await service.recognize(variant.canvas, { psm });
          if (options.isCancelled?.() || result?.cancelled || result?.stale) return { ok: false, cancelled: true, rows };
          if (!result?.ok) return { ok: false, cancelled: false, error: result?.error, rows };
          const row = resolutionRow(sample, variant, {
            psm,
            ...recognitionFields(result),
          });
          rows.push(row);
          options.onRow?.(row);
        }
      }
    }
    return { ok: true, cancelled: false, rows };
  } finally {
    for (const canvas of copies) releaseCanvas(canvas);
  }
}

/**
 * Reads one native frame in document or product-label mode.
 * PSM 4 is the initial candidate. PSM 6 is the alternative.
 * The source canvas is not changed, and product-label mode does not crop it.
 */
export async function readOcrMode(service, source, modeId, options = {}) {
  const mode = OCR_READ_MODES[modeId];
  if (!mode) return { ok: false, cancelled: false, error: { code: 'invalid_mode', message: 'invalid_mode' }, rows: [] };
  const variants = buildOcrVariants(source, { ...options, ids: [...mode.ids] });
  const rows = [];
  try {
    for (const variant of variants) {
      if (variant.skipped) {
        const row = modeRow(mode, variant, { psm: null, qualityLabel: '', confidence: null, initializationMs: null, elapsedMs: null, text: '', note: variant.reason });
        rows.push(row);
        options.onRow?.(row);
        continue;
      }
      for (const psm of OCR_MODE_PSMS) {
        if (options.isCancelled?.()) return { ok: false, cancelled: true, rows };
        const result = await service.recognize(variant.canvas, { psm });
        if (options.isCancelled?.() || result?.cancelled || result?.stale) return { ok: false, cancelled: true, rows };
        if (!result?.ok) return { ok: false, cancelled: false, error: result?.error, rows };
        const row = modeRow(mode, variant, { psm, ...recognitionFields(result) });
        rows.push(row);
        options.onRow?.(row);
      }
    }
    return { ok: true, cancelled: false, mode: mode.id, rows };
  } finally {
    for (const variant of variants) {
      if (variant.canvas && variant.canvas !== source) releaseCanvas(variant.canvas);
    }
  }
}

/**
 * Compares one held frame with a manually selected crop.
 * PSM 6 and PSM 11 are read on each image. PSM 4 stays available.
 * The source canvas is not cropped or enhanced in place.
 */
export async function compareLabelSelection(service, source, rect, options = {}) {
  const snapshot = copyCanvas(source, options.createCanvas);
  if (!snapshot.ok) return { ok: false, cancelled: false, error: { code: snapshot.error, message: snapshot.error }, rows: [] };
  const crop = cropCanvas(snapshot.canvas, rect, options.createCanvas);
  if (!crop.ok) {
    releaseCanvas(snapshot.canvas);
    return { ok: false, cancelled: false, error: { code: crop.error, message: crop.error }, rows: [] };
  }
  const variants = [
    { label: 'Original frame', canvas: snapshot.canvas },
    { label: 'Selected crop', canvas: crop.canvas },
  ];
  const copies = [snapshot.canvas, crop.canvas];
  if (options.enhance !== false) {
    const enhanced = mildEnhanceCanvas(crop.canvas, options.createCanvas);
    if (enhanced.ok) {
      variants.push({ label: 'Grayscale and contrast crop', canvas: enhanced.canvas });
      copies.push(enhanced.canvas);
    } else {
      variants.push({ label: 'Grayscale and contrast crop', skipped: true, reason: 'The contrast crop could not be prepared.' });
    }
  }
  const rows = [];
  try {
    for (const variant of variants) {
      if (variant.skipped) {
        const row = labelRow(variant, { psm: null, qualityLabel: '', confidence: null, initializationMs: null, elapsedMs: null, text: '', note: variant.reason });
        rows.push(row);
        options.onRow?.(row);
        continue;
      }
      for (const psm of LABEL_SELECTION_PSMS) {
        if (options.isCancelled?.()) return { ok: false, cancelled: true, rows };
        const result = await service.recognize(variant.canvas, { psm });
        if (options.isCancelled?.() || result?.cancelled || result?.stale) return { ok: false, cancelled: true, rows };
        if (!result?.ok) return { ok: false, cancelled: false, error: result?.error, rows };
        const row = labelRow(variant, { psm, ...recognitionFields(result) });
        rows.push(row);
        options.onRow?.(row);
      }
    }
    return { ok: true, cancelled: false, rows };
  } finally {
    for (const canvas of copies) releaseCanvas(canvas);
  }
}

function labelRow(variant, result) {
  return {
    variant: variant.label,
    psm: result.psm,
    confidence: result.confidence,
    quality: result.quality ?? null,
    qualityLabel: result.qualityLabel ?? '',
    initializationMs: result.initializationMs ?? null,
    elapsedMs: result.elapsedMs ?? null,
    text: result.text ?? '',
    note: result.note ?? '',
  };
}

function recognitionFields(result) {
  const presented = presentRecognition(result);
  return {
    confidence: presented.confidence,
    engineConfidence: presented.engineConfidence,
    text: presented.text,
    empty: presented.empty,
    lowConfidence: presented.lowConfidence,
    quality: presented.quality,
    qualityLabel: presented.qualityLabel,
    initializationMs: result.initializationMs ?? null,
    elapsedMs: result.elapsedMs ?? null,
    note: presented.note,
  };
}

function modeRow(mode, variant, result) {
  return {
    mode: mode.label,
    variant: variant.label,
    psm: result.psm,
    initialCandidate: variant.id === 'original' && result.psm === 4,
    confidence: result.confidence,
    quality: result.quality ?? null,
    qualityLabel: result.qualityLabel ?? '',
    initializationMs: result.initializationMs,
    elapsedMs: result.elapsedMs,
    text: result.text,
    note: result.note,
  };
}

function resolutionRow(sample, variant, result) {
  return {
    resolution: sample.label,
    frameWidth: sample.width,
    frameHeight: sample.height,
    variant: variant.label,
    psm: result.psm,
    confidence: result.confidence,
    quality: result.quality ?? null,
    qualityLabel: result.qualityLabel ?? '',
    initializationMs: result.initializationMs ?? null,
    elapsedMs: result.elapsedMs,
    text: result.text,
    note: result.note,
  };
}

function releaseCanvas(canvas) {
  try {
    canvas.width = 0;
    canvas.height = 0;
  } catch {
    // The copy is already out of use.
  }
}
