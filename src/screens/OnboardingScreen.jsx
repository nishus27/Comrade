import { useAnnounce } from '../a11y/Announcer.jsx';
import { Button } from '../components/Button.jsx';
import { LanguageField } from '../components/LanguageField.jsx';
import { PermissionPanel } from '../components/PermissionPanel.jsx';
import { RichText } from '../components/RichText.jsx';
import { ScreenHeading } from '../components/ScreenHeading.jsx';
import { TextLink } from '../components/TextLink.jsx';
import { useI18n } from '../i18n/useI18n.js';
import { PATHS } from '../router/paths.js';
import { useRouter } from '../router/RouterProvider.jsx';
import { useAppState } from '../state/AppStateProvider.jsx';

export function OnboardingScreen() {
  const { t } = useI18n();
  const { navigate } = useRouter();
  const { completeOnboarding } = useAppState();
  const announce = useAnnounce();

  function finishSetup() {
    completeOnboarding();
    navigate(PATHS.home);
    announce(t('announce.setupComplete'));
  }

  return (
    <article className="screen">
      <ScreenHeading title={t('onboarding.title')} />
      <p className="lead">{t('onboarding.intro')}</p>

      <section className="panel" aria-labelledby="how-title">
        <h2 id="how-title">{t('onboarding.howTitle')}</h2>
        <ol className="steps">
          <li>
            <RichText text={t('onboarding.step1')} />
          </li>
          <li>
            <RichText text={t('onboarding.step2')} />
          </li>
          <li>{t('onboarding.step3')}</li>
          <li>{t('onboarding.step4')}</li>
        </ol>
      </section>

      <section className="panel">
        <LanguageField legend={t('onboarding.languageTitle')} hint={t('onboarding.languageHelp')} />
      </section>

      <section className="panel" aria-labelledby="permissions-title">
        <h2 id="permissions-title">{t('onboarding.permissionsTitle')}</h2>
        <p>{t('onboarding.permissionsIntro')}</p>
        <PermissionPanel />
      </section>

      <p>{t('onboarding.optionalNote')}</p>
      <div className="actions">
        <TextLink className="button button--secondary" to={PATHS.welcome}>
          {t('onboarding.back')}
        </TextLink>
        <Button onClick={finishSetup}>{t('onboarding.continue')}</Button>
      </div>
    </article>
  );
}
