import { ScreenHeading } from '../components/ScreenHeading.jsx';
import { TextLink } from '../components/TextLink.jsx';
import { useI18n } from '../i18n/useI18n.js';
import { PATHS } from '../router/paths.js';

export function NotFoundScreen() {
  const { t } = useI18n();

  return (
    <article className="screen">
      <ScreenHeading title={t('errors.notFoundTitle')} />
      <p role="alert">{t('errors.notFoundBody')}</p>
      <div className="actions">
        <TextLink className="button button--primary" to={PATHS.home}>
          {t('errors.goHome')}
        </TextLink>
      </div>
    </article>
  );
}
