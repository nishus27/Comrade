import { Component } from 'react';
import { DEFAULT_LANGUAGE, isSupportedLanguage } from '../i18n/languages.js';
import { translate } from '../i18n/translate.js';

export class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error) {
    console.error('[Comrade] Render error', error);
  }

  render() {
    if (!this.state.error) return this.props.children;

    const language = currentLanguage();
    return (
      <main id="main" className="content error-screen">
        <h1>{translate(language, 'errors.boundaryTitle')}</h1>
        <p role="alert">{translate(language, 'errors.boundaryBody')}</p>
        <button type="button" className="button button--primary" onClick={() => window.location.reload()}>
          {translate(language, 'errors.reload')}
        </button>
      </main>
    );
  }
}

function currentLanguage() {
  if (typeof document === 'undefined') return DEFAULT_LANGUAGE;
  const language = document.documentElement.lang;
  return isSupportedLanguage(language) ? language : DEFAULT_LANGUAGE;
}
