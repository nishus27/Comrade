import { SCORE_THRESHOLD } from './normalizeDetections.js';

const WASM_PATH = '/mediapipe/wasm';
const MODEL_PATH = '/models/efficientdet_lite0.tflite';
const MAX_RESULTS = 8;

/**
 * Loads MediaPipe Tasks Vision from this app and runs EfficientDet-Lite0.
 * The library's detect() call is synchronous. The caller yields before invoking it.
 * Camera frames are not uploaded. The model and wasm files are requested from this origin.
 */
export async function createMediaPipeDetector() {
  if (typeof WebAssembly === 'undefined') {
    const error = new Error('WebAssembly is not available.');
    error.code = 'unsupported_browser';
    throw error;
  }

  const vision = await import('@mediapipe/tasks-vision');
  const fileset = await vision.FilesetResolver.forVisionTasks(WASM_PATH);
  const shared = {
    runningMode: 'IMAGE',
    scoreThreshold: SCORE_THRESHOLD,
    maxResults: MAX_RESULTS,
  };

  try {
    const detector = await vision.ObjectDetector.createFromOptions(fileset, {
      ...shared,
      baseOptions: { modelAssetPath: MODEL_PATH, delegate: 'GPU' },
    });
    return wrap(detector, 'GPU');
  } catch {
    const detector = await vision.ObjectDetector.createFromOptions(fileset, {
      ...shared,
      baseOptions: { modelAssetPath: MODEL_PATH, delegate: 'CPU' },
    });
    return wrap(detector, 'CPU');
  }
}

function wrap(detector, delegate) {
  return {
    delegate,
    detect(image) {
      return detector.detect(image);
    },
    close() {
      detector.close?.();
    },
  };
}
