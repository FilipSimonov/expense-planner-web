import { useState } from 'react';
import { downloadMyData, deleteMyAccount } from '../account';

export default function AccountActions() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const run = async (action) => {
    setBusy(true);
    setError('');
    try {
      await action();
    } catch (err) {
      setError(err.message || 'Something went wrong');
    } finally {
      setBusy(false);
    }
  };

  const onDelete = () => {
    if (!window.confirm('Delete your account and all your data? This cannot be undone.')) return;
    run(deleteMyAccount);
  };

  return (
    <>
      <button className="add-btn" style={{ width: '100%', padding: '10px' }} disabled={busy} onClick={() => run(downloadMyData)}>
        Download my data
      </button>
      <button className="cancel-edit" style={{ width: '100%', padding: '10px', color: '#d32f2f' }} disabled={busy} onClick={onDelete}>
        Delete my account
      </button>
      {!!error && <p className="error-text">{error}</p>}
    </>
  );
}
