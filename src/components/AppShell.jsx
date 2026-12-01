import { lazy, Suspense, useEffect, useRef } from 'react';
import { useI18n } from '../i18n/useI18n.js';
import { useRouter } from '../router/RouterProvider.jsx';
import { useAppState } from '../state/AppStateProvider.jsx';
import { TextLink } from './TextLink.jsx';
import { WelcomeScreen } from '../screens/WelcomeScreen.jsx';
import { OnboardingScreen } from '../screens/OnboardingScreen.jsx';
import { HomeScreen } from '../screens/HomeScreen.jsx';
import { SettingsScreen } from '../screens/SettingsScreen.jsx';
import { NotFoundScreen } from '../screens/NotFoundScreen.jsx';

const OcrValidationScreen = import.meta.env.DEV
  ? lazy(() => import('../dev/OcrValidationScreen.jsx'))
  : null;

export function AppShell() {
  const { screen } = useRouter();
  const { preferences, storageWarning } = useAppState();
  const { t } = useI18n();
  const previousScreen = useRef(screen);

  useEffect(() => {
    const routeTitle = import.meta.env.DEV && screen === 'ocrTest' ? 'English OCR test' : t(`routes.${screen}`);
    document.title = `${routeTitle} — ${t('app.name')}`;
  }, [screen, t]);

  useEffect(() => {
    if (previousScreen.current === screen) return;
    previousScreen.current = screen;
    document.getElementById('page-title')?.focus();
  }, [screen]);

  return (
    <>
      <a className="skip-link" href="#main">
        {t('app.skip')}
      </a>
      <div className="shell">
        <header className="topbar">
          <div className="topbar__inner">
            <TextLink className="brand" to={preferences.onboardingComplete ? '/home' : '/'}>
              {t('app.name')}
            </TextLink>
            <nav className="nav" aria-label={t('app.navLabel')}>
              <TextLink to="/home" current={screen === 'home'}>
                {t('app.nav.home')}
              </TextLink>
              <TextLink to="/settings" current={screen === 'settings'}>
                {t('app.nav.settings')}
              </TextLink>
              {import.meta.env.DEV ? (
                <TextLink to="/dev/ocr" current={screen === 'ocrTest'}>
                  OCR test
                </TextLink>
              ) : null}
            </nav>
          </div>
        </header>
        <main id="main" tabIndex={-1} className="content">
          {storageWarning ? (
            <p className="message message--error" role="alert">
              {t('app.storageWarning')}
            </p>
          ) : null}
          <CurrentScreen screen={screen} />
        </main>
        <footer className="footer">
          <p>{t('app.footer')}</p>
        </footer>
      </div>
    </>
  );
}

function CurrentScreen({ screen }) {
  if (OcrValidationScreen && screen === 'ocrTest') {
    return (
      <Suspense fallback={<p role="status">Loading the OCR test…</p>}>
        <OcrValidationScreen />
      </Suspense>
    );
  }
  switch (screen) {
    case 'onboarding':
      return <OnboardingScreen />;
    case 'home':
      return <HomeScreen />;
    case 'settings':
      return <SettingsScreen />;
    case 'notFound':
      return <NotFoundScreen />;
    default:
      return <WelcomeScreen />;
  }
}
