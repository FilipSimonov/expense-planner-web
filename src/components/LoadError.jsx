import { useEffect } from 'react';

// Shown instead of a screen whose data couldn't be loaded. Retries by itself
// when the connection comes back.
export default function LoadError({ onRetry }) {
  useEffect(() => {
    window.addEventListener('online', onRetry);
    return () => window.removeEventListener('online', onRetry);
  }, [onRetry]);

  return (
    <div className="load-error" role="alert">
      <p><strong>Couldn't load your data.</strong></p>
      <p className="hint">Check your internet connection and try again.</p>
      <button className="add-btn" onClick={onRetry}>Try again</button>
    </div>
  );
}
