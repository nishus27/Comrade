# Comrade AI

Comrade AI is a local-first, voice-first visual assistance app for blind and visually impaired people. Phase 1 is the accessible app shell. Phase 2 adds on-device speech recognition, spoken replies, and command understanding. Phase 3 adds a foreground “Hey Comrade” phrase check on that same speech model. Phase 4 opens one camera. Phase 5 detects objects in that camera image on this device.

The assistant waits for Hey Comrade, then keeps listening for later commands without that phrase. It speaks a reply when this device has a matching voice. There is no separate wake-word model. It does not listen when the browser is closed, the phone is locked, or the tab is hidden. With the camera on, “Describe my surroundings” speaks the objects the local detector actually returned, with left, center, or right in the image. “Find my bottle” keeps watching those detections for one requested category. It does not read text or estimate distance. Pictures are not saved or uploaded. Spoken Marathi commands are not recognized.

## Run the app

```bash
npm install
npm run fetch-models
npm run dev
```

Open http://localhost:5173/. The first visit starts on Welcome. `fetch-models` downloads the English and Hindi Vosk archives into `public/models/`. Without those files, Start listening reports that the model file is missing.

| Script | What it does |
| --- | --- |
| `npm run dev` | Starts the Vite development server. The service worker is off in development. |
| `npm run fetch-models` | Downloads the Apache 2.0 Vosk English and Hindi models and packs them for the browser. |
| `npm run fetch-detection-model` | Checks the EfficientDet-Lite0 file and copies the MediaPipe wasm runtime into `public/`. |
| `npm test` | Runs the Vitest suite once. |
| `npm run build` | Builds the production app and generates the service worker. |
| `npm run preview` | Serves the production build. Use this to try installation. |

The app is a single-page application. Open it through the dev server or `npm run preview`. Opening `dist/index.html` as a file will not route correctly.

## Try the voice engine

1. Open Home and press **Start listening** once. Allow the microphone. This is separate from the permission test in setup.
2. Wait until the status says **Waiting for wake phrase** and **Microphone on**.
3. Say “Hey Comrade”. Comrade greets you once, then the status says **Listening for command** and **Conversation active**.
4. Say the next command without repeating Hey Comrade. “Help me”, “Start camera”, and “Find my bottle” stay in that conversation. “Goodbye” returns to the wake phrase. “Stop listening” turns the microphone off. “Go to sleep” also leaves the conversation; “Wake up” waits for Hey Comrade again.
5. Say “Wake up” while it is sleeping. Say “Stop listening”, or leave Home, to turn the microphone off.
6. Hey Comrade always uses the English model. After it is heard, Hindi commands keep using the Hindi model until the conversation ends.
7. Marathi can be selected for the screen and for replies. Start listening still waits for Hey Comrade in English and says that spoken Marathi commands are not recognized. Hindi or English is not used in their place.

Press **Stop listening** to turn the microphone off. Press **Stop speaking** while a reply is playing. Press **Repeat response** to hear the last reply again. Speech rate in Settings changes the next reply.

## Try the camera

1. On Home, press **Start camera** and allow the camera. This is separate from Check camera access, which turns the camera off immediately.
2. The preview shows the live picture and says **Camera on**. It plays no sound.
3. Press **Stop camera**, say “Stop camera” after Hey Comrade, or leave Home. Every camera track stops.
4. After Hey Comrade, “Start camera”, “Open camera”, and “Switch camera” use the same camera session. The microphone can stay on at the same time.
5. Hindi can use कैमरा चालू करो, कैमरा बंद करो, and कैमरा बदलो when the Hindi model emits that text. Spoken Marathi camera commands are not recognized.
6. On a phone, use a secure page address. Phone browsers block the camera on ordinary `http://` links that are not localhost. A narrow touch screen asks for the rear camera. Switch camera appears only when the phone exposes more than one camera.

## Try object detection

