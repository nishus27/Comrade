import { Button } from '../components/Button.jsx';
import { CameraPreview } from '../components/CameraPreview.jsx';
import { DetectionPanel } from '../components/DetectionPanel.jsx';
import { ObjectSearchPanel } from '../components/ObjectSearchPanel.jsx';
import { ScreenHeading } from '../components/ScreenHeading.jsx';
import { TextLink } from '../components/TextLink.jsx';
import { getLanguage } from '../i18n/languages.js';
import { useI18n } from '../i18n/useI18n.js';
import { PATHS } from '../router/paths.js';
import { useAppState } from '../state/AppStateProvider.jsx';
import { displayDetailKey, displayStateKey, microphoneState } from './assistantDisplay.js';
import { useVoiceSession } from './useVoiceSession.js';

export function HomeScreen() {
  const { t, language } = useI18n();
  const { preferences } = useAppState();
  const voice = useVoiceSession();
  const status = voice.status;
  const selectedLanguage = getLanguage(language);
  const setupComplete = preferences.onboardingComplete;
  const microphone = microphoneState(status);
  const stateKey = displayStateKey(status);
  const detail = t(`home.detail.${displayDetailKey(status)}`);
  const recognitionLanguage = getLanguage(status.language || language);

  return (
    <article className="screen">
      <ScreenHeading title={t('home.title')} />

      <section className="voice-panel" aria-labelledby="welcome-title">
        <h2 id="welcome-title">{t('home.welcomeTitle')}</h2>
        <p>{t('home.welcome')}</p>
      </section>

      <section className="assistant-status" data-state={stateKey} aria-labelledby="assistant-status-title">
        <h2 id="assistant-status-title">{t('home.statusTitle')}</h2>
        <p id="assistant-status-summary" className="assistant-status__summary">
          <span className="visually-hidden">{t('home.statusLabel')} </span>
          {t(`home.state.${stateKey}`)}
        </p>
        <p id="assistant-status-detail">{detail}</p>
        <p className="microphone-status">{t(`home.mic.${microphone}`)}</p>
        <dl className="assistant-facts">
          <div>
            <dt>{t('home.recognitionLanguage')}</dt>
            <dd>
              <span lang={recognitionLanguage.id}>{recognitionLanguage.nativeName}</span>
              {recognitionLanguage.id === 'en-IN' ? null : (
                <span lang="en"> ({recognitionLanguage.englishName})</span>
              )}
            </dd>
          </div>
          <div>
            <dt>{t('home.modelLabel')}</dt>
            <dd>
              {status.modelLanguage ? t(`home.modelLanguage.${status.modelLanguage}`) : t('home.modelNotLoaded')}
            </dd>
          </div>
        </dl>
        {status.conversationActive ? <p>{t('home.conversationActive')}</p> : null}
        {status.sessionActive ? <p>{t('home.wakeEnglish')}</p> : null}
        {language === 'mr-IN' || status.commandSupported === false ? <p>{t('home.commandUnsupported')}</p> : null}
        {status.error ? (
          <p className="message--error" role="alert">
            {status.error.message}
          </p>
        ) : null}
      </section>

      <p>{t('home.intro')}</p>
      <p>{t('home.localSpeech')}</p>

      <div className="actions" role="group" aria-label={t('home.controlsLabel')}>
        <Button variant="primary" onClick={voice.startListening} disabled={!status.canStart}>
          {t('home.startListening')}
        </Button>
        <Button variant="secondary" onClick={voice.stopListening} disabled={!status.canStopListening}>
          {t('home.stopListening')}
        </Button>
      </div>
      <div className="actions actions--quiet" role="group" aria-label={t('home.speechControlsLabel')}>
        <Button variant="quiet" onClick={voice.stopSpeaking} disabled={!status.canStopSpeaking}>
          {t('home.stopSpeaking')}
        </Button>
        <Button variant="quiet" onClick={voice.repeatResponse} disabled={!status.canRepeat}>
          {t('home.repeat')}
        </Button>
      </div>

      <CameraPreview
        status={voice.cameraStatus}
        start={voice.startCamera}
        stop={voice.stopCamera}
        switchCamera={voice.switchCamera}
        attachVideo={voice.attachVideo}
        detachVideo={voice.detachVideo}
        detection={voice.detection}
      />
      <DetectionPanel detection={voice.detection} />
      <ObjectSearchPanel
        search={voice.search}
        cancelSearch={voice.cancelSearch}
        acceptSearch={voice.acceptSearch}
        declineSearch={voice.declineSearch}
      />
      <ReadingPanel
        reading={status.reading}
        canStop={status.canStopReading}
        stopReading={voice.stopReading}
      />

      <section className="voice-panel" aria-labelledby="command-title">
        <h2 id="command-title">{t('home.commandTitle')}</h2>
        <p>{status.transcript || t('home.commandEmpty')}</p>
        {status.partial ? <p className="hint">{t('home.partial', { text: status.partial })}</p> : null}
      </section>

      <section className="voice-panel" aria-labelledby="response-title">
        <h2 id="response-title">{t('home.responseTitle')}</h2>
        <p lang={status.lastResponse ? status.lastResponseLanguage : undefined}>
          {status.lastResponse || t('home.responseEmpty')}
        </p>
        <SpeechNote speech={status.speech} language={status.lastResponseLanguage} />
      </section>

      <dl className="status-list">
        <div className="status-item">
          <dt>{t('home.languageTitle')}</dt>
          <dd>
            <span lang={selectedLanguage.id}>{selectedLanguage.nativeName}</span>
            {selectedLanguage.id === 'en-IN' ? null : (
              <span lang="en"> ({selectedLanguage.englishName})</span>
            )}
          </dd>
        </div>
        <div className="status-item">
          <dt>{t('home.setupTitle')}</dt>
          <dd>{setupComplete ? t('home.setupDone') : t('home.setupPending')}</dd>
        </div>
      </dl>
      <div className="actions">
        <TextLink className="button button--primary" to={PATHS.onboarding}>
          {setupComplete ? t('home.reviewSetup') : t('home.startSetup')}
        </TextLink>
        <TextLink className="button button--secondary" to={PATHS.settings}>
          {t('home.openSettings')}
        </TextLink>
      </div>
    </article>
  );
}

