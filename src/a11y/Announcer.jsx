import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';

const AnnouncerContext = createContext(null);

export function useAnnounce() {
  const announce = useContext(AnnouncerContext);
  if (!announce) {
    throw new Error('useAnnounce must be used within AnnouncerProvider.');
  }
  return announce;
}

export function AnnouncerProvider({ children }) {
  const [polite, setPolite] = useState('');
  const [assertive, setAssertive] = useState('');
  const timers = useRef(new Set());

  useEffect(() => {
    const pending = timers.current;
    return () => {
      pending.forEach((timer) => clearTimeout(timer));
      pending.clear();
    };
  }, []);

  const announce = useCallback((message, options = {}) => {
    if (!message) return;
    const update = options.priority === 'assertive' ? setAssertive : setPolite;
    update('');
    const timer = window.setTimeout(() => {
      timers.current.delete(timer);
      update(message);
    }, 30);
    timers.current.add(timer);
  }, []);

  return (
    <AnnouncerContext.Provider value={announce}>
      {children}
      <div className="visually-hidden" role="status" aria-live="polite" aria-atomic="true">
        {polite}
      </div>
      <div className="visually-hidden" role="alert" aria-live="assertive" aria-atomic="true">
        {assertive}
      </div>
    </AnnouncerContext.Provider>
  );
}