1. Start the camera. The status under Detected objects says the model is loading, then that detection is running. The first load requests `/models/efficientdet_lite0.tflite` and `/mediapipe/wasm/` from this app. Those requests are not camera frames.
2. The list shows the model’s object name, Left, Center, or Right, and a confidence percentage. Boxes on the preview use the same image coordinates. The list is the accessible result.
3. Say “Hey Comrade”, then “Describe my surroundings”. Comrade speaks only the current detections. If the list is empty, it says that no recognizable objects were detected.
4. Stop the camera or leave Home. Detection stops, and the spoken description no longer uses the previous scene.
5. Hindi replies use Hindi sentence text and keep the model’s English object names. Spoken Marathi recognition is still unavailable.
6. “Read this text” still says the feature is not available yet.

## Try object search

1. Start the camera and wait until object detection is running.
2. Say “Hey Comrade”, then “Find my bottle”, “Where is my laptop?”, “Can you see a chair?”, or “Find my phone”. Hindi can use “मेरी बोतल ढूंढो”, “मेरा लैपटॉप कहाँ है”, “मेरी कुर्सी खोजो”, or “मेरा फोन ढूंढो” when the Hindi recognizer emits that text.
3. Comrade maps the name to an EfficientDet-Lite0 label. “Water bottle” is bottle. “Phone” is cell phone. “Computer” asks for a yes before it looks for a laptop. A name the model does not have, including “bag”, gets “I cannot currently identify that object.” Say “backpack” for a backpack.
4. If the label is in view, Comrade says which side of the image it is on. If it is not, Comrade says it cannot find it and keeps watching. It speaks again when the object appears, and once when it leaves. It does not repeat on every frame.
5. Say “Stop searching”, or stop the camera, to end the search. The Object search section shows the request, the model label, whether the search is active, the result, and the position. Those positions are not a distance.
6. Spoken Marathi find commands are not recognized.

The model is EfficientDet-Lite0 float16, 7,254,339 bytes, Apache 2.0. Its 80 labels are listed in `public/models/OBJECT_DETECTION.md`. A hidden tab skips detection ticks. Inference itself runs on the main thread after a short yield. It is not a worker.

## Dependencies

Runtime:

- `react` 19.3.1
- `react-dom` 19.3.1
- `vosk-browser` 0.0.8
- `@mediapipe/tasks-vision` 0.10.21

Development:

- `vite` 7.3.8
- `@vitejs/plugin-react` 5.2.0
- `vite-plugin-pwa` 1.3.0
- `vitest` 4.1.12
- `jsdom` 27.4.0
- `@testing-library/react` 16.3.3
- `@testing-library/jest-dom` 6.9.1
- `@testing-library/user-event` 14.6.13

Tesseract.js, sherpa-onnx, and cloud speech or vision APIs are not installed. The browser `SpeechRecognition` API is not used.

## Folder structure

```text
Comrade/
├── index.html
├── package.json
├── vite.config.js
├── ARCHITECTURE.md
├── PHASE_PLAN.md
├── README.md
├── scripts/fetch-recognition-models.mjs
├── pwa/manifest.js
├── public/
│   ├── favicon.svg
│   ├── icons/
│   └── models/
├── src/
└── tests/
```

`ARCHITECTURE.md` explains each module. `PHASE_PLAN.md` lists what is finished and what has not been started.

## Speech support

| Language | Offline recognition | Spoken reply |
| --- | --- | --- |
| English (`en-IN`) | Vosk small Indian English model | Any installed English voice. The voice name is shown. |
| Hindi (`hi-IN`) | Vosk small Hindi model | Only an installed Hindi voice. Otherwise the Hindi text stays on screen. |
| Marathi (`mr-IN`) | Not available. No model is loaded in its place. | Only an installed Marathi voice. |

The first listening session for English or Hindi requests `/models/vosk-model-small-en-in-0.4.tar.gz` or `/models/vosk-model-small-hi-0.22.tar.gz` from this app. That request is the model file, not microphone audio. Recognition has not been verified with the network disconnected, so this version does not claim fully offline operation until that file is already on the device.

## PWA limits

The production build emits `dist/manifest.webmanifest` and `dist/sw.js`. The worker precaches the HTML, CSS, JavaScript, and icons. It does not precache the speech models, the object detection `.tflite` file, or the MediaPipe `.wasm` files. Installation does not by itself make text reading work, and the first detection still has to fetch its model files from the app.

## Tests

`npm test` runs the screen, language, permission, intent, voice-state, synthesis, and manifest tests.
