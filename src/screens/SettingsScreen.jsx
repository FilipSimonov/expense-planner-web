import AccountActions from '../components/AccountActions';
import LegalLinks from '../components/LegalLinks';
import { LEGAL } from '../legal/config';

export default function SettingsScreen() {
  return (
    <div className="screen">
      <h1 className="auth-title">Settings</h1>
      <div className="section" style={{ marginTop: 24 }}>
        <h2>Your data and account</h2>
        <p className="hint" style={{ marginBottom: 16 }}>
          Download a copy of everything you've entered, or permanently delete your account and all its data.
        </p>
        <AccountActions />
      </div>
      <div className="section">
        <h2>Legal</h2>
        <p className="hint">Contact: {LEGAL.CONTACT_EMAIL}</p>
        <LegalLinks />
      </div>
      <div className="section" style={{ textAlign: 'center' }}>
        <h2>Thank you 💚</h2>
        <p>Thank you to Ivona, our Dev and QA in one!</p>
        <p className="hint">Created by Filip with the help of Ivona, Claude and a local LLM</p>
      </div>
    </div>
  );
}
