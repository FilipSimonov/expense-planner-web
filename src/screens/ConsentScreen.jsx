import { useState } from 'react';
import { supabase } from '../supabaseClient';
import { acceptanceData } from '../account';
import AccountActions from '../components/AccountActions';
import LegalLinks from '../components/LegalLinks';
import { LEGAL } from '../legal/config';

// Shown to signed-in users who haven't accepted the current Terms.
export default function ConsentScreen() {
  const [checked, setChecked] = useState(false);
  const [error, setError] = useState('');

  const accept = async () => {
    const { error: err } = await supabase.auth.updateUser({ data: acceptanceData() });
    if (err) setError(err.message);
  };

  return (
    <div className="centered">
      <div className="auth-card">
        <h1 className="auth-title">Updated terms</h1>
        <p className="auth-sub">Please review them before you continue.</p>
        <LegalLinks />
        <label className="consent">
          <input type="checkbox" checked={checked} onChange={(e) => setChecked(e.target.checked)} />
          <span>I am at least {LEGAL.MIN_AGE}, I accept the Terms of Service and I have read the Privacy Policy.</span>
        </label>
        {!!error && <p className="auth-error">{error}</p>}
        <button className="add-btn" style={{ width: '100%', padding: '10px 0', marginBottom: 16 }} disabled={!checked} onClick={accept}>
          Continue
        </button>
        <AccountActions />
        <button className="cancel-edit" style={{ width: '100%' }} onClick={() => supabase.auth.signOut()}>Sign out</button>
      </div>
    </div>
  );
}
