# Speech models

These archives are the Apache 2.0 Vosk models published by Alpha Cephei. They are loaded in the browser by `vosk-browser` and are not sent to a recognition service.

| File | Model | Language |
| --- | --- | --- |
| `vosk-model-small-en-in-0.4.tar.gz` | vosk-model-small-en-in-0.4 | Indian English |
| `vosk-model-small-hi-0.22.tar.gz` | vosk-model-small-hi-0.22 | Hindi |

There is no Marathi model in this folder. Comrade does not substitute another language for Marathi.

The first time the app loads a model, the browser requests that file from this app (`GET /models/...`). That request is not microphone audio. `npm run fetch-models` downloads the original zip files, checks their SHA-256, and packs these archives.

Object detection uses `efficientdet_lite0.tflite` in this same folder. See `OBJECT_DETECTION.md` for its source, size, hash, license, and labels.
