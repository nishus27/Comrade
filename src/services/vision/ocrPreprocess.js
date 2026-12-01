/** In-memory copies of one camera frame. The source canvas is not changed. */

const PAPER_MIN_VALUE = 165;
const PAPER_MAX_SATURATION = 0.28;
const PAPER_MIN_AREA = 0.06;
const PAPER_MAX_AREA = 0.9;
const CONTRAST_GAIN_LIMIT = 2.2;

export function buildOcrVariants(source, options = {}) {
  const createCanvas = options.createCanvas ?? defaultCreateCanvas;
  const include = options.ids ?? null;
  const selected = (variant) => !include || include.includes(variant.id);
  const pixels = readPixels(source);
  const variants = [
    {
      id: 'original',
      label: 'A. Original',
      canvas: source,
      width: source.width,
      height: source.height,
      skipped: false,
      reason: '',
    },
  ];

  if (!pixels) {
    const reason = 'This frame could not be copied for preprocessing.';
    return variants.concat(skippedVariants(reason)).filter(selected);
  }

  const wantsCrop = selected({ id: 'crop' }) || selected({ id: 'crop-2x' });
  if (wantsCrop) {
    const bounds = findPaperBounds(pixels.data, pixels.width, pixels.height);
    if (!bounds) {
      variants.push(
        skipped('crop', 'B. Document crop', 'No distinct paper region was found in this frame.'),
        skipped('crop-2x', 'C. Cropped and enlarged 2x', 'No distinct paper region was found in this frame.'),
      );
    } else {
      const cropped = cropPixels(pixels.data, pixels.width, bounds);
      variants.push(ready('crop', 'B. Document crop', cropped, createCanvas));
      if (selected({ id: 'crop-2x' })) {
        variants.push(ready('crop-2x', 'C. Cropped and enlarged 2x', scalePixels(cropped, 2), createCanvas));
      }
    }
  }

  if (selected({ id: 'gray' }) || selected({ id: 'gray-2x' })) {
    const gray = grayscaleContrast(pixels.data);
    const grayImage = { data: gray, width: pixels.width, height: pixels.height };
    if (selected({ id: 'gray' })) variants.push(ready('gray', 'D. Grayscale and contrast', grayImage, createCanvas));
    if (selected({ id: 'gray-2x' })) {
      variants.push(ready('gray-2x', 'E. Grayscale, contrast, and 2x', scalePixels(grayImage, 2), createCanvas));
    }
  }
  return variants.filter(selected);
}

export function findPaperBounds(data, width, height) {
  if (!data || width < 8 || height < 8) return null;
  const step = Math.max(1, Math.floor(Math.max(width, height) / 160));
  const cols = Math.ceil(width / step);
  const rows = Math.ceil(height / step);
  const mask = new Uint8Array(cols * rows);
  for (let y = 0; y < rows; y += 1) {
    const sy = Math.min(height - 1, y * step);
    for (let x = 0; x < cols; x += 1) {
      const sx = Math.min(width - 1, x * step);
      if (isPaperPixel(data, (sy * width + sx) * 4)) mask[y * cols + x] = 1;
    }
  }

  const seen = new Uint8Array(mask.length);
  const stack = [];
  let best = null;
  for (let index = 0; index < mask.length; index += 1) {
    if (!mask[index] || seen[index]) continue;
    let minX = cols;
    let minY = rows;
    let maxX = 0;
    let maxY = 0;
    let count = 0;
    stack.push(index);
    seen[index] = 1;
    while (stack.length) {
      const current = stack.pop();
      const x = current % cols;
      const y = (current - x) / cols;
      count += 1;
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
      if (x > 0) visit(current - 1);
      if (x + 1 < cols) visit(current + 1);
      if (y > 0) visit(current - cols);
      if (y + 1 < rows) visit(current + cols);
    }
    if (!best || count > best.count) best = { minX, minY, maxX, maxY, count };
  }

  function visit(next) {
    if (!mask[next] || seen[next]) return;
    seen[next] = 1;
    stack.push(next);
  }

  if (!best) return null;
  const sampleArea = best.count / (cols * rows);
  const boxWidth = best.maxX - best.minX + 1;
  const boxHeight = best.maxY - best.minY + 1;
  if (sampleArea < PAPER_MIN_AREA || sampleArea > PAPER_MAX_AREA || boxWidth < 8 || boxHeight < 8) return null;

  const padX = Math.round(step);
  const padY = Math.round(step);
  const left = clamp(best.minX * step - padX, 0, width - 2);
  const top = clamp(best.minY * step - padY, 0, height - 2);
  const right = clamp((best.maxX + 1) * step + padX, left + 2, width);
  const bottom = clamp((best.maxY + 1) * step + padY, top + 2, height);
  return { left, top, width: right - left, height: bottom - top };
}

