# Comrade AI phase plan

Phases 1 through 5 are complete. Phase 4 opens one local camera. Phase 5 detects objects in that camera image on this device. It does not read text, find a named object, or describe anything the detector did not return. A feature is offline only when its code and model files actually run on the device.

## Phase 1 — Foundation

Completed:

- React and Vite application shell.
- Welcome, setup, home, settings, and not-found screens.
- English, Hindi, and Marathi dictionaries, with one language control and local persistence.
- Accessibility preferences and screen-reader status.
- Manifest, placeholder icons, and a production service worker for the app shell.
- Permission prompts that wait for a button and do not store media.
- Unit tests for screens, persistence, keyboard access, permissions, services, and the manifest.

## Phase 2 — Local voice engine

Completed, with the limits below:

- `SpeechRecognitionAdapter` uses Vosk in the browser for Indian English (`vosk-model-small-en-in-0.4`) and Hindi (`vosk-model-small-hi-0.22`).
- Marathi recognition is reported as unsupported. It is not replaced with another model.
- `SpeechSynthesisAdapter` speaks with an installed device voice and the saved speech rate. A missing Hindi or Marathi voice is not spoken in English.
- `IntentRecognition` matches English, Hindi, and Marathi phrases. Reading text still says the feature is not available yet.
- `VoiceAssistant` runs Idle, Requesting permission, Loading model, command listening, Processing, Speaking, and Error. Recognition pauses during speech.
- Home has start, stop, repeat, the recognized command, and the last response.

Not claimed:

- Fully offline recognition before the model file has been stored on the device. The first load requests that file from the app.
- Marathi speech recognition.
- Camera, object detection, OCR, and scene description.

## Phase 3 — Foreground Hey Comrade phrase check

Completed as a labelled prototype, with the limits below:

- One Start listening session waits for Hey Comrade, hears a command, speaks, and returns to the phrase check.
- Go to sleep, Wake up, Stop listening, Stop speaking, and Repeat are supported in the active session.
- The check uses the existing Vosk speech model. It is not a separate wake-word model.
- English spotting was checked with a local recording. Hindi and Marathi spotting are not claimed.
- A hidden tab pauses the microphone. Closed browser, locked phone, and background operation are not claimed.

## Phase 4 — Camera

Completed, with the limits below:

- `CameraService` opens one camera with `getUserMedia`, keeps the stream for the Home visit, and stops every track on Stop camera or when Home unmounts.
- A phone-sized touch screen asks for the rear camera with `facingMode: environment`. A computer asks for the user-facing camera. Both requests use `ideal`, and a rejected constraint falls back to any camera.
- Switch camera cycles real `videoinput` devices when more than one is available.
- `captureFrame()` draws the current video frame to a canvas. It does not save or upload that canvas.
- English camera phrases work after Hey Comrade: Start camera, Open camera, Stop camera, Close camera, and Switch camera.
- Hindi phrases are in the Hindi dictionary: कैमरा चालू करो, कैमरा बंद करो, and कैमरा बदलो. They run when the Hindi recognizer emits that text.
- Marathi phrases are matched only when the text is already known. Spoken Marathi is still not recognized, because there is no Marathi model.
- Read still says the feature is not available yet. Describe is implemented in Phase 5. Find is implemented in Phase 6.

Not claimed:

- A tested smartphone rear camera. This development machine is a computer.
- OCR, or scene description beyond the detected objects.
- A picture stored on disk or sent to an external API.

## Phase 5 — Real-time object detection

Completed, with the limits below:

- MediaPipe Tasks Vision runs EfficientDet-Lite0 float16 in the browser. The model and wasm files are loaded from this app.
- The existing camera supplies frames about every 700ms. A tick is skipped while another detection is running or the tab is hidden.
- “Describe my surroundings” speaks the current labels and their left, center, or right place in the image. An empty result says that no recognizable objects were detected.
- Stopping the camera, or leaving Home, stops detection and drops the current result.
- English and Hindi reply text is provided. Object names stay the model’s English `categoryName`. Spoken Marathi recognition is still not available.

Not claimed:

- Physical distance, OCR, or a description of objects the model did not return.
- A background worker. The library’s `detect()` call is synchronous, after a yield to the UI thread.
- Fully offline detection before the `.tflite` and `.wasm` files have been stored by the browser. The service worker does not precache them.
- A smartphone test of the rear camera.

## Phase 6 — Voice-controlled object search

Completed, with the limits below:

- `FIND_OBJECT` uses the existing intent matcher. English examples include “Find my bottle”, “Where is my laptop?”, “Can you see a chair?”, “Find my phone”, and “Look for my bag”. Hindi examples include “मेरी बोतल ढूंढो”, “मेरा लैपटॉप कहाँ है?”, “मेरी कुर्सी खोजो”, and “मेरा फोन ढूंढो”. Marathi phrases match only when the text is already known.
- Spoken names map to EfficientDet-Lite0 labels. “Water bottle” is bottle. “Phone” and “mobile phone” are cell phone. Chair, laptop, and backpack match those labels. “Computer” is not searched as laptop until the user says yes. “Bag” is not mapped, because backpack and handbag are different categories. Anything else is reported as unsupported.
- `ObjectSearchService` reads the current detections. Left, center, and right come from the bounding-box center. The search stays active, speaks when the target appears, speaks when it leaves, and does not repeat on every frame. “Stop searching” or stopping the camera ends it.
- Home shows the requested object, the model label, whether the search is active, the result, and the approximate position. Voice remains the primary control.

Not claimed:

- OCR, physical distance, or a category the model did not return.
- Spoken Marathi find commands. There is still no Marathi recognition model.
- A detection-accuracy percentage for objects that were not placed in front of this computer’s camera.

## Phase 6.5 — Continuous conversation

Completed, with the limits below:

- The first Hey Comrade starts a conversation. Later commands are heard without repeating the phrase.
- The welcome is spoken once for that Home visit, after the user starts listening. The screen shows the same welcome as soon as Home opens.
- After 45 seconds of silence, Comrade asks once, “I'm still here. What would you like me to do?” Settings can turn that reminder off.
- “Goodbye” returns to the wake phrase. “Stop listening” stops the microphone and does not start it again. Camera and object search stop on their own.
- One microphone stream stays open. Recognition pauses during speech, then resumes after a short delay. Comrade’s own reply is not treated as a command.

Not claimed:

- Listening while the browser is closed, the phone is locked, or this tab is hidden.
- Spoken Marathi commands.
- A dedicated wake-word model.

## Not started

- A dedicated Hey Comrade wake-word model.
- On-device OCR and open-ended scene description.

Reading text still tells the user the feature is not available yet. It must not be simulated.

## Still not in the app

- A dedicated wake-word model for “Hey Comrade”
- OCR and scene description beyond the detected object list
- Proof that recognition or detection works with no network connection
- Final application icon artwork
