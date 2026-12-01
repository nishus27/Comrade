import { presentRecognition } from './OCRService.js';
import { assessImageQuality, cropCanvas } from './ocrSelection.js';
import { findTextExtent, readFramePixels } from './ocrRegions.js';

const DOCUMENT_PSMS = Object.freeze([4, 6]);
const LABEL_PSMS = Object.freeze([6, 11]);
const CHUNK_LIMIT = 180;
const MIN_LETTERS = 2;
const MIN_LETTER_RATIO = 0.5;

/**
 * Captures one frame from the open camera, reads the full frame, and may also
 * read a text extent. The extent is used only when the full frame has no text.
 * The source frame is released by the caller.
 */
export async function prepareReading({ ocr, camera, mode, language, isCancelled } = {}) {
  const captured = await captureReadingFrame(camera);
  if (!captured.ok) return captured;
  if (isCancelled?.()) {
    releaseCanvas(captured.canvas);
    return { ok: false, cancelled: true };
  }

  try {
    const psms = mode === 'label' ? LABEL_PSMS : DOCUMENT_PSMS;
    const fullRead = await readAttempts(ocr, captured.canvas, psms, 'frame', isCancelled);
    if (fullRead.cancelled) return { ok: false, cancelled: true };
    if (fullRead.error) return { ok: false, error: fullRead.error };

    let cropRead = { attempts: [] };
    const pixels = readFramePixels(captured.canvas);
    const extent = pixels ? findTextExtent(pixels.data, pixels.width, pixels.height) : null;
    let cropSkipReason = cropSkip(pixels, extent, captured.width, captured.height);
    if (worthCrop(extent, captured.width, captured.height)) {
      const cropped = cropCanvas(captured.canvas, extent);
      if (cropped.ok) {
        cropSkipReason = '';
        try {
          cropRead = await readAttempts(ocr, cropped.canvas, psms, 'region', isCancelled);
        } finally {
          releaseCanvas(cropped.canvas);
        }
        if (cropRead.cancelled) return { ok: false, cancelled: true };
        if (cropRead.error) return { ok: false, error: cropRead.error };
      } else {
        cropSkipReason = cropped.error || 'crop_failed';
      }
    }

    const full = selectOcrAttempt(fullRead.attempts, psms[0]);
    const region = selectOcrAttempt(cropRead.attempts, psms[0]);
    const chosen = chooseReading(full, region);
    const warnings = assessImageQuality(captured.canvas).map((warning) => warning.code);
    const speech = planSpeech({ mode, result: chosen.result, language, captureWarnings: warnings });
    const diagnostic = readingDiagnostic({
      captured,
      mode,
      warnings,
      fullAttempts: fullRead.attempts,
      cropAttempts: cropRead.attempts,
      cropSkipReason,
      chosen,
      speech,
    });
    logReading(diagnostic);
    return {
      ok: true,
      cancelled: false,
      width: captured.width,
      height: captured.height,
      source: chosen.source,
      diagnostic,
      ...speech,
    };
  } finally {
    releaseCanvas(captured.canvas);
  }
}

/**
 * Keeps the original characters. A symbol-heavy or tiny result is not readable,
 * so the caller can try another segmentation mode. Nothing is substituted.
 */
export function readableOcrText(text) {
  const value = String(text ?? '').trim();
  if (!value) return '';
  const compact = value.replace(/\s/g, '');
  const letters = compact.match(/[A-Za-z]/g)?.length ?? 0;
  if (letters < MIN_LETTERS || letters / compact.length < MIN_LETTER_RATIO) return '';
  return value;
}

/**
 * Keeps the primary segmentation mode when it has readable text.
 * Another mode is used only when the primary result is empty or not readable.
 * Confidence is not the reason for the choice.
 */
export function selectOcrAttempt(attempts, primaryPsm) {
  const accepted = (attempts ?? []).filter((attempt) => attempt?.accepted);
  if (!accepted.length) return null;
  return accepted.find((attempt) => attempt.psm === primaryPsm) ?? accepted[0];
}

