# Comrade AI architecture

Phase 1 is a small React application with a stable place for every assistant capability. The UI can be used with a screen reader and a keyboard. Voice recognition, spoken replies, a foreground Hey Comrade phrase check, one local camera stream, local object detection, and voice search for a detected object are implemented. OCR and open-ended scene description still cannot succeed silently: each one returns a not-implemented result.

## Runtime

`src/main.jsx` mounts `App` inside React Strict Mode and installs window error listeners. In a production build it registers the generated service worker. The development server does not register one, so a refresh during development cannot be served from a stale worker.

`App` composes four boundaries:

1. `ErrorBoundary` catches render crashes and shows a reload action.
2. `AppStateProvider` owns language, setup status, accessibility preferences, and permission status.
3. `RouterProvider` maps the URL to a screen and supports the browser Back button.
4. `AnnouncerProvider` exposes one polite live region and one assertive live region.

`AppShell` provides the skip link, brand, primary navigation, and footer. Screen changes move focus to the page `h1`. Changing language does not move focus. Development limits stay in this document and in `PHASE_PLAN.md` rather than in a warning on every screen. Home shows the live assistant state: Idle, Requesting permission, Loading model, Listening, Processing, Speaking, or Error. Listening is shown only while the microphone and recognizer are both active.

## Screens and routing

| Path | Screen | Role |
| --- | --- | --- |
| `/` | Welcome | Explains Comrade and starts setup. After setup is complete, `/` opens Home. |
| `/onboarding` | Setup | Language, how the assistant will work, and optional permissions. |
| `/home` | Home | Assistant status, listening controls, recognized command, last response, language, and setup status. |
| `/settings` | Settings | Language, speech rate, accessibility, permissions, install guidance, and reset. |
| anything else | Not found | Names the problem and links Home. |

Routes are normal links. A plain left click is handled in the page so the screen changes without a full reload. Modified clicks keep the browser’s normal behavior. Unknown paths render an accessible not-found screen.

Setup can be finished without granting the microphone or camera. Reset setup clears only the completion flag and returns to Welcome. Language, speech rate, and accessibility preferences stay as they are.

## State and storage

Preferences live in `src/state/preferences.js` and are stored under `comrade.preferences.v1`.

Saved fields:

- `language`: `en-IN`, `hi-IN`, or `mr-IN`
- `onboardingComplete`
- `speechRate`: 0.7 to 1.4, in steps of 0.1
- `textScale`: `default`, `large`, or `xlarge`
- `reduceMotion`
- `extraContrast`

The first visit reads `prefers-reduced-motion` and `prefers-contrast` for the initial values and does not write storage until the person changes something. After that, the saved choice wins. Unsupported or corrupt values fall back to defaults. If `localStorage` throws, the app keeps working in memory and shows an alert that preferences could not be saved.

Permission state is read from the browser. It is not treated as a saved secret and recordings are never written.

Document settings are applied on the root element: `lang`, `data-text-scale`, `data-reduce-motion`, and `data-contrast`. Text size multiplies the root font size, so browser zoom and the in-app size combine. The viewport does not disable zoom.

## Language

`src/i18n/languages.js` is the only list of supported languages. `LanguageField` is the only language control, used by setup and settings. Dictionaries for the three locales live in `src/i18n/locales/`. A test fails if their keys diverge. Missing keys fall back to English.

The wake phrase `Hey Comrade` stays in English inside translated sentences and is marked `lang="en"`.

## Services

`src/services/createServices.js` builds the service graph. Placeholder methods return:

```js
{
  implemented: false,
  status: 'not_implemented',
  message: 'ModuleName: Not implemented yet.'
}
```

They do not return objects, text, transcripts, or scene descriptions. Voice methods are no longer placeholders; their results are described below.

| Module | Responsibility now | Later responsibility |
| --- | --- | --- |
| `VoiceAssistant` | Runs one microphone session: wake phrase, command, sleep, speech, and foreground pause. | Keeps the same boundary. |
| `SpeechRecognitionAdapter` | Recognizes speech with Vosk in the browser for English and Hindi. Reports Marathi as unsupported. Uses one stream for the phrase check and commands. | Keeps the same boundary. |
| `SpeechSynthesisAdapter` | Speaks with an installed device voice at the saved rate. Refuses a missing Hindi or Marathi voice. | Keeps the same boundary. |
| `WakeWordAdapter` | Names `Hey Comrade` and reports that spotting is a speech-model prototype, not a dedicated wake-word model. It does not open a microphone. | A verified Hey Comrade model can replace the prototype later. |
| `CameraService` | Opens one local camera, switches devices, and captures a still frame. It does not store or upload pictures, and it does not run the detector. | OCR can consume a frame later. |
| `ObjectDetectionService` | Runs EfficientDet-Lite0 locally on frames from `captureFrame()`. Speaks only returned labels, with left, center, or right in the image. | Keeps the same boundary. |
| `ObjectSearchService` | Matches a requested name to a model label and watches the current detections until the target appears, leaves, or the search is cancelled. Position comes from the box center. | Keeps the same boundary. |
| `OCRService` | Reads printed English from one canvas through a local Tesseract worker. Voice is not connected. | On-device text recognition. |
| `SceneUnderstandingService` | Returns no description. | A broader scene description than the object list. |
| `IntentRecognition` | Matches local phrase dictionaries for greeting, help, camera, scene, find, read, repeat, stop, and language. Find starts a search when `ObjectSearchService` is connected. Read says the feature is not available. Describe uses the detector when it is connected. | Can later call OCR. |
| `PermissionService` | Reads permission state without prompting. On an explicit request, asks for one device, stops every track, and stores nothing. | Remains the permission check used before a listening session opens its own microphone stream. |

