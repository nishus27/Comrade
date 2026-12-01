import { useEffect, useRef } from 'react';
import { useAnnounce } from '../a11y/Announcer.jsx';
import { useI18n } from '../i18n/useI18n.js';
import { DETECTION_MODEL } from '../services/vision/modelCard.js';

function statusKey(detection) {
  if (!detection?.cameraActive) return 'off';
  if (detection.modelStatus === 'unsupported') return 'unsupported';
  if (detection.modelStatus === 'error') return 'failed';
  if (detection.modelStatus === 'ready') return 'ready';
  return 'loading';
}

export function DetectionPanel({ detection }) {
  const { t } = useI18n();
  const announce = useAnnounce();
  const previous = useRef(null);
  const key = statusKey(detection);
  const detections = detection?.detections ?? [];

  useEffect(() => {
    if (previous.current === null) {
      previous.current = key;
      return;
    }
    if (previous.current === key) return;
    previous.current = key;
    if (key === 'loading') announce(t('announce.detectionLoading'), {});
    else if (key === 'ready') announce(t('announce.detectionReady'), {});
    else if (key === 'failed') announce(t('announce.detectionFailed'), { priority: 'assertive' });
    else if (key === 'unsupported') announce(t('announce.detectionUnsupported'), { priority: 'assertive' });
  }, [announce, key, t]);

  const statusText =
    key === 'off'
      ? t('detection.off')
      : key === 'loading'
        ? t('detection.loading')
        : key === 'unsupported'
          ? t('detection.unsupported')
          : key === 'failed'
            ? t(detection?.error?.code === 'model_load_failed' ? 'detection.modelFailed' : 'detection.failed')
            : detection?.delegate
              ? t('detection.running', { delegate: detection.delegate })
              : t('detection.ready');

  return (
    <section className="detection-panel" aria-labelledby="detection-title" data-detection-status={key}>
      <h2 id="detection-title">{t('detection.title')}</h2>
      <p className="detection-status">{statusText}</p>
      <p>{t('detection.note')}</p>
      <p>
        {t('detection.model', { name: DETECTION_MODEL.name })}
      </p>
      {key === 'ready' && detections.length === 0 ? <p>{t('detection.empty')}</p> : null}
      {detections.length ? (
        <ul className="detection-list" aria-label={t('detection.listLabel')}>
          {detections.map((item, index) => (
            <li key={`${item.label}-${item.position}-${index}`}>
              <span lang="en">{item.label}</span>
              <span>{t(`detection.position.${item.position}`)}</span>
              <span>{t('detection.confidence', { value: Math.round(item.score * 100) })}</span>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
