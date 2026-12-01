import { IntentRecognition } from './intent/IntentRecognition.js';
import { PermissionService } from './permissions/PermissionService.js';
import { SpeechRecognitionAdapter } from './voice/SpeechRecognitionAdapter.js';
import { SpeechSynthesisAdapter } from './voice/SpeechSynthesisAdapter.js';
import { VoiceAssistant } from './voice/VoiceAssistant.js';
import { WakeWordAdapter } from './voice/WakeWordAdapter.js';
import { CameraService } from './vision/CameraService.js';
import { ObjectDetectionService } from './vision/ObjectDetectionService.js';
import { ObjectSearchService } from './vision/ObjectSearchService.js';
import { OCRService } from './vision/OCRService.js';
import { SceneUnderstandingService } from './vision/SceneUnderstandingService.js';

/** Builds the service graph. Printed English reading uses the local OCR worker. Scene description stays inactive. */
export function createServices(overrides = {}) {
  const permissions = overrides.permissions ?? new PermissionService();
  const speechRecognition = overrides.speechRecognition ?? new SpeechRecognitionAdapter();
  const speechSynthesis = overrides.speechSynthesis ?? new SpeechSynthesisAdapter();
  const intentRecognition = overrides.intentRecognition ?? new IntentRecognition();
  const wakeWord = overrides.wakeWord ?? new WakeWordAdapter();
  const camera = overrides.camera ?? new CameraService();
  const objectDetection = overrides.objectDetection ?? new ObjectDetectionService();
  const objectSearch =
    overrides.objectSearch ??
    new ObjectSearchService({
      detector: objectDetection,
      camera,
      language: overrides.language,
    });
  const ocr = overrides.ocr ?? new OCRService();
  const voiceAssistant =
    overrides.voiceAssistant ??
    new VoiceAssistant({
      recognition: speechRecognition,
      synthesis: speechSynthesis,
      intent: intentRecognition,
      permissions,
      wakeWord,
      camera,
      objectDetection,
      objectSearch,
      ocr,
      onLanguageChange: overrides.onLanguageChange,
      getSpeechRate: overrides.getSpeechRate,
      language: overrides.language,
    });

  return {
    voiceAssistant,
    speechRecognition,
    speechSynthesis,
    wakeWord,
    camera,
    objectDetection,
    objectSearch,
    ocr,
    sceneUnderstanding: overrides.sceneUnderstanding ?? new SceneUnderstandingService(),
    intentRecognition,
    permissions,
  };
}
