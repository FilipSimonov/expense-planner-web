import { useState } from 'react';
import { createTransfer, addRecurringItem, deleteRecurringItem } from '../db';
import { CURRENCY_CODES, currencyLabel } from '../currency';

const round2 = (n) => Math.round(n * 100) / 100;

/**
 * sources / destinations: { key, kind: 'month'|'rollover'|'account', id?, label, currency?, available? }
 * Accounts have a fixed currency. For 'month' and 'rollover' the user picks one,
 * and `available` is expressed in the currently selected global currency.
 * allowRepeat: offer "Repeat every month" (month -> account moves on the Ledger).
 */
export default function TransferForm({ sources, destinations, monthId, currency, convert, convertBetween, fmt, onDone, allowRepeat = false }) {
  const [fromKey, setFromKey] = useState('');
  const [toKey, setToKey] = useState('');
  const [amount, setAmount] = useState('');
  const [picked, setPicked] = useState('');
  const [repeat, setRepeat] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const from = sources.find((s) => s.key === fromKey) || sources[0];
  const targets = destinations.filter((d) => d.key !== from?.key);
  const to = targets.find((d) => d.key === toKey) || targets[0];

  if (!from || !to) return <p className="empty">Add an account on the Savings tab to move money into it.</p>;

  const fromCurrency = from.currency || picked || currency;
  const toCurrency = to.currency || fromCurrency;
  const amt = round2(parseFloat(amount));
  const converted = fromCurrency === toCurrency ? amt : convertBetween(amt, fromCurrency, toCurrency);

  const submit = async () => {
    if (!(amt > 0)) { setError('Enter a valid amount'); return; }
    if (converted === null || !(round2(converted) > 0)) { setError("Can't convert currencies right now. Try again shortly."); return; }
    // Accounts compare in their own currency, the others in the global currency.
    const needed = from.kind === 'account' ? amt : convert(amt, fromCurrency);
    if (!Number.isFinite(needed) || !Number.isFinite(from.available)) { setError("Can't check the balance without exchange rates. Try again shortly."); return; }
    if (needed > from.available + 0.005) { setError('That is more than is available'); return; }

    setError('');
    setBusy(true);
    try {
      const canRepeat = allowRepeat && from.kind === 'month' && to.kind === 'account';
      const rec = repeat && canRepeat
        ? await addRecurringItem({ kind: 'transfer', category: 'transfer', amount: amt, currency: fromCurrency, toAccountId: to.id })
        : null;
      try {
        await createTransfer({
          from, to, monthId, amount: amt, currency: fromCurrency,
          toAmount: round2(converted), toCurrency, recurringId: rec?.id,
        });
      } catch (err) {
        if (rec) await deleteRecurringItem(rec.id);
        throw err;
      }
      setAmount('');
      setRepeat(false);
      await onDone();
    } catch (err) {
      setError(err.message || 'Transfer failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      {/* With a single source (the Ledger) there is nothing to choose. */}
      {sources.length > 1 && (
        <label className="select-label">From
          <select value={from.key} onChange={(e) => setFromKey(e.target.value)}>
            {sources.map((s) => (
              <option key={s.key} value={s.key}>{s.label} ({fmt(s.available, s.currency || currency)})</option>
            ))}
          </select>
        </label>
      )}
      <label className="select-label">To
        <select value={to.key} onChange={(e) => setToKey(e.target.value)}>
          {targets.map((d) => (
            <option key={d.key} value={d.key}>{d.label}{d.currency ? ` · ${currencyLabel(d.currency)}` : ''}</option>
          ))}
        </select>
      </label>
      <div className="form-row">
        <input placeholder="Amount" type="number" inputMode="decimal" min="0" value={amount} onChange={(e) => setAmount(e.target.value)} />
        {from.currency ? (
          <span className="fixed-currency">{currencyLabel(from.currency)}</span>
        ) : (
          <select value={fromCurrency} onChange={(e) => setPicked(e.target.value)} aria-label="Currency">
            {Object.keys(CURRENCY_CODES).map((c) => <option key={c} value={c}>{currencyLabel(c)}</option>)}
          </select>
        )}
        <button className="add-btn" onClick={submit} disabled={busy}>Move</button>
      </div>
      {allowRepeat && from.kind === 'month' && to.kind === 'account' && (
        <label className="repeat-toggle">
          <input type="checkbox" checked={repeat} onChange={(e) => setRepeat(e.target.checked)} /> Repeat every month
        </label>
      )}
      {fromCurrency !== toCurrency && amt > 0 && converted !== null && (
        <p className="hint">Arrives as about {round2(converted).toLocaleString()} {toCurrency}</p>
      )}
      {!!error && <p className="error-text">{error}</p>}
    </div>
  );
}
