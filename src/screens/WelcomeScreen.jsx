import { RichText } from '../components/RichText.jsx';
import { ScreenHeading } from '../components/ScreenHeading.jsx';
import { TextLink } from '../components/TextLink.jsx';
import { useI18n } from '../i18n/useI18n.js';
import { PATHS } from '../router/paths.js';

export function WelcomeScreen() {
  const { t } = useI18n();

  return (
    <article className="screen">
      <ScreenHeading title={t('welcome.title')} />
      <p className="lead">{t('welcome.lead')}</p>
      <p>
        <RichText text={t('welcome.body')} />
      </p>
      <section className="note" aria-labelledby="welcome-included">
        <h2 id="welcome-included">{t('welcome.includedTitle')}</h2>
        <p>{t('welcome.includedBody')}</p>
      </section>
      <div className="actions">
        <TextLink className="button button--primary" to={PATHS.onboarding}>
          {t('welcome.start')}
        </TextLink>
      </div>
    </article>
  );
}
