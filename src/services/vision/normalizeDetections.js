import { imagePosition } from './imagePosition.js';

export const SCORE_THRESHOLD = 0.5;

/** Keeps only named boxes from the model result. A missing name is dropped, not replaced. */
export function normalizeDetections(result, imageWidth, imageHeight) {
  const list = Array.isArray(result?.detections) ? result.detections : [];
  const output = [];
  for (const detection of list) {
    const categories = Array.isArray(detection?.categories) ? detection.categories : [];
    const category = categories.find((item) => typeof item?.categoryName === 'string' && item.categoryName.trim());
    if (!category) continue;
    const score = Number(category.score);
    if (!Number.isFinite(score) || score < SCORE_THRESHOLD) continue;
    const box = detection.boundingBox;
    const position = imagePosition(box, imageWidth);
    if (!position || !Number.isFinite(Number(box?.originY)) || !Number.isFinite(Number(box?.height))) continue;
    output.push({
      label: category.categoryName.trim(),
      score,
      position,
      box: {
        originX: Number(box.originX),
        originY: Number(box.originY),
        width: Number(box.width),
        height: Number(box.height),
      },
    });
  }
  return output;
}
