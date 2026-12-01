export const DETECTION_INTERVAL_MS = 700;

/**
 * Runs one detection at a time on frames from the existing camera.
 * A hidden tab skips the tick. Stopping the loop clears the current detections.
 */
export function createDetectionLoop({
  camera,
  detector,
  interval = DETECTION_INTERVAL_MS,
  isHidden = () => document.hidden,
  isPaused = () => false,
  schedule = setInterval,
  cancel = clearInterval,
}) {
  let stopped = false;
  let busy = false;

  const tick = async () => {
    if (stopped || busy || isHidden() || isPaused()) return;
    busy = true;
    try {
      const frame = camera.captureFrame?.();
      if (!frame?.ok || !frame.canvas) return;
      await detector.detect(frame.canvas, { width: frame.width, height: frame.height });
    } finally {
      busy = false;
    }
  };

  const handle = schedule(() => {
    tick();
  }, interval);
  tick();

  return () => {
    stopped = true;
    cancel(handle);
    detector.setCameraActive(false);
  };
}