export function planSpeech({ mode, result, language, captureWarnings = [] } = {}) {
  const quality = result?.quality || 'no_text';
  const text = readableOcrText(result?.text);
  const unclearCapture = captureWarnings.length > 0;
  if (!result || quality === 'error' || quality === 'no_text' || !text) {
    return {
      quality: 'no_text',
      displayText: '',
      withheld: false,
      utterances: [{ text: mode === 'label' ? 'readingLabelNoText' : 'readingNoText', language, literal: false }],
    };
  }
  if (mode === 'label' && (quality === 'low_confidence' || unclearCapture)) {
    return {
      quality: quality === 'low_confidence' ? 'low_confidence' : quality,
      displayText: text,
      withheld: true,
      utterances: [{
        text: quality === 'low_confidence' ? 'readingLabelUncertain' : 'readingCaptureUncertain',
        language,
        literal: false,
      }],
    };
  }
  if (unclearCapture) {
    return {
      quality,
      displayText: text,
      withheld: true,
      utterances: [{ text: 'readingCaptureUncertain', language, literal: false }],
    };
  }
  const utterances = [];
  if (quality === 'low_confidence') utterances.push({ text: 'readingUncertain', language, literal: false });
  else if (mode === 'label') utterances.push({ text: 'readingLabelIntro', language, literal: false });
  else utterances.push({ text: 'readingIntro', language, literal: false });
  utterances.push({ text, language: 'en-IN', literal: true });
  return { quality, displayText: text, withheld: false, utterances };
}

export function speechChunks(utterances) {
  const chunks = [];
  for (const utterance of utterances ?? []) {
    for (const text of splitSpeechChunks(utterance.text)) {
      chunks.push({ text, language: utterance.language });
    }
  }
  return chunks;
}

export function splitSpeechChunks(text, limit = CHUNK_LIMIT) {
  const source = String(text ?? '').replace(/\r\n/g, '\n').trim();
  if (!source) return [];
  const chunks = [];
  for (const paragraph of source.split(/\n{2,}/)) {
    let current = '';
    for (const line of paragraph.split('\n')) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      const pieces = trimmed.length <= limit ? [trimmed] : breakLine(trimmed, limit);
      for (const piece of pieces) {
        const next = current ? `${current}\n${piece}` : piece;
        if (next.length <= limit) current = next;
        else {
          if (current) chunks.push(current);
          current = piece;
        }
      }
    }
    if (current) chunks.push(current);
  }
  return chunks;
}

async function captureReadingFrame(camera) {
  if (!camera?.captureFrame) return { ok: false, error: 'camera_unavailable' };
  if (!camera.getStatus?.().active) {
    const opened = await camera.open?.();
    if (!opened?.ok || opened.active === false) return { ok: false, error: opened?.error?.code || 'camera_unavailable' };
  }
  await camera.requestResolution?.(1280, 720);
  const frame = camera.captureFrame();
  if (!frame?.ok || !frame.canvas) return { ok: false, error: frame?.error?.code || 'frame_not_ready' };
  const track = camera.getVideoTrackInfo?.();
  return {
    ok: true,
    canvas: frame.canvas,
    width: frame.width,
    height: frame.height,
    cameraWidth: track?.settings?.width ?? frame.width,
    cameraHeight: track?.settings?.height ?? frame.height,
  };
}

async function readAttempts(ocr, canvas, psms, source, isCancelled) {
  const attempts = [];
  for (const psm of psms) {
    if (isCancelled?.()) return { cancelled: true, attempts };
    const result = normalizeResult(await ocr.recognize(canvas, { psm }));
    if (result?.cancelled) return { cancelled: true, attempts };
    if (!result?.ok) return { error: result?.error?.code || 'worker_failed', attempts };
    attempts.push(describeAttempt(result, source, psm, canvas));
  }
  return { attempts };
}

function describeAttempt(result, source, psm, canvas) {
  const text = String(result.text ?? '');
  const accepted = Boolean(readableOcrText(text));
  return {
    source,
    psm: result.psm ?? psm,
    confidence: result.confidence ?? null,
    engineConfidence: result.engineConfidence ?? result.confidence ?? null,
    quality: accepted ? result.quality : 'no_text',
    elapsedMs: result.elapsedMs ?? null,
    initializationMs: result.initializationMs ?? null,
    inputWidth: result.width ?? canvas?.width ?? null,
    inputHeight: result.height ?? canvas?.height ?? null,
    accepted,
    text,
  };
}

