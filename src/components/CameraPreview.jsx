import { useEffect, useRef, useState } from 'react';
import { useAnnounce } from '../a11y/Announcer.jsx';
import { useI18n } from '../i18n/useI18n.js';
import { Button } from './Button.jsx';

export function CameraPreview({ status, start, stop, switchCamera, attachVideo, detachVideo, detection }) {
  const { t, language } = useI18n();
  const announce = useAnnounce();
  const videoRef = useRef(null);
  const announced = useRef(null);
  const [notice, setNotice] = useState(null);
  const active = Boolean(status?.active);

  useEffect(() => {
    const video = videoRef.current;
    attachVideo(video);
    return () => detachVideo(video);
  }, [active, attachVideo, detachVideo]);

  useEffect(() => {
    if (announced.current === null) {
      announced.current = active;
      return;
    }
    if (announced.current === active) return;
    announced.current = active;
    setNotice(null);
    announce(active ? t('announce.cameraOn') : t('announce.cameraOff'), { priority: 'assertive' });
  }, [active, announce, t]);

  async function onSwitch() {
    const result = await switchCamera();
    if (result?.ok) {
      setNotice(null);
      announce(t('announce.cameraSwitched'));
      return;
    }
    const code = result?.error?.code;
    if (!code) return;
    setNotice(code);
    announce(t(`camera.error.${code}`), { priority: 'assertive' });
  }

  const facing = status?.facingMode === 'environment' || status?.facingMode === 'user' ? status.facingMode : null;
  const errorCode = notice || (!active ? status?.error?.code : null);
  const imageWidth = detection?.imageWidth ?? 0;
  const imageHeight = detection?.imageHeight ?? 0;
  const aligned = active && imageWidth > 0 && imageHeight > 0;
  const boxes = aligned ? detection?.detections ?? [] : [];

  return (
    <section className="camera-panel" aria-labelledby="camera-title" data-camera-active={active ? 'true' : 'false'}>
      <h2 id="camera-title">{t('camera.title')}</h2>
      <p className="camera-status">{active ? t('camera.on') : t('camera.off')}</p>
      <p>{t('camera.purpose')}</p>
      {language === 'mr-IN' ? <p>{t('camera.marathiNote')}</p> : null}
      <div className="camera-stage">
        <div
          className={aligned ? 'camera-frame camera-frame--aligned' : 'camera-frame'}
          style={aligned ? { aspectRatio: `${imageWidth} / ${imageHeight}` } : undefined}
        >
          <video
            ref={videoRef}
            className="camera-preview"
            autoPlay
            muted
            playsInline
            controls={false}
            hidden={!active}
            aria-hidden={active ? undefined : true}
            aria-label={t('camera.previewLabel')}
          />
          {boxes.map((item, index) => (
            <div
              key={`${item.label}-${index}`}
              className="detection-box"
              aria-hidden="true"
              style={{
                left: `${(item.box.originX / imageWidth) * 100}%`,
                top: `${(item.box.originY / imageHeight) * 100}%`,
                width: `${(item.box.width / imageWidth) * 100}%`,
                height: `${(item.box.height / imageHeight) * 100}%`,
              }}
            />
          ))}
        </div>
        {active ? null : <p className="camera-off">{t('camera.offDetail')}</p>}
      </div>
      {active && (status.label || facing) ? (
        <p>
          {status.label ? (
            <span>
              {t('camera.device')}: {status.label}
            </span>
          ) : null}
          {facing ? <span>{status.label ? '. ' : ''}{t(`camera.facing.${facing}`)}</span> : null}
        </p>
      ) : null}
      {errorCode ? (
        <p className="message--error" role="alert">
          {t(`camera.error.${errorCode}`)}
        </p>
      ) : null}
      <div className="actions" role="group" aria-label={t('camera.controlsLabel')}>
        <Button variant="secondary" onClick={start} disabled={active || status?.opening}>
          {t('camera.start')}
        </Button>
        <Button variant="secondary" onClick={stop} disabled={!active}>
          {t('camera.stop')}
        </Button>
        <Button variant="quiet" onClick={onSwitch} disabled={!active || !status?.canSwitch}>
          {t('camera.switch')}
        </Button>
      </div>
    </section>
  );
}
