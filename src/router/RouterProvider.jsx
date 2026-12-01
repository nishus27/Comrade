import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { normalizePath, readInitialPath, screenFromPath } from './paths.js';

const RouterContext = createContext(null);

export function useRouter() {
  const value = useContext(RouterContext);
  if (!value) {
    throw new Error('useRouter must be used within RouterProvider.');
  }
  return value;
}

export function RouterProvider({ children }) {
  const [path, setPath] = useState(readInitialPath);

  useEffect(() => {
    const onPopState = () => setPath(normalizePath(window.location.pathname));
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = useCallback((to, options = {}) => {
    const next = normalizePath(to);
    const current = normalizePath(window.location.pathname);
    if (next !== current) {
      const method = options.replace ? 'replaceState' : 'pushState';
      window.history[method]({ path: next }, '', next);
    }
    setPath(next);
  }, []);

  const value = useMemo(
    () => ({
      path,
      screen: screenFromPath(path),
      navigate,
    }),
    [path, navigate],
  );

  return <RouterContext.Provider value={value}>{children}</RouterContext.Provider>;
}
