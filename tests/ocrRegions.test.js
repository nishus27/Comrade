import { describe, expect, it } from 'vitest';
import { findTextExtent } from '../src/services/vision/ocrRegions.js';

function image(width, height, painter) {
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

describe('text extent', () => {
  it('returns a padded box around dark marks on a light frame', () => {
    const data = image(80, 60, (x, y) => (x >= 20 && x < 50 && y >= 15 && y < 40 ? [20, 20, 20] : [240, 240, 240]));
    const extent = findTextExtent(data, 80, 60);
    expect(extent.usable).toBe(true);
    expect(extent.left).toBeLessThan(20);
    expect(extent.top).toBeLessThan(15);
    expect(extent.left + extent.width).toBeGreaterThan(50);
    expect(extent.top + extent.height).toBeGreaterThan(40);
  });

  it('rejects a blank frame, a nearly black frame, and a tiny speck', () => {
    expect(findTextExtent(image(80, 60, () => [250, 250, 250]), 80, 60)).toBeNull();
    expect(findTextExtent(image(80, 60, () => [10, 10, 10]), 80, 60)).toBeNull();
    const speck = image(80, 60, (x, y) => (x === 4 && y === 4 ? [0, 0, 0] : [250, 250, 250]));
    expect(findTextExtent(speck, 80, 60)).toBeNull();
  });
});
