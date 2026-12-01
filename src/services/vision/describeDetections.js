import { assistantResponse } from '../intent/responses.js';

const POSITION_KEYS = Object.freeze({
  left: 'positionLeft',
  center: 'positionCenter',
  right: 'positionRight',
});

const SPOKEN_LIMIT = 5;

function fill(language, key, vars) {
  return assistantResponse(language, key).replace(/\{(\w+)\}/g, (_match, name) => {
    const value = vars[name];
    return value === undefined || value === null ? '' : String(value);
  });
}

function joinPhrases(language, phrases) {
  if (phrases.length <= 1) return phrases[0] ?? '';
  const conjunction = language === 'hi-IN' ? ' और ' : language === 'mr-IN' ? ' आणि ' : ' and ';
  if (phrases.length === 2) return phrases.join(conjunction);
  const comma = language === 'en-IN' ? ',' : '';
  return `${phrases.slice(0, -1).join(', ')}${comma}${conjunction}${phrases.at(-1)}`;
}

/**
 * Speaks only objects the detector returned. Object names stay the model's categoryName.
 * Position words are left, center, or right in the image. They are not a physical distance.
 */
export function describeScene({ language, cameraActive, modelStatus, errorCode, detections }) {
  if (!cameraActive) return assistantResponse(language, 'detectionCameraOff');
  if (modelStatus === 'unsupported') return assistantResponse(language, 'detectionUnsupported');
  if (modelStatus === 'error') {
    return assistantResponse(language, errorCode === 'model_load_failed' ? 'detectionModelFailed' : 'detectionFailed');
  }
  if (modelStatus !== 'ready') return assistantResponse(language, 'detectionModelLoading');

  const items = (detections ?? []).filter(
    (item) => typeof item?.label === 'string' && item.label && POSITION_KEYS[item.position],
  );
  if (!items.length) return assistantResponse(language, 'nothingDetected');

  const shown = items.slice(0, SPOKEN_LIMIT);
  const sentence =
    shown.length === 1
      ? fill(language, 'seeOne', {
          label: shown[0].label,
          position: assistantResponse(language, POSITION_KEYS[shown[0].position]),
        })
      : fill(language, 'seeMany', {
          list: joinPhrases(
            language,
            shown.map((item) =>
              fill(language, 'objectPhrase', {
                label: item.label,
                position: assistantResponse(language, POSITION_KEYS[item.position]),
              }),
            ),
          ),
        });

  const extra = items.length - shown.length;
  if (!extra) return sentence;
  return `${sentence} ${fill(language, 'moreObjects', { count: extra })}`;
}
