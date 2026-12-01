export function installGlobalErrorHandlers(reporter = defaultReporter) {
  if (typeof window === 'undefined') return () => {};

  const onError = (event) => {
    reporter(event.error instanceof Error ? event.error : new Error(event.message || 'Unknown error'));
  };

  const onRejection = (event) => {
    const reason = event.reason instanceof Error ? event.reason : new Error(String(event.reason));
    reporter(reason);
  };

  window.addEventListener('error', onError);
  window.addEventListener('unhandledrejection', onRejection);

  return () => {
    window.removeEventListener('error', onError);
    window.removeEventListener('unhandledrejection', onRejection);
  };
}

function defaultReporter(error) {
  console.error('[Comrade]', error);
}
