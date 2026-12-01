import { Button } from './Button.jsx';
import { useI18n } from '../i18n/useI18n.js';

const PHASES = new Set(['idle', 'searching', 'visible', 'missing', 'confirm', 'unsupported', 'stopped', 'declined']);

export function ObjectSearchPanel({ search, cancelSearch, acceptSearch, declineSearch }) {
  const { t, language } = useI18n();
  const phase = PHASES.has(search?.phase) ? search.phase : 'idle';
  const active = Boolean(search?.active);
  const position = search?.position;

  return (
    <section
      className="search-panel"
      aria-labelledby="search-title"
      data-search-active={active ? 'true' : 'false'}
      data-search-phase={phase}
    >
      <h2 id="search-title">{t('search.title')}</h2>
      <p>{t('search.voiceFirst')}</p>
      {language === 'mr-IN' ? <p>{t('search.marathiNote')}</p> : null}
      <dl className="status-list">
        <div className="status-item">
          <dt>{t('search.requested')}</dt>
          <dd>{search?.requested || t('search.none')}</dd>
        </div>
        <div className="status-item">
          <dt>{t('search.modelLabel')}</dt>
          <dd>{search?.label ? <span lang="en">{search.label}</span> : t('search.none')}</dd>
        </div>
        <div className="status-item">
          <dt>{t('search.status')}</dt>
          <dd className="search-status">
            {active ? t('search.active') : t('search.inactive')}. {t(`search.phase.${phase}`)}
          </dd>
        </div>
        <div className="status-item">
          <dt>{t('search.result')}</dt>
          <dd>{search?.message || t('search.resultEmpty')}</dd>
        </div>
        <div className="status-item">
          <dt>{t('search.position')}</dt>
          <dd>{position ? t(`detection.position.${position}`) : t('search.positionNone')}</dd>
        </div>
      </dl>
      <p>{t('search.positionNote')}</p>
      {phase === 'confirm' ? (
        <div className="actions" role="group" aria-label={t('search.confirmLabel')}>
          <Button variant="primary" onClick={acceptSearch}>
            {t('search.accept')} {search?.label ? <span lang="en">{search.label}</span> : null}
          </Button>
          <Button variant="secondary" onClick={declineSearch}>
            {t('search.decline')}
          </Button>
        </div>
      ) : null}
      <div className="actions">
        <Button variant="secondary" onClick={cancelSearch} disabled={!active && phase !== 'confirm'}>
          {t('search.stop')}
        </Button>
      </div>
    </section>
  );
}
