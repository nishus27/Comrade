# English OCR assets

These files are fetched by `npm run fetch-ocr-assets` and served from this origin at `/ocr/`.
The running app does not use a CDN fallback. The worker does not upload images or extracted text.

| File | Bytes | Version | SHA-256 | Origin | Notes |
| --- | ---: | --- | --- | --- | --- |
| `worker.min.js` | 123724 | tesseract.js 5.1.1 | `aca1229639fc9907d86f96e825955a2b7c5716d17f3bc3acd71f9c7ab66181fc` | https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/worker.min.js | Browser worker script. The app loads it from /ocr/worker.min.js. |
| `tesseract-core-simd-lstm.wasm.js` | 3938657 | tesseract.js-core 5.1.1 | `ce20eda9533cbed1e6c2b4276fbae1e0adc61b6754b5513084be601787b457cf` | https://cdn.jsdelivr.net/npm/tesseract.js-core@5.1.1/tesseract-core-simd-lstm.wasm.js | LSTM-only WASM core with SIMD. The WebAssembly binary is embedded in this JavaScript file. Non-SIMD browsers are not supported in this step. |
| `eng.traineddata.gz` | 2952873 | @tesseract.js-data/eng 4.0.0_best_int | `45b4cb346724ac1774f1c36f42f182b887bcdb28ebe63e6fff90ac41f3fcff91` | https://cdn.jsdelivr.net/npm/@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz | English integer LSTM trained data. Hindi and Marathi data are not included. |

The service worker may keep these three files in the explicit cache `comrade-ocr-v1` after they have been fetched once.
That cache is separate from the app-shell precache, which ignores `public/ocr`.
Offline OCR is ready only after `verifyOcrAssetsCached()` reports every file present.
A normal browser HTTP cache is not treated as that proof.