export function grayscaleContrast(data, options = {}) {
  const gainLimit = options.gainLimit ?? CONTRAST_GAIN_LIMIT;
  const count = data.length / 4;
  const gray = new Uint16Array(count);
  const histogram = new Uint32Array(256);
  for (let index = 0; index < count; index += 1) {
    const offset = index * 4;
    const value = Math.round(data[offset] * 0.299 + data[offset + 1] * 0.587 + data[offset + 2] * 0.114);
    gray[index] = value;
    histogram[value] += 1;
  }
  const low = percentile(histogram, count, 0.02);
  const high = percentileFromTop(histogram, count, 0.98);
  const span = Math.max(1, high - low);
  const gain = Math.min(gainLimit, 255 / span);
  const output = new Uint8ClampedArray(data.length);
  for (let index = 0; index < count; index += 1) {
    const value = clamp(Math.round((gray[index] - low) * gain), 0, 255);
    const offset = index * 4;
    output[offset] = value;
    output[offset + 1] = value;
    output[offset + 2] = value;
    output[offset + 3] = 255;
  }
  return output;
}

export function scalePixels(image, factor) {
  const width = Math.max(1, Math.round(image.width * factor));
  const height = Math.max(1, Math.round(image.height * factor));
  const output = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    const sourceY = Math.min(image.height - 1, Math.floor(y / factor));
    for (let x = 0; x < width; x += 1) {
      const sourceX = Math.min(image.width - 1, Math.floor(x / factor));
      const from = (sourceY * image.width + sourceX) * 4;
      const to = (y * width + x) * 4;
      output[to] = image.data[from];
      output[to + 1] = image.data[from + 1];
      output[to + 2] = image.data[from + 2];
      output[to + 3] = image.data[from + 3];
    }
  }
  return { data: output, width, height };
}

function ready(id, label, image, createCanvas) {
  const canvas = canvasFromPixels(image.data, image.width, image.height, createCanvas);
  if (!canvas) {
    return skipped(id, label, 'The preprocessed frame could not be prepared.');
  }
  return { id, label, canvas, width: image.width, height: image.height, skipped: false, reason: '' };
}

function skipped(id, label, reason) {
  return { id, label, canvas: null, width: 0, height: 0, skipped: true, reason };
}

function skippedVariants(reason) {
  return [
    skipped('crop', 'B. Document crop', reason),
    skipped('crop-2x', 'C. Cropped and enlarged 2x', reason),
    skipped('gray', 'D. Grayscale and contrast', reason),
    skipped('gray-2x', 'E. Grayscale, contrast, and 2x', reason),
  ];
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
    if (!image?.data || image.width !== source.width || image.height !== source.height) return null;
    return { data: new Uint8ClampedArray(image.data), width: image.width, height: image.height };
  } catch {
    return null;
  }
}

function canvasFromPixels(data, width, height, createCanvas) {
  const canvas = createCanvas?.();
  if (!canvas) return null;
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext?.('2d');
  if (typeof ImageData === 'function' && context?.putImageData) {
    context.putImageData(new ImageData(new Uint8ClampedArray(data), width, height), 0, 0);
    return canvas;
  }
  if (context) {
    context.pixels = { data, width, height };
    return canvas;
  }
  return null;
}

function isPaperPixel(data, offset) {
  const red = data[offset];
  const green = data[offset + 1];
  const blue = data[offset + 2];
  const max = Math.max(red, green, blue);
  const min = Math.min(red, green, blue);
  const saturation = max === 0 ? 0 : (max - min) / max;
  return max >= PAPER_MIN_VALUE && saturation <= PAPER_MAX_SATURATION;
}

function percentile(histogram, total, ratio) {
  const target = Math.max(1, Math.floor(total * ratio));
  let seen = 0;
  for (let value = 0; value < 256; value += 1) {
    seen += histogram[value];
    if (seen >= target) return value;
  }
  return 0;
}

function percentileFromTop(histogram, total, ratio) {
  const target = Math.max(1, Math.ceil(total * ratio));
  let seen = 0;
  for (let value = 0; value < 256; value += 1) {
    seen += histogram[value];
    if (seen >= target) return value;
  }
  return 255;
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function defaultCreateCanvas() {
  if (typeof document !== 'undefined' && typeof document.createElement === 'function') {
    return document.createElement('canvas');
  }
  return null;
}
