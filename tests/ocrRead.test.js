import { describe, expect, it, vi } from 'vitest';
import { planSpeech, prepareReading, readableOcrText, selectOcrAttempt, speechChunks, splitSpeechChunks } from '../src/services/vision/ocrRead.js';

function frame(width, height, dark = false) {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const marked = dark === true && x >= 20 && x < 50 && y >= 15 && y < 40;
      const edge = dark === 'edge' && x < 6 && y < 4;
      const value = marked || edge ? 30 : 150;
      const offset = (y * width + x) * 4;
      data[offset] = value;
      data[offset + 1] = value;
      data[offset + 2] = value;
      data[offset + 3] = 255;
    }
  }
  return { width, height, getContext: () => ({ getImageData: () => ({ data, width, height }) }) };
}

function cameraWith(canvas, { active = true } = {}) {
  const camera = {
    status: { active },
    getStatus: () => camera.status,
    open: vi.fn(async () => {
      camera.status.active = true;
      return { ok: true, active: true };
    }),
    requestResolution: vi.fn(async () => ({ ok: true, alreadyAtTarget: true })),
    captureFrame: vi.fn(() => ({ ok: true, canvas, width: canvas.width, height: canvas.height })),
  };
  return camera;
}

function recognized(text, confidence = 80) {
  return { ok: true, text, confidence };
}

describe('reading capture', () => {
  it('reads the full frame first and does not replace it with a crop that also has text', async () => {
    const canvas = frame(80, 60, true);
    const camera = cameraWith(canvas);
    const recognize = vi.fn(async (_canvas, options) => recognized(`full ${options.psm}`));
    const result = await prepareReading({
      ocr: { recognize },
      camera,
      mode: 'document',
      language: 'en-IN',
    });
    expect(camera.open).not.toHaveBeenCalled();
    expect(camera.requestResolution).toHaveBeenCalledWith(1280, 720);
    expect(recognize.mock.calls.slice(0, 2).map((call) => call[1].psm)).toEqual([4, 6]);
    expect(result.source).toBe('frame');
    expect(result.displayText).toBe('full 4');
    expect(result.diagnostic).toMatchObject({
      frameWidth: 80,
      frameHeight: 60,
      mode: 'document',
      psm: 4,
      source: 'frame',
      speechText: 'full 4',
    });
    expect(result.diagnostic.attempts.filter((attempt) => attempt.source === 'frame').map((attempt) => attempt.text)).toEqual([
      'full 4',
      'full 6',
    ]);
    expect(canvas.width).toBe(0);
  });

  it('keeps the primary segmentation text when another mode has a higher score', () => {
    const selected = selectOcrAttempt([
      { accepted: true, psm: 4, confidence: 48, text: 'Exam paper' },
      { accepted: true, psm: 6, confidence: 96, text: 'Different words' },
    ], 4);
    expect(selected.text).toBe('Exam paper');
    expect(readableOcrText('### |||')).toBe('');
    expect(readableOcrText('Printed page')).toBe('Printed page');
  });

  it('does not speak symbol noise when another segmentation mode has readable text', async () => {
    const canvas = frame(80, 60, 'edge');
    const recognize = vi.fn(async (_canvas, options) => (
      options.psm === 4 ? recognized('### |||', 92) : recognized('Printed page', 55)
    ));
    const result = await prepareReading({
      ocr: { recognize },
      camera: cameraWith(canvas),
      mode: 'document',
      language: 'en-IN',
    });
    expect(result.displayText).toBe('Printed page');
    expect(result.diagnostic.psm).toBe(6);
    expect(result.diagnostic.speechText).toBe('Printed page');
    expect(result.diagnostic.fullText).toBe('Printed page');
    expect(JSON.stringify(result.utterances)).not.toMatch(/###/);
  });

  it('does not read a blurry capture aloud', () => {
    const planned = planSpeech({
      mode: 'document',
      language: 'en-IN',
      captureWarnings: ['blur'],
      result: { ok: true, quality: 'recognized', text: 'WRONG WORDS', confidence: 88 },
    });
    expect(planned.withheld).toBe(true);
    expect(planned.displayText).toBe('WRONG WORDS');
    expect(planned.utterances).toEqual([{ text: 'readingCaptureUncertain', language: 'en-IN', literal: false }]);
  });

  it('uses a text region only when the full frame returns no text', async () => {
    const canvas = frame(80, 60, true);
    const camera = cameraWith(canvas, { active: false });
    const recognize = vi.fn(async (source) => (source.width === 80 ? recognized('', 95) : recognized('CROP TEXT')));
    const result = await prepareReading({
      ocr: { recognize },
      camera,
      mode: 'label',
      language: 'en-IN',
    });
    expect(camera.open).toHaveBeenCalledTimes(1);
    expect(result.source).toBe('region');
    expect(result.displayText).toBe('CROP TEXT');
    expect(result.quality).toBe('recognized');
    expect(canvas.width).toBe(0);
  });

  it('rejects an empty result instead of speaking an engine confidence', async () => {
    const canvas = frame(80, 60);
    const recognize = vi.fn(async () => recognized('', 95));
    const result = await prepareReading({
      ocr: { recognize },
      camera: cameraWith(canvas),
      mode: 'document',
      language: 'en-IN',
    });
    expect(recognize.mock.calls.map((call) => call[1].psm)).toEqual([4, 6]);
    expect(result.quality).toBe('no_text');
    expect(result.displayText).toBe('');
    expect(result.utterances.map((item) => item.text).join(' ')).not.toMatch(/95/);
    expect(result.utterances[0].text).toBe('readingNoText');
  });

  it('prefaces uncertain document text and still includes the words', () => {
    const planned = planSpeech({
      mode: 'document',
      language: 'en-IN',
      result: { ok: true, quality: 'low_confidence', text: 'EXAM PAPER' },
    });
    expect(planned.withheld).toBe(false);
    expect(planned.utterances.map((item) => item.text)).toEqual(['readingUncertain', 'EXAM PAPER']);
  });

  it('keeps uncertain label words off the spoken plan', () => {
    const planned = planSpeech({
      mode: 'label',
      language: 'hi-IN',
      result: { ok: true, quality: 'low_confidence', text: 'TAKE TWO TABLETS' },
    });
    expect(planned.withheld).toBe(true);
    expect(planned.displayText).toBe('TAKE TWO TABLETS');
    expect(planned.utterances).toEqual([{ text: 'readingLabelUncertain', language: 'hi-IN', literal: false }]);
    expect(JSON.stringify(planned.utterances)).not.toMatch(/TABLETS|dosage|ingredient/i);
  });

  it('splits a long reading without cutting a word', () => {
    const chunks = splitSpeechChunks(`${'alpha '.repeat(40).trim()}\n\n${'beta '.repeat(10).trim()}`);
    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks.every((chunk) => chunk.length <= 180)).toBe(true);
    expect(chunks.join(' ')).toContain('alpha');
    expect(speechChunks([{ text: chunks[0], language: 'en-IN' }])[0].language).toBe('en-IN');
  });
});
