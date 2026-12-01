import { useState } from 'react';
import { useAnnounce } from '../a11y/Announcer.jsx';
import { ChoiceGroup } from '../components/ChoiceGroup.jsx';
import { ConfirmDialog } from '../components/ConfirmDialog.jsx';
import { LanguageField } from '../components/LanguageField.jsx';
import { PermissionPanel } from '../components/PermissionPanel.jsx';
import { ScreenHeading } from '../components/ScreenHeading.jsx';
import { TextLink } from '../components/TextLink.jsx';
import { useI18n } from '../i18n/useI18n.js';
import { PATHS } from '../router/paths.js';
import { useRouter } from '../router/RouterProvider.jsx';
import { MAX_SPEECH_RATE, MIN_SPEECH_RATE } from '../state/preferences.js';
import { useAppState } from '../state/AppStateProvider.jsx';

export function SettingsScreen() {
  const { t } = useI18n();
  const { navigate } = useRouter();
  const announce = useAnnounce();
  const {
    preferences,
    setSpeechRate,
    setTextScale,
    setReduceMotion,
    setExtraContrast,
    setInactivityReminder,
    resetSetup,
  } = useAppState();
  const [confirmingReset, setConfirmingReset] = useState(false);
  const speechRate = preferences.speechRate.toFixed(1);

  function confirmReset() {
    resetSetup();
    setConfirmingReset(false);
    navigate(PATHS.welcome, { replace: true });
    announce(t('announce.setupReset'));
  }

  return (
    <article className="screen">
      <ScreenHeading title={t('settings.title')} />
      <p className="lead">{t('settings.intro')}</p>

      <section className="panel">
        <LanguageField legend={t('settings.languageTitle')} hint={t('settings.languageHelp')} />
      </section>

      <section className="panel" aria-labelledby="speech-title">
        <h2 id="speech-title">{t('settings.speechTitle')}</h2>
        <p id="speech-help" className="hint">
          {t('settings.speechHelp')}
        </p>
        <div className="range-field">
          <span aria-hidden="true">{t('settings.speechSlower')}</span>
          <input
            id="speech-rate"
            type="range"
            min={MIN_SPEECH_RATE}
            max={MAX_SPEECH_RATE}
            step="0.1"
            value={preferences.speechRate}
            aria-labelledby="speech-title"
            aria-describedby="speech-help"
            aria-valuetext={t('settings.speechValue', { rate: speechRate })}
            onChange={(event) => setSpeechRate(event.target.value)}
          />
          <span aria-hidden="true">{t('settings.speechFaster')}</span>
        </div>
        <p className="range-value">{t('settings.speechValue', { rate: speechRate })}</p>
        <label className="toggle">
          <input
            type="checkbox"
            checked={preferences.inactivityReminder !== false}
            onChange={(event) => {
              const enabled = event.target.checked;
              setInactivityReminder(enabled);
              announce(t(enabled ? 'announce.inactivityReminderOn' : 'announce.inactivityReminderOff'));
            }}
          />
          <span className="toggle__text">
            <span className="toggle__label">{t('settings.inactivityReminder')}</span>
            <span className="hint">{t('settings.inactivityReminderHelp')}</span>
          </span>
        </label>
      </section>

      <section className="panel" aria-labelledby="voice-privacy-title">
        <h2 id="voice-privacy-title">{t('settings.voicePrivacyTitle')}</h2>
        <p>{t('settings.voicePrivacyBody')}</p>
      </section>

      <section className="panel" aria-labelledby="a11y-title">
        <h2 id="a11y-title">{t('settings.a11yTitle')}</h2>
        <ChoiceGroup
          name="text-size"
          legend={t('settings.textSizeLegend')}
          value={preferences.textScale}
          onChange={(textScale) => {
            setTextScale(textScale);
            announce(t('announce.textSize', { size: t(`settings.text.${textScale}`) }));
          }}
          options={[
            { value: 'default', label: t('settings.text.default') },
            { value: 'large', label: t('settings.text.large') },
            { value: 'xlarge', label: t('settings.text.xlarge') },
          ]}
        />
        <label className="toggle">
          <input
            type="checkbox"
            checked={preferences.reduceMotion}
            onChange={(event) => {
              const enabled = event.target.checked;
              setReduceMotion(enabled);
              announce(t(enabled ? 'announce.reduceMotionOn' : 'announce.reduceMotionOff'));
            }}
          />
          <span className="toggle__text">
            <span className="toggle__label">{t('settings.reduceMotion')}</span>
            <span className="hint">{t('settings.reduceMotionHelp')}</span>
          </span>
        </label>
        <label className="toggle">
          <input
            type="checkbox"
            checked={preferences.extraContrast}
            onChange={(event) => {
              const enabled = event.target.checked;
              setExtraContrast(enabled);
              announce(t(enabled ? 'announce.extraContrastOn' : 'announce.extraContrastOff'));
            }}
          />
          <span className="toggle__text">
            <span className="toggle__label">{t('settings.extraContrast')}</span>
            <span className="hint">{t('settings.extraContrastHelp')}</span>
          </span>
        </label>
      </section>

      <section className="panel" aria-labelledby="permission-settings-title">
        <h2 id="permission-settings-title">{t('settings.permissionsTitle')}</h2>
        <p>{t('settings.permissionsHelp')}</p>
        <PermissionPanel />
      </section>

      <section className="panel" aria-labelledby="install-title">
        <h2 id="install-title">{t('settings.installTitle')}</h2>
        <p>{t('settings.installBody')}</p>
      </section>

      <section className="panel" aria-labelledby="reset-title">
        <h2 id="reset-title">{t('settings.resetTitle')}</h2>
        <p>{t('settings.resetBody')}</p>
        <div className="actions">
          <button type="button" className="button button--secondary" onClick={() => setConfirmingReset(true)}>
            {t('settings.resetAction')}
          </button>
        </div>
      </section>

      <div className="actions">
        <TextLink className="button button--primary" to={PATHS.home}>
          {t('settings.backHome')}
        </TextLink>
      </div>

      <ConfirmDialog
        open={confirmingReset}
        title={t('settings.resetConfirmTitle')}
        body={t('settings.resetConfirmBody')}
        confirmLabel={t('settings.resetConfirm')}
        cancelLabel={t('settings.cancel')}
        onConfirm={confirmReset}
        onCancel={() => setConfirmingReset(false)}
      />
    </article>
  );
}
