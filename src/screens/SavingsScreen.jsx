import { useCallback, useEffect, useState, useMemo } from 'react';
import { useCurrency } from '../useCurrency';
import RateNotice from '../components/RateNotice';
import {
  getSavingsAccounts, addSavingsAccount, updateSavingsAccount, deleteSavingsAccount,
  getSavingsTotal, getTransfers, getCurrentMonth, getMonthData,
} from '../db';
import TransferForm from '../components/TransferForm';
import TransferList from '../components/TransferList';
import RatesCredit from '../components/RatesCredit';
import LoadError from '../components/LoadError';
import EntryLabel from '../components/EntryLabel';
import { useAction } from '../useAction';
import { currencyLabel } from '../currency';
import {
  ACCOUNT_ICONS, DEFAULT_ACCOUNT_ICON, splitAccountLabel, accountLabel, ROLLOVER_LABEL, MONTH_LABEL,
} from '../categories';

export default function SavingsScreen() {
  const { fmt, currency, convert, convertBetween, rateError, staleSince } = useCurrency();
  const [transfers, setTransfers] = useState([]);
  const [current, setCurrent] = useState(null);
  const [accounts, setAccounts] = useState([]);
  const [surpluses, setSurpluses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);

  const [label, setLabel] = useState('');
  const [icon, setIcon] = useState(DEFAULT_ACCOUNT_ICON);
  const [amount, setAmount] = useState('');
  // null = follow the currently selected currency.
  const [pickedCurrency, setSelectedCurrency] = useState(null);
  const selectedCurrency = pickedCurrency ?? currency;
  const [editingId, setEditingId] = useState(null);
  const [error, setError] = useState('');
  const [saving, run] = useAction(setError);

    // Loading flag starts true, so later reloads refresh in place without a flash.
  const reload = useCallback(async () => {
    try {
      const month = await getCurrentMonth();
      const [accs, monthSurpluses, moves, monthData] = await Promise.all([
        getSavingsAccounts(),
        getSavingsTotal(),
        getTransfers(),
        getMonthData(month.id),
      ]);
      setTransfers(moves);
      setCurrent({ id: month.id, ...monthData });
      setAccounts(accs);
      setSurpluses(monthSurpluses || []);
      setLoadError(false);
    } catch (err) {
      console.error('Failed to reload savings:', err);
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { reload(); }, [reload]);

  const accountsTotal = useMemo(() => {
    return accounts.reduce((sum, item) => {
      return sum + convert(Number(item.amount), item.currency || 'USD', currency);
    }, 0);
  }, [accounts, convert, currency]);

  // Closed months' leftovers, minus what was moved out, plus what was moved in.
  const monthlySavings = useMemo(() => {
    const sum = (items) => items.reduce((s, r) => s + convert(Number(r.amount), r.currency || 'USD'), 0);
    const closedIds = new Set(surpluses.map((m) => m.monthId));
    const leftovers = surpluses.reduce((total, m) => {
      const incomeTotal = Object.entries(m.incomeTotals || {}).reduce((s, [curr, amt]) => s + convert(amt, curr), 0);
      const expenseTotal = Object.entries(m.expenseTotals || {}).reduce((s, [curr, amt]) => s + convert(amt, curr), 0);
      return total + (incomeTotal - expenseTotal);
    }, 0);
    const movedFromMonths = sum(transfers.filter((t) => closedIds.has(t.month_id)));
    const movedOut = sum(transfers.filter((t) => t.from_kind === 'rollover'));
    const movedIn = transfers
      .filter((t) => t.to_kind === 'rollover')
      .reduce((s, t) => s + convert(Number(t.to_amount), t.to_currency), 0);
    return leftovers - movedFromMonths - movedOut + movedIn;
  }, [surpluses, transfers, convert]);

  const monthAvailable = useMemo(() => {
    if (!current) return 0;
    const sum = (items) => items.reduce((s, r) => s + convert(Number(r.amount), r.currency || 'USD'), 0);
    return sum(current.income) - sum(current.expenses) - sum(transfers.filter((t) => t.month_id === current.id));
  }, [current, transfers, convert]);

  const accountOptions = accounts.map((a) => ({
    key: a.id, id: a.id, kind: 'account', label: accountLabel(a.label), currency: a.currency || 'USD', available: Number(a.amount),
  }));
  const rolloverOption = { key: 'rollover', kind: 'rollover', label: ROLLOVER_LABEL, available: monthlySavings };
  const monthOption = { key: 'month', kind: 'month', label: MONTH_LABEL, available: monthAvailable };

  useEffect(() => {
    if (editingId) {
      const item = accounts.find(a => a.id === editingId);
      if (item) {
        setAmount(String(item.amount));
        setSelectedCurrency(item.currency || currency);
      }
    }
  }, [accounts, editingId, currency]);

  const resetForm = () => { 
    setLabel(''); 
    setIcon(DEFAULT_ACCOUNT_ICON);
    setAmount(''); 
    setSelectedCurrency(null);
    setEditingId(null); 
  };

  const onStartEdit = (item) => {
    setEditingId(item.id);
    const parts = splitAccountLabel(item.label);
    setLabel(parts.name);
    setIcon(parts.icon);
    setAmount(String(item.amount));
    setSelectedCurrency(item.currency || currency);
  };

  const onSave = () => {
    const amt = parseFloat(amount);
    if (!label.trim() || isNaN(amt)) { setError('Enter a name and a valid amount'); return; }
    run(async () => {
      if (editingId) await updateSavingsAccount(editingId, `${icon} ${label.trim()}`, amt, selectedCurrency);
      else await addSavingsAccount(`${icon} ${label.trim()}`, amt, selectedCurrency);
      resetForm();
      await reload();
    });
  };

  const onDelete = (item) => {
    if (!window.confirm(`Delete ${accountLabel(item.label)} (${fmt(item.amount, item.currency || 'USD')})? Any repeating move into it will stop.`)) return;
    run(async () => {
      await deleteSavingsAccount(item.id);
      if (editingId === item.id) resetForm();
      await reload();
    });
  };

  if (loading) return <div className="screen">Loading…</div>;
  if (loadError) return <div className="screen"><LoadError onRetry={reload} /></div>;

  return (
    <div className="screen">
      <h1 style={{ fontSize: 22, marginBottom: 2 }}>Savings and Accounts</h1>
      <p className="hint" style={{ marginBottom: 16 }}>Bank savings, investments, or other money held outside the monthly ledger.</p>
      <RateNotice rateError={rateError} staleSince={staleSince} />

      <div className="savings-stats-row">
        <div className="savings-stat">
          <div className="label">♻️ Rolled over from months</div>
          <div className="value">{fmt(monthlySavings)}</div>
        </div>
        <div className="savings-stat">
          <div className="label">🏦 Other accounts</div>
          <div className="value">{fmt(accountsTotal)}</div>
        </div>
      </div>
      <div className="savings-total-row">
        <span className="label">💰 Combined total</span>
        <span className="value">{fmt(monthlySavings + accountsTotal)}</span>
      </div>

      <div className="section">
        <h2>Transfer money</h2>
        <p className="hint">Updates your records only. No real money is moved.</p>
        <TransferForm
          sources={[...accountOptions, rolloverOption, monthOption]}
          destinations={[...accountOptions, rolloverOption]}
          monthId={current?.id}
          currency={currency} convert={convert} convertBetween={convertBetween} fmt={fmt}
          onDone={reload}
        />
        {transfers.length > 0 && <div className="sub-title" style={{ marginTop: 14 }}>Recent transfers</div>}
        <TransferList transfers={transfers.slice(0, 10)} onChange={reload} />
      </div>

      <div className="section">
        <h2>Accounts</h2>
        <p className="hint">Click an entry to edit it. Add as many as you like.</p>
        {accounts.length === 0 && <p className="empty">Nothing added yet.</p>}
        {Object.entries(accounts.reduce((acc, item) => {
          const curr = item.currency || 'USD';
          if (!acc[curr]) acc[curr] = [];
          acc[curr].push(item);
          return acc;
        }, {})).map(([curr, items]) => (
          <div key={curr} className="currency-group" style={{ marginBottom: 16 }}>
            <h3 style={{ fontSize: 14, color: '#888', marginBottom: 8, textTransform: 'uppercase' }}>{currencyLabel(curr)}</h3>
            {items.map((item) => (
              <button key={item.id} className="row-item" onClick={() => onStartEdit(item)}>
                <EntryLabel title={accountLabel(item.label)} />
                <span className="row-right">
                  <span>{fmt(item.amount, item.currency || curr)}</span>
                  <span role="button" tabIndex={0} className="remove-btn" onClick={(e) => { e.stopPropagation(); onDelete(item); }}>×</span>
                </span>
              </button>
            ))}
          </div>
        ))}
        <div className="form-container" style={{ marginTop: 24, paddingTop: 24, borderTop: '1px solid #eee' }}>
          <div className="category-row" role="group" aria-label="Icon">
            {Object.entries(ACCOUNT_ICONS).map(([i, name]) => (
              <button key={i} type="button" className={`chip pill ${i === icon ? 'active' : ''}`} aria-pressed={i === icon} onClick={() => setIcon(i)}>{i} {name}</button>
            ))}
          </div>
          <div className="form-row">
            <input placeholder="e.g. Emergency fund, Brokerage…" value={label} onChange={(e) => setLabel(e.target.value)} />
          </div>
          <div className="form-row">
            <input placeholder="Amount" type="number" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
            <select value={selectedCurrency} onChange={(e) => setSelectedCurrency(e.target.value)} aria-label="Currency">
              {['USD', 'EUR', 'MKD', 'GBP', 'JPY'].map(c => <option key={c} value={c}>{currencyLabel(c)}</option>)}
            </select>
            <button className="add-btn" onClick={onSave} disabled={saving}>{editingId ? 'Save' : 'Add'}</button>
          </div>
          {editingId && <button className="cancel-edit" onClick={resetForm}>Cancel edit</button>}
        </div>
        {!!error && <p className="error-text">{error}</p>}
      </div>
      <RatesCredit />
    </div>
  );
}
