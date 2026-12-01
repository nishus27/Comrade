/** Left, center, or right from the box center compared with the image width. This is not a distance. */
export function imagePosition(box, imageWidth) {
  const width = Number(imageWidth);
  const originX = Number(box?.originX);
  const boxWidth = Number(box?.width);
  if (!Number.isFinite(width) || width <= 0 || !Number.isFinite(originX) || !Number.isFinite(boxWidth)) {
    return null;
  }
  const ratio = (originX + boxWidth / 2) / width;
  if (ratio < 1 / 3) return 'left';
  if (ratio > 2 / 3) return 'right';
  return 'center';
}
