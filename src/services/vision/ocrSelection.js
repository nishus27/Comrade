import { grayscaleContrast } from './ocrPreprocess.js';

export const LABEL_SELECTION_PSMS = Object.freeze([6, 11, 4]);
export const MILD_CONTRAST_GAIN = 1.45;
export const MIN_SELECTION_PX = 16;

const BLUR_VARIANCE_BELOW = 40;
const DARK_MEAN_BELOW = 50;
const BRIGHT_MEAN_ABOVE = 225;
const FLAT_SPREAD_BELOW = 28;

/**
 * Maps a pointer position onto the captured frame.
 * The displayed canvas may be scaled; the returned point is in frame pixels.
 */
export function pointerToFrame(event, element, frameWidth, frameHeight) {
  const bounds = element?.getBoundingClientRect?.() ?? { left: 0, top: 0, width: 0, height: 0 };
  const displayWidth = bounds.width > 0 ? bounds.width : element?.width || frameWidth;
  const displayHeight = bounds.height > 0 ? bounds.height : element?.height || frameHeight;
  const localX = Number(event?.clientX) - (bounds.left || 0);
  const localY = Number(event?.clientY) - (bounds.top || 0);
  return {
    x: clamp(localX * (frameWidth / displayWidth), 0, frameWidth),
    y: clamp(localY * (frameHeight / displayHeight), 0, frameHeight),
  };
}

/** Builds an axis-aligned selection. The coordinates may arrive in either drag direction. */
export function selectionRect(start, end, frameWidth, frameHeight) {
  const left = clamp(Math.min(start.x, end.x), 0, frameWidth);
  const top = clamp(Math.min(start.y, end.y), 0, frameHeight);
  const right = clamp(Math.max(start.x, end.x), 0, frameWidth);
  const bottom = clamp(Math.max(start.y, end.y), 0, frameHeight);
  const width = Math.round(right - left);
  const height = Math.round(bottom - top);
  return {
    left: Math.round(left),
    top: Math.round(top),
    width,
    height,
    usable: width >= MIN_SELECTION_PX && height >= MIN_SELECTION_PX,
  };
}

/** Copies a whole frame. The source pixels are not changed. */
export function copyCanvas(source, createCanvas = defaultCreateCanvas) {
  const pixels = readPixels(source);
  if (!pixels) return { ok: false, error: 'selection_unreadable' };
  const canvas = paintCanvas(pixels.data, pixels.width, pixels.height, createCanvas);
  if (!canvas) return { ok: false, error: 'selection_unreadable' };
  return { ok: true, canvas, width: pixels.width, height: pixels.height };
}

/**
 * Copies one rectangle out of a frame. The source pixels are not changed.
 */
export function cropCanvas(source, rect, createCanvas = defaultCreateCanvas) {
  if (!rect?.usable) return { ok: false, error: 'selection_too_small' };
  const pixels = readPixels(source);
  if (!pixels) return { ok: false, error: 'selection_unreadable' };
  const bounds = clipRect(rect, pixels.width, pixels.height);
  if (bounds.width < MIN_SELECTION_PX || bounds.height < MIN_SELECTION_PX) {
    return { ok: false, error: 'selection_too_small' };
  }
  const image = cropPixels(pixels.data, pixels.width, bounds);
  const canvas = paintCanvas(image.data, image.width, image.height, createCanvas);
  if (!canvas) return { ok: false, error: 'selection_unreadable' };
  return { ok: true, canvas, width: image.width, height: image.height };
}

/** Grayscale plus a capped contrast stretch. This is milder than the document experiment. */
export function mildEnhanceCanvas(source, createCanvas = defaultCreateCanvas) {
  const pixels = readPixels(source);
  if (!pixels) return { ok: false, error: 'selection_unreadable' };
  const data = grayscaleContrast(pixels.data, { gainLimit: MILD_CONTRAST_GAIN });
  const canvas = paintCanvas(data, pixels.width, pixels.height, createCanvas);
  if (!canvas) return { ok: false, error: 'selection_unreadable' };
  return { ok: true, canvas, width: pixels.width, height: pixels.height };
}

/**
 * Simple focus and lighting hints for the selected region, or the whole frame when no region is given.
 * These are warnings, not measurements of word accuracy.
 */
