import { useState } from 'react';
import { deleteTransfer } from '../db';
import { formatDayMonth } from '../formatDate';
import { transferLabel } from '../categories';

const money = (n, c) => `${Number(n).toLocaleString(undefined, { maximumFractionDigits: 2 })} ${c}`;

export default function TransferList({ transfers, onChange }) {
  const [error, setError] = useState('');

  const undo = async (t) => {
    if (!window.confirm(`Undo moving ${money(t.amount, t.currency)} from ${transferLabel(t.from_kind, t.from_label)} to ${transferLabel(t.to_kind, t.to_label)}?`)) return;
    setError('');
    try {
      await deleteTransfer(t.id);
      await onChange();
    } catch (err) {
      setError(err.message || "Couldn't undo");
    }
  };

  return (
    <>
      {transfers.map((t) => (
        <div key={t.id} className="entry-row">
          <span className="entry-main">
            <span className="entry-date">{formatDayMonth(t.created_at)}</span>
            {t.recurring_id && <span className="recurring-mark" title="Repeats every month">↻</span>}
            {transferLabel(t.from_kind, t.from_label)} → {transferLabel(t.to_kind, t.to_label)}
          </span>
          <span className="row-right">
            <span>{money(t.amount, t.currency)}</span>
            <button className="remove-btn" aria-label="Undo transfer" onClick={() => undo(t)}>×</button>
          </span>
        </div>
      ))}
      {!!error && <p className="error-text">{error}</p>}
    </>
  );
}
