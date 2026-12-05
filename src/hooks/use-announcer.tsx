import { createContext, type ReactNode, useCallback, useContext, useRef, useState } from "react";

const AnnouncerContext = createContext<(message: string) => void>(() => {});

/** Gives a polite live region. Screen readers read each message once. */
export function AnnouncerProvider({ children }: { children: ReactNode }) {
  const [message, setMessage] = useState("");
  const timer = useRef<number | undefined>(undefined);

  const announce = useCallback((next: string) => {
    window.clearTimeout(timer.current);
    setMessage("");
    timer.current = window.setTimeout(() => setMessage(next), 60);
  }, []);

  return (
    <AnnouncerContext.Provider value={announce}>
      {children}
      <output aria-live="polite" aria-atomic="true" className="sr-only" data-testid="announcer">
        {message}
      </output>
    </AnnouncerContext.Provider>
  );
}

export function useAnnounce(): (message: string) => void {
  return useContext(AnnouncerContext);
}
