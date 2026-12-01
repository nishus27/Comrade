import { AnnouncerProvider } from './a11y/Announcer.jsx';
import { AppShell } from './components/AppShell.jsx';
import { ErrorBoundary } from './errors/ErrorBoundary.jsx';
import { RouterProvider } from './router/RouterProvider.jsx';
import { AppStateProvider } from './state/AppStateProvider.jsx';

export function App() {
  return (
    <ErrorBoundary>
      <AppStateProvider>
        <RouterProvider>
          <AnnouncerProvider>
            <AppShell />
          </AnnouncerProvider>
        </RouterProvider>
      </AppStateProvider>
    </ErrorBoundary>
  );
}
