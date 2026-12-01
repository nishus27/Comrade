/** English OCR files served by this app. Runtime code must not point these at a CDN. */
export const OCR_LANGUAGE = 'eng';
export const OCR_MAX_EDGE = 1280;
export const OCR_LOW_CONFIDENCE_BELOW = 70;
export const OCR_CACHE_NAME = 'comrade-ocr-v1';
export const OCR_CACHE_PREFIX = 'comrade-ocr-';

export const OCR_ASSETS = Object.freeze([
  Object.freeze({
    file: 'worker.min.js',
    path: '/ocr/worker.min.js',
    role: 'worker',
  }),
  Object.freeze({
    file: 'tesseract-core-simd-lstm.wasm.js',
    path: '/ocr/tesseract-core-simd-lstm.wasm.js',
    role: 'core',
  }),
  Object.freeze({
    file: 'eng.traineddata.gz',
    path: '/ocr/eng.traineddata.gz',
    role: 'language',
  }),
]);

export function ocrWorkerOptions() {
  return {
    workerPath: '/ocr/worker.min.js',
    corePath: '/ocr/tesseract-core-simd-lstm.wasm.js',
    langPath: '/ocr',
    workerBlobURL: false,
    cacheMethod: 'none',
    gzip: true,
    legacyCore: false,
    legacyLang: false,
  };
}