`PermissionService` and `CameraService` are separate on purpose. Granting permission must not be confused with starting vision. Home reads `VoiceAssistant.getStatus()`. Command listening is shown only in `COMMAND_LISTENING`. Waiting for Hey Comrade is a separate state.

## Voice engine

Speech recognition uses Vosk through `vosk-browser` 0.0.8 (Apache 2.0). The engine runs in a browser worker. Microphone audio is passed to that worker and is not uploaded or stored.

| Language | Model | Recognition |
| --- | --- | --- |
| `en-IN` | `vosk-model-small-en-in-0.4` | Supported. Small Indian English model. |
| `hi-IN` | `vosk-model-small-hi-0.22` | Supported. Small Hindi model, Devanagari text. |
| `mr-IN` | none | Unsupported for commands. No Vosk Marathi model is published. Shruti and IndicConformer were not added because neither was verified with spoken Marathi in this browser. Comrade does not switch a Marathi command to Hindi or English. |

sherpa-onnx was not selected. Its npm package targets Node, and the official browser examples do not provide a verified Hindi or Marathi model for this PWA.

Model loading is separate from the microphone. Start listening asks for permission, releases that check, loads the model if needed, and only then opens the recognition stream. The first load fetches `GET /models/<model>.tar.gz` from this app. `npm run fetch-models` is the developer step that downloads the Alpha Cephei zip files and packs those archives. The running app does not send audio to Alpha Cephei or any speech API.

Spoken replies use the browser `speechSynthesis` API and a voice installed on the device. The saved speech rate is applied. If no Hindi or Marathi voice is installed, the reply stays on screen in that language and is not spoken in English.

Hey Comrade is always recognized with the English model, including when the selected command language is Hindi or Marathi. After that phrase, a supported command language such as Hindi stays loaded for the rest of the conversation. Later commands do not need Hey Comrade. Recognition pauses while a reply is spoken, waits briefly, then resumes the same microphone without building a new recognizer when the mode has not changed. “Goodbye” returns to the English wake phrase and leaves the microphone on. “Stop listening” stops the tracks and does not start them again. “Stop camera” and “Stop searching” do not end the conversation. A hidden tab pauses capture. Leaving Home stops the tracks. openWakeWord was not shipped: its browser ports can run ONNX models, but no verified Hey Comrade model is available, and the published models are other phrases. The app does not listen while the browser is closed or the phone is locked.

This build has not been proven to recognize speech with the network disabled. Offline recognition is true only after the model file is already stored on the device.

## Permissions

`PermissionService` is still the permission check. Home's Start listening button is a second explicit action: it asks for the microphone, then opens one recognition stream. The permission test in setup and settings still stops its tracks immediately and does not start the assistant. A listening session stops its tracks when the user presses Stop listening or leaves Home. Denial and an unsupported browser are shown as text. A missing media API is reported as unsupported.

The Permissions API query, when the browser provides it, can show an existing `granted`, `denied`, or `prompt` state. That query does not turn hardware on.

## Accessibility

The interface uses semantic regions, one `h1` per screen, and heading levels that follow the content. Form groups use `fieldset` and `legend`. Status is written in text inside a description list. Selected radios and checked toggles also change border width, so the state is not carried by color alone.

Controls are native buttons, links, radios, checkboxes, and a range input. Touch targets are at least 56px for primary actions and 48px for navigation. Focus uses a 3px outline. Windows High Contrast mode keeps borders through `forced-colors`. Reduced motion removes animation. Extra contrast switches to black text, a white background, and stronger borders.

The typeface stack is Segoe UI, then Nirmala UI, then Noto Sans, so Latin and Devanagari text can render from fonts commonly installed on Windows.

The visual design is a warm off-white page (`#F6F3EE`), deep navy (`#0B1F3A`), and a soft blue support color. Body text stays dark on those surfaces.

## PWA

`pwa/manifest.js` is the only manifest source. Vite PWA emits it and a Workbox service worker during `npm run build`. The worker precaches the application shell and uses `index.html` as the navigation fallback. Runtime caching is empty: model files are requested by the page when needed and are not precached as offline speech.

`theme_color` is `#0B1F3A`. `background_color` is `#F6F3EE`. `display` is `standalone` and orientation is `any`, so a mounted device is not locked to portrait. Icons are placeholder navy tiles with a cream “C”, including a maskable icon with extra padding. They are not final brand artwork.

The service worker precaches the application shell only. The Vosk model archives in `public/models/` are copied into the build, but they are not in the precache list. The browser requests a model file when that language is loaded.

## Errors

- Render errors are caught by `ErrorBoundary`, logged, and shown with a reload button.
- `window` error and unhandled rejection listeners log unexpected failures.
- Unknown URLs have their own screen.
- Storage failures are visible and do not block the rest of the app.
