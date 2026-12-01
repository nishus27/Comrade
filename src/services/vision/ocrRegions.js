/**
 * Estimates where dark printed marks sit on a light frame.
 * A missing or oversized result means the caller must read the full frame.
 */

const DARK_MARK = 105;
const MIN_MARK_AREA = 0.015;
const MAX_MARK_AREA = 0.72;

export function findTextExtent(data, width, height) {
  if (!data || width < 16 || height < 16) return null;
  const step = Math.max(1, Math.floor(Math.max(width, height) / 160));
  const cols = Math.ceil(width / step);
  const rows = Math.ceil(height / step);
  let minX = cols;
  let minY = rows;
  let maxX = -1;
  let maxY = -1;
  let count = 0;

  for (let y = 0; y < rows; y += 1) {
    const sy = Math.min(height - 1, y * step);
    for (let x = 0; x < cols; x += 1) {
      const sx = Math.min(width - 1, x * step);
      const offset = (sy * width + sx) * 4;
      const value = Math.round(data[offset] * 0.299 + data[offset + 1] * 0.587 + data[offset + 2] * 0.114);
      if (value > DARK_MARK) continue;
      count += 1;
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
    }
  }

  if (!count) return null;
  const area = count / (cols * rows);
  const boxWidth = (maxX - minX + 1) * step;
  const boxHeight = (maxY - minY + 1) * step;
  if (area < MIN_MARK_AREA || area > MAX_MARK_AREA || boxWidth < 16 || boxHeight < 16) return null;

  const padX = Math.max(step, Math.round(width * 0.02));
  const padY = Math.max(step, Math.round(height * 0.02));
  const left = clamp(minX * step - padX, 0, width - 2);
  const top = clamp(minY * step - padY, 0, height - 2);
  const right = clamp((maxX + 1) * step + padX, left + 2, width);
  const bottom = clamp((maxY + 1) * step + padY, top + 2, height);
  return { left, top, width: right - left, height: bottom - top, usable: true };
}

export function readFramePixels(source) {
  try {
    const context = source?.getContext?.('2d');
    const image = context?.getImageData?.(0, 0, source.width, source.height);
    if (!image?.data || image.width !== source.width || image.height !== source.height) return null;
    return { data: image.data, width: image.width, height: image.height };
  } catch {
    return null;
  }
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}
