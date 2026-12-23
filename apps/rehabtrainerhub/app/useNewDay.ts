import { useEffect } from 'react';

/** Calls back once when the page is shown again on a later calendar day than the one it displays. */
export function useNewDay(shownDate: string | undefined, timeZone: string | undefined, onNewDay: () => void) {
  useEffect(() => {
    if (!shownDate) return;
    let notified = false;
    const compare = () => {
      if (notified || document.visibilityState === 'hidden') return;
      // The Swedish locale writes dates as YYYY-MM-DD, the format the server returns.
      const today = new Intl.DateTimeFormat('sv-SE', { timeZone }).format(new Date());
      if (today <= shownDate) return;
      notified = true;
      onNewDay();
    };
    document.addEventListener('visibilitychange', compare);
    window.addEventListener('pageshow', compare);
    return () => {
      document.removeEventListener('visibilitychange', compare);
      window.removeEventListener('pageshow', compare);
    };
  }, [shownDate, timeZone]);
}
