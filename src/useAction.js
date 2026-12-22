import { useCallback, useRef, useState } from 'react';

// Runs one save or delete at a time, so a double tap can't do it twice,
// and reports failures instead of losing them silently.
export function useAction(setError) {
  const locked = useRef(false);
  const [busy, setBusy] = useState(false);

  const run = useCallback(async (action) => {
    if (locked.current) return;
    locked.current = true;
    setBusy(true);
    setError('');
    try {
      await action();
    } catch (err) {
      console.error(err);
      setError(navigator.onLine
        ? `Couldn't save that change. ${err.message || 'Check your connection and try again.'}`
        : "You're offline, so that wasn't saved.");
    } finally {
      locked.current = false;
      setBusy(false);
    }
  }, [setError]);

  return [busy, run];
}