function ReadingPanel({ reading, canStop, stopReading }) {
  const { t } = useI18n();
  const phase = reading?.phase;
  const phaseText =
    phase === 'camera'
      ? t('home.readingCamera')
      : phase === 'recognizing'
        ? t('home.readingRecognizing')
        : phase === 'speaking'
          ? t('home.readingSpeaking')
          : phase === 'paused'
            ? t('home.readingPaused')
            : phase === 'done'
              ? t('home.readingDone')
              : t('home.readingIdle');
  return (
    <section className="voice-panel" aria-labelledby="reading-title">
      <h2 id="reading-title">{t('home.readingTitle')}</h2>
      <p role="status">{phaseText}</p>
      {reading?.mode ? <p>{t(`home.readingMode.${reading.mode}`)}</p> : null}
      {reading?.message ? <p className="message--error">{reading.message}</p> : null}
      {reading?.withheld ? <p>{t('home.readingNotSpoken')}</p> : null}
      {reading?.text ? (
        <p className="reading-text" lang="en">
          {reading.text}
        </p>
      ) : (
        <p>{t('home.readingEmpty')}</p>
      )}
      {import.meta.env.DEV && reading?.diagnostic ? <ReadingDiagnostic diagnostic={reading.diagnostic} /> : null}
      <div className="actions">
        <Button variant="secondary" onClick={stopReading} disabled={!canStop}>
          {t('home.stopReading')}
        </Button>
      </div>
    </section>
  );
}

function ReadingDiagnostic({ diagnostic }) {
  const rows = [
    ['Camera', `${diagnostic.cameraWidth} × ${diagnostic.cameraHeight}`],
    ['Frame', `${diagnostic.frameWidth} × ${diagnostic.frameHeight}`],
    ['OCR input', `${diagnostic.inputWidth} × ${diagnostic.inputHeight}`],
    ['Mode', diagnostic.mode],
    ['Selected from', diagnostic.source],
    ['PSM', diagnostic.psm ?? 'none'],
    ['Confidence', diagnostic.confidence ?? 'none'],
    ['Recognition ms', diagnostic.elapsedMs ?? 'none'],
    ['Capture warnings', diagnostic.warnings?.length ? diagnostic.warnings.join(', ') : 'none'],
    ['Full frame text', diagnostic.fullText || 'none'],
    ['Crop text', diagnostic.cropAttempted ? diagnostic.cropText || 'none' : diagnostic.cropSkipReason || 'not attempted'],
    ['Spoken text', diagnostic.speechText || 'none'],
  ];
  return (
    <dl className="reading-diagnostic" lang="en">
      {rows.map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{String(value)}</dd>
        </div>
      ))}
      {(diagnostic.attempts ?? []).map((attempt) => (
        <div key={`${attempt.source}-${attempt.psm}`}>
          <dt>{`${attempt.source} PSM ${attempt.psm} raw`}</dt>
          <dd>{`accepted ${attempt.accepted ? 'yes' : 'no'}, confidence ${attempt.confidence ?? 'none'}\n${attempt.text || 'none'}`}</dd>
        </div>
      ))}
    </dl>
  );
}

function SpeechNote({ speech, language }) {
  const { t } = useI18n();
  if (!speech) return null;
  if (speech.spoken) {
    return <p>{t('home.spokenWith', { name: speech.voiceName || speech.voiceLang, lang: speech.voiceLang })}</p>;
  }
  if (speech.reason === 'voice_unavailable') {
    return (
      <p>
        {t('home.notSpokenVoice', { language: t(`languageName.${language}`) })} {t('home.voiceInstall')}
      </p>
    );
  }
  if (speech.reason === 'unsupported') {
    return <p>{t('home.notSpokenUnsupported')}</p>;
  }
  if (speech.reason === 'cancelled') {
    return <p>{t('home.notSpokenCancelled')}</p>;
  }
  if (speech.reason === 'stopped_by_command') {
    return <p>{t('home.notSpokenCommand')}</p>;
  }
  return null;
}