function chooseReading(full, region) {
  if (full?.accepted) return { result: attemptResult(full), source: 'frame' };
  if (region?.accepted) return { result: attemptResult(region), source: 'region' };
  return { result: null, source: 'frame' };
}

function attemptResult(attempt) {
  return {
    ok: true,
    text: attempt.text,
    quality: attempt.quality,
    confidence: attempt.confidence,
    psm: attempt.psm,
    elapsedMs: attempt.elapsedMs,
    initializationMs: attempt.initializationMs,
  };
}

function worthCrop(extent, width, height) {
  if (!extent?.usable || width < 1 || height < 1) return false;
  const coverage = (extent.width * extent.height) / (width * height);
  return coverage > 0.02 && coverage < 0.9;
}

function cropSkip(pixels, extent, width, height) {
  if (!pixels) return 'frame pixels could not be read';
  if (!extent?.usable) return 'no dark-text region passed the size checks';
  const coverage = (extent.width * extent.height) / (width * height);
  if (coverage >= 0.9) return 'dark-text region covers at least 90% of the frame';
  if (coverage <= 0.02) return 'dark-text region covers 2% or less of the frame';
  return '';
}

function readingDiagnostic({ captured, mode, warnings, fullAttempts, cropAttempts, cropSkipReason, chosen, speech }) {
  const selected = [...fullAttempts, ...cropAttempts].find((attempt) => (
    attempt.accepted && attempt.source === chosen.source && attempt.psm === chosen.result?.psm && attempt.text === chosen.result?.text
  ));
  const fullSelected = selectOcrAttempt(fullAttempts, mode === 'label' ? LABEL_PSMS[0] : DOCUMENT_PSMS[0]);
  const cropSelected = selectOcrAttempt(cropAttempts, mode === 'label' ? LABEL_PSMS[0] : DOCUMENT_PSMS[0]);
  return {
    cameraWidth: captured.cameraWidth,
    cameraHeight: captured.cameraHeight,
    frameWidth: captured.width,
    frameHeight: captured.height,
    inputWidth: selected?.inputWidth ?? captured.width,
    inputHeight: selected?.inputHeight ?? captured.height,
    mode,
    source: chosen.source,
    psm: chosen.result?.psm ?? null,
    confidence: chosen.result?.confidence ?? null,
    elapsedMs: chosen.result?.elapsedMs ?? null,
    initializationMs: chosen.result?.initializationMs ?? null,
    warnings,
    fullText: fullSelected?.text || fullAttempts[0]?.text || '',
    cropAttempted: cropAttempts.length > 0,
    cropSkipReason: cropAttempts.length > 0 ? '' : cropSkipReason || 'not attempted',
    cropText: cropSelected?.text || '',
    speechText: speech.withheld ? '' : speech.utterances.filter((item) => item.literal).map((item) => item.text).join('\n'),
    withheld: speech.withheld,
    attempts: [...fullAttempts, ...cropAttempts].map((attempt) => ({
      source: attempt.source,
      psm: attempt.psm,
      confidence: attempt.confidence,
      quality: attempt.quality,
      elapsedMs: attempt.elapsedMs,
      accepted: attempt.accepted,
      text: attempt.text,
    })),
  };
}

function logReading(diagnostic) {
  if (!import.meta.env.DEV || import.meta.env.MODE === 'test') return;
  console.info('[comrade-ocr] reading', diagnostic);
}

function normalizeResult(result) {
  if (!result?.ok) return result;
  const presented = presentRecognition(result);
  return { ...result, ...presented, text: presented.text };
}

function breakLine(line, limit) {
  const words = line.split(/\s+/);
  const pieces = [];
  let current = '';
  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (next.length <= limit) current = next;
    else {
      if (current) pieces.push(current);
      current = word;
    }
  }
  if (current) pieces.push(current);
  return pieces;
}

function releaseCanvas(canvas) {
  if (!canvas) return;
  try {
    canvas.width = 0;
    canvas.height = 0;
  } catch {
    // The frame is already going out of scope.
  }
}