export function assessImageQuality(source, rect = null) {
  const pixels = readPixels(source);
  if (!pixels) return [];
  const region = rect?.usable ? cropPixels(pixels.data, pixels.width, clipRect(rect, pixels.width, pixels.height)) : pixels;
  if (region.width < 8 || region.height < 8) return [];
  const sample = downsampleLuminance(region.data, region.width, region.height);
  const warnings = [];
  if (sample.variance < BLUR_VARIANCE_BELOW) {
    warnings.push({
      code: 'blur',
      message: 'The region looks soft. Hold the camera steadier and fill the selection with the printed words.',
    });
  }
  if (sample.mean < DARK_MEAN_BELOW) {
    warnings.push({
      code: 'dark',
      message: 'The region is dark. More light may help.',
    });
  } else if (sample.mean > BRIGHT_MEAN_ABOVE) {
    warnings.push({
      code: 'bright',
      message: 'The region is very bright. Reduce glare if the words are washed out.',
    });
  }
  if (sample.spread < FLAT_SPREAD_BELOW) {
    warnings.push({
      code: 'flat',
      message: 'The region has little contrast between the text and the background.',
    });
  }
  return warnings;
}

function downsampleLuminance(data, width, height) {
  const step = Math.max(1, Math.floor(Math.max(width, height) / 160));
  const cols = Math.ceil(width / step);
  const rows = Math.ceil(height / step);
  const gray = new Uint8ClampedArray(cols * rows);
  let sum = 0;
  let min = 255;
  let max = 0;
  for (let y = 0; y < rows; y += 1) {
    const sy = Math.min(height - 1, y * step);
    for (let x = 0; x < cols; x += 1) {
      const sx = Math.min(width - 1, x * step);
      const offset = (sy * width + sx) * 4;
      const value = Math.round(data[offset] * 0.299 + data[offset + 1] * 0.587 + data[offset + 2] * 0.114);
      gray[y * cols + x] = value;
      sum += value;
      if (value < min) min = value;
      if (value > max) max = value;
    }
  }
  let variance = 0;
  let count = 0;
  let lapSum = 0;
  let lapSumSq = 0;
  for (let y = 1; y < rows - 1; y += 1) {
    for (let x = 1; x < cols - 1; x += 1) {
      const index = y * cols + x;
      const lap = gray[index] * 4 - gray[index - 1] - gray[index + 1] - gray[index - cols] - gray[index + cols];
      lapSum += lap;
      lapSumSq += lap * lap;
      count += 1;
    }
  }
  if (count > 0) {
    const meanLap = lapSum / count;
    variance = lapSumSq / count - meanLap * meanLap;
  }
  const total = Math.max(1, cols * rows);
  return { mean: sum / total, spread: max - min, variance };
}

function clipRect(rect, width, height) {
  const left = clamp(Math.round(rect.left), 0, width - 1);
  const top = clamp(Math.round(rect.top), 0, height - 1);
  const right = clamp(Math.round(rect.left + rect.width), left + 1, width);
  const bottom = clamp(Math.round(rect.top + rect.height), top + 1, height);
  return { left, top, width: right - left, height: bottom - top };
}

function cropPixels(data, width, bounds) {
  const output = new Uint8ClampedArray(bounds.width * bounds.height * 4);
  for (let y = 0; y < bounds.height; y += 1) {
    const from = ((bounds.top + y) * width + bounds.left) * 4;
    output.set(data.subarray(from, from + bounds.width * 4), y * bounds.width * 4);
  }
  return { data: output, width: bounds.width, height: bounds.height };
}

function readPixels(source) {
  try {
    const context = source?.getContext?.('2d');
    const image = context?.getImageData?.(0, 0, source.width, source.height);
    if (image?.data && image.width === source.width && image.height === source.height) {
      return { data: new Uint8ClampedArray(image.data), width: image.width, height: image.height };
    }
    if (context?.pixels?.data && context.pixels.width === source.width && context.pixels.height === source.height) {
      return { data: new Uint8ClampedArray(context.pixels.data), width: source.width, height: source.height };
    }
    return null;
  } catch {
    return null;
  }
}

function paintCanvas(data, width, height, createCanvas) {
  const canvas = createCanvas?.();
  if (!canvas) return null;
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext?.('2d');
  if (!context) return null;
  if (typeof ImageData === 'function' && context.putImageData) {
    context.putImageData(new ImageData(new Uint8ClampedArray(data), width, height), 0, 0);
    return canvas;
  }
  const pixels = { data: new Uint8ClampedArray(data), width, height };
  context.pixels = pixels;
  if (context.putImageData) context.putImageData(pixels, 0, 0);
  return canvas;
}

function defaultCreateCanvas() {
  if (typeof document !== 'undefined' && typeof document.createElement === 'function') {
    const canvas = document.createElement('canvas');
    const context = canvas.getContext?.('2d');
    if (context?.drawImage || context?.putImageData) return canvas;
  }
  return memoryCanvas();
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
            if (!store.data) return null;
            return { data: store.data, width: store.width, height: store.height };
          },
          get pixels() {
            return store.data ? store : null;
          },
          set pixels(value) {
            store.data = value?.data ?? null;
            store.width = value?.width ?? 0;
            store.height = value?.height ?? 0;
          },
        };
      }
      return this.context;
    },
  };
  return canvas;
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}
