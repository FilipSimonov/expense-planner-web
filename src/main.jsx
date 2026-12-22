import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App.jsx';
import { AuthProvider } from './context/AuthContext.jsx';
import OfflineBanner from './components/OfflineBanner.jsx';
import './styles.css';

// Only shows a "you're offline" page when the app can't be opened; it caches nothing else.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register('/sw.js').catch(() => {});
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <AuthProvider>
      <App />
      <OfflineBanner />
    </AuthProvider>
  </React.StrictMode>
);
