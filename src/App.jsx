import { useState, useEffect, useCallback } from 'react';
import { useAuth } from './context/AuthContext';
import { supabase } from './supabaseClient';
import AuthScreen from './screens/AuthScreen';
import WelcomeScreen from './screens/WelcomeScreen';
import ResetPasswordScreen from './screens/ResetPasswordScreen';
import LedgerScreen from './screens/LedgerScreen';
import HistoryScreen from './screens/HistoryScreen';
import SavingsScreen from './screens/SavingsScreen';
import SettingsScreen from './screens/SettingsScreen';
import { getLastThreeMonths } from './db';
import LoadError from './components/LoadError';
import ConsentScreen from './screens/ConsentScreen';
import LegalPage, { isLegalPath } from './legal/LegalPage';
import { TERMS_VERSION } from './legal/config';

export default function App() {
  const { session } = useAuth();
  const [tab, setTab] = useState('ledger');
  const [selectedMonth, setSelectedMonth] = useState(null);
  const [availableMonths, setAvailableMonths] = useState([]);
  const [loadError, setLoadError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const retry = useCallback(() => { setLoadError(false); setAttempt((n) => n + 1); }, []);
  const [showWelcome, setShowWelcome] = useState(window.location.pathname === '/welcome');
  const [showReset, setShowReset] = useState(window.location.pathname === '/reset-password');

  useEffect(() => {
    async function loadMonths() {
      if (!session) return;
      try {
        const months = await getLastThreeMonths();
        setAvailableMonths(months);
        if (months.length > 0) {
          setSelectedMonth(months[0]);
        }
      } catch (err) {
        console.error('Error loading months:', err);
        setLoadError(true);
      }
    }
    loadMonths();
    // Keyed on the user, so a token refresh doesn't jump back to the current month.
  }, [session?.user?.id, attempt]);

  const handleMonthClosed = async (newMonth) => {
    setSelectedMonth(newMonth);
    // Small delay to allow Supabase to reflect the changes
    await new Promise(r => setTimeout(r, 500));
    try {
      const months = await getLastThreeMonths();
      setAvailableMonths(months);
    } catch (err) {
      console.error('Error updating months after close:', err);
    }
  };

  const handleReopenMonth = async (reopenedMonth) => {
    setSelectedMonth(reopenedMonth);
    // Small delay to allow Supabase to reflect the changes
    await new Promise(r => setTimeout(r, 500));
    try {
      const months = await getLastThreeMonths();
      setAvailableMonths(months);
    } catch (err) {
      console.error('Error updating months after reopen:', err);
    }
  };

  if (isLegalPath(window.location.pathname)) {
    return <LegalPage path={window.location.pathname} />;
  }
  if (session === undefined) {
    return <div className="centered">Loading…</div>;
  }
  if (showReset) {
    return (
      <ResetPasswordScreen
        onDone={() => {
          window.history.replaceState({}, '', '/');
          setShowReset(false);
        }}
      />
    );
  }
  if (session === null) {
    return <AuthScreen />;
  }
  if (session.user.user_metadata?.accepted_terms_version !== TERMS_VERSION) {
    return <ConsentScreen />;
  }
  if (showWelcome) {
    return (
      <WelcomeScreen
        onContinue={() => {
          window.history.replaceState({}, '', '/');
          setShowWelcome(false);
        }}
      />
    );
  }

  if (session !== null && !selectedMonth && availableMonths.length === 0) {
    return loadError
      ? <div className="centered"><LoadError onRetry={retry} /></div>
      : <div className="centered">Loading month data...</div>;
  }

  return (
    <div className="app-shell">
      <div className="top-actions">
        {/* Only the Ledger follows the selected month. */}
        {tab === 'ledger' && (
          <div className="month-selector-container">
            <select
              value={selectedMonth?.id || ''}
              onChange={(e) => {
                const month = availableMonths.find(m => m.id === e.target.value);
                if (month) setSelectedMonth(month);
              }}
              className="month-select"
            >
              {availableMonths.map(m => (
                <option key={m.id} value={m.id}>{m.label}</option>
              ))}
            </select>
          </div>
        )}
        <button className="signout-btn" onClick={() => supabase.auth.signOut()}>Sign out</button>
      </div >

      {tab === 'ledger' && <LedgerScreen selectedMonth={selectedMonth} onMonthClosed={handleMonthClosed} />}
      {tab === 'history' && <HistoryScreen selectedMonth={selectedMonth} onReopenMonth={handleReopenMonth} />}
      {tab === 'savings' && <SavingsScreen selectedMonth={selectedMonth} />}
      {tab === 'settings' && <SettingsScreen />}

      <nav className="tab-bar">
        <button className={`tab-btn ${tab === 'ledger' ? 'active' : ''}`} onClick={() => setTab('ledger')}>
          <span className="tab-icon">≡</span>Ledger
        </button>
        <button className={`tab-btn ${tab === 'history' ? 'active' : ''}`} onClick={() => setTab('history')}>
          <span className="tab-icon">◷</span>History
        </button>
        <button className={`tab-btn ${tab === 'savings' ? 'active' : ''}`} onClick={() => setTab('savings')}>
          <span className="tab-icon">◈</span>Savings and Accounts
        </button>
        <button className={`tab-btn ${tab === 'settings' ? 'active' : ''}`} onClick={() => setTab('settings')}>
          <span className="tab-icon">⚙</span>Settings
        </button>
      </nav>
    </div >
  );
}

