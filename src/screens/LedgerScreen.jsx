import { useCallback, useEffect, useState, useMemo } from 'react';
import StatCard from '../components/StatCard';
import BudgetDonut from '../components/BudgetDonut';
import { useCurrency } from '../useCurrency';
import { CURRENCY_CODES } from '../currency';
import {
  getCurrentMonth,
  getIncomeForMonth, addIncome, updateIncome, deleteIncome,
  getExpensesForMonth, addExpense, updateExpense, deleteExpense,
  closeMonth, getSavingsAccounts, getTransfers,
  getRecurringItems, addRecurringItem, updateRecurringItem, setRecurringActive, deleteRecurringItem,
  applyRecurringToMonth,
} from '../db';
import TransferForm from '../components/TransferForm';
import TransferList from '../components/TransferList';
import RatesCredit from '../components/RatesCredit';
import { useAction } from '../useAction';
import { formatDayMonth } from '../formatDate';
import { INCOME_CATEGORIES, EXPENSE_CATEGORIES as CATEGORIES, incomeLabel, expenseLabel, accountLabel, MONTH_LABEL } from '../categories';


export default function LedgerScreen({ selectedMonth, onMonthClosed }) {
  const { currency, changeCurrency, fmt, convert, convertBetween, rateError } = useCurrency();
  const [income, setIncome] = useState([]);
  const [expenses, setExpenses] = useState([]);
  const [accounts, setAccounts] = useState([]);
  const [transfers, setTransfers] = useState([]);
  const [recurring, setRecurring] = useState([]);
  const [loading, setLoading] = useState(true);

  const [incCategory, setIncCategory] = useState(INCOME_CATEGORIES[0]);
  const [incSource, setIncSource] = useState('');
  const [incAmount, setIncAmount] = useState('');
  // null = follow the currency selected at the top.
  const [pickedIncCurrency, setIncCurrency] = useState(null);
  const incCurrency = pickedIncCurrency ?? currency;
  const [editingIncomeId, setEditingIncomeId] = useState(null);
  const [incRepeat, setIncRepeat] = useState(false);

  const [expCategory, setExpCategory] = useState(CATEGORIES[0]);
  const [pickedExpCurrency, setExpCurrency] = useState(null);
  const expCurrency = pickedExpCurrency ?? currency;
  const [expAmount, setExpAmount] = useState('');
  const [expNote, setExpNote] = useState('');
  const [editingExpenseId, setEditingExpenseId] = useState(null);
  const [expRepeat, setExpRepeat] = useState(false);

  const [error, setError] = useState('');
  const [incError, setIncError] = useState('');
  const [recError, setRecError] = useState('');
  const [savingIncome, runIncome] = useAction(setIncError);
  const [savingExpense, runExpense] = useAction(setError);
  const [savingRecurring, runRecurring] = useAction(setRecError);

  const reload = useCallback(async (showLoading = true) => {
    if (!selectedMonth) return;
    if (showLoading) setLoading(true);
    const [inc, exp, accs, moves, recs] = await Promise.all([
      getIncomeForMonth(selectedMonth.id),
      getExpensesForMonth(selectedMonth.id),
      getSavingsAccounts(),
      getTransfers(),
      getRecurringItems(),
    ]);
    setAccounts(accs);
    setRecurring(recs);
    setTransfers(moves.filter((t) => t.month_id === selectedMonth.id));
    setIncome(inc);
    setExpenses(exp);
    if (showLoading) setLoading(false);
  }, [selectedMonth]);

  useEffect(() => { reload(); }, [reload]);

  useEffect(() => {
    if (editingIncomeId) {
      const item = income.find(i => i.id === editingIncomeId);
      if (item) setIncAmount(String(item.amount));
    }
  }, [income, editingIncomeId]);

  useEffect(() => {
    if (editingExpenseId) {
      const item = expenses.find(e => e.id === editingExpenseId);
      if (item) setExpAmount(String(item.amount));
    }
  }, [expenses, editingExpenseId]);

  const incomeTotal = income.reduce((s, r) => s + convert(Number(r.amount), r.currency || 'USD'), 0);
  const expenseTotal = expenses.reduce((s, r) => s + convert(Number(r.amount), r.currency || 'USD'), 0);
  const movedTotal = transfers.reduce((s, t) => s + convert(Number(t.amount), t.currency), 0);
  const balance = incomeTotal - expenseTotal - movedTotal;
  // Income, then expenses, then moves; within each, by category in the order the
  // category chips show them, and the biggest amount first within a category.
  const KIND_ORDER = { income: 0, expense: 1, transfer: 2 };
  const categoryRank = (item) => {
    const list = item.kind === 'income' ? INCOME_CATEGORIES : item.kind === 'expense' ? CATEGORIES : [];
    const i = list.indexOf(item.category);
    return i === -1 ? list.length : i;
  };
  const sortedRecurring = [...recurring].sort((a, b) =>
    KIND_ORDER[a.kind] - KIND_ORDER[b.kind]
    || categoryRank(a) - categoryRank(b)
    || a.category.localeCompare(b.category)
    || convert(Number(b.amount), b.currency || 'USD') - convert(Number(a.amount), a.currency || 'USD'));
  const accountTargets = accounts.map((a) => ({ key: a.id, id: a.id, kind: 'account', label: accountLabel(a.label), currency: a.currency || 'USD' }));

  const resetIncomeForm = () => { setIncCategory(INCOME_CATEGORIES[0]); setIncSource(''); setIncAmount(''); setIncCurrency(null); setIncRepeat(false); setEditingIncomeId(null); };
  const resetExpenseForm = () => { setExpAmount(''); setExpNote(''); setExpCategory(CATEGORIES[0]); setExpCurrency(null); setExpRepeat(false); setEditingExpenseId(null); };

  const onStartEditIncome = (item) => {
    setEditingIncomeId(item.id);
    setIncCategory(item.category);
    setIncSource(item.source || '');
    setIncAmount(String(item.amount));
    setIncCurrency(item.currency || 'USD');
    setIncRepeat(!!item.recurring_id);
  };
  const onStartEditExpense = (item) => {
    setEditingExpenseId(item.id);
    setExpCategory(item.category);
    setExpAmount(String(item.amount));
    setExpNote(item.note || '');
    setExpCurrency(item.currency || 'USD');
    setExpRepeat(!!item.recurring_id);
  };

  // Makes the recurring item match the "Repeat every month" checkbox. Returns the
  // recurring_id to save on the entry, or undefined to leave it as it is.
  const syncRecurring = async (kind, currentId, wanted, values) => {
    if (selectedMonth.closed) return undefined;
    if (wanted && currentId) { await updateRecurringItem(currentId, values); return undefined; }
    if (wanted) return (await addRecurringItem({ kind, ...values })).id;
    if (currentId) { await deleteRecurringItem(currentId); return null; }
    return undefined;
  };

  // If saving the entry fails, remove the recurring item that was just created for it.
  const saveEntry = async (newRecurringId, save) => {
    try {
      await save();
    } catch (err) {
      if (newRecurringId) await deleteRecurringItem(newRecurringId);
      throw err;
    }
  };

  const onSaveIncome = () => {
    const amt = parseFloat(incAmount);
    if (isNaN(amt) || amt <= 0) { setIncError('Enter a valid amount'); return; }
    runIncome(async () => {
      const current = income.find((i) => i.id === editingIncomeId);
      const recId = await syncRecurring('income', current?.recurring_id, incRepeat,
        { category: incCategory, note: incSource.trim(), amount: amt, currency: incCurrency });
      await saveEntry(recId, () => (editingIncomeId
        ? updateIncome(editingIncomeId, incCategory, incSource.trim(), amt, incCurrency, recId)
        : addIncome(selectedMonth.id, incCategory, incSource.trim(), amt, incCurrency, recId)));
      resetIncomeForm();
      await reload(false);
    });
  };

  const onSaveExpense = () => {
    const amt = parseFloat(expAmount);
    if (isNaN(amt) || amt <= 0) { setError('Enter a valid amount'); return; }
    runExpense(async () => {
      const current = expenses.find((e) => e.id === editingExpenseId);
      const recId = await syncRecurring('expense', current?.recurring_id, expRepeat,
        { category: expCategory, note: expNote.trim(), amount: amt, currency: expCurrency });
      await saveEntry(recId, () => (editingExpenseId
        ? updateExpense(editingExpenseId, expCategory, amt, expNote.trim(), expCurrency, recId)
        : addExpense(selectedMonth.id, expCategory, amt, expNote.trim(), expCurrency, recId)));
      resetExpenseForm();
      await reload(false);
    });
  };

  const onDeleteIncome = (item) => {
    if (!window.confirm(`Delete ${incomeLabel(item.category)} ${fmt(item.amount, item.currency || 'USD')}?`)) return;
    runIncome(async () => {
      await deleteIncome(item.id);
      if (editingIncomeId === item.id) resetIncomeForm();
      await reload(false);
    });
  };

  const onDeleteExpense = (item) => {
    if (!window.confirm(`Delete ${expenseLabel(item.category)} ${fmt(item.amount, item.currency || 'USD')}?`)) return;
    runExpense(async () => {
      await deleteExpense(item.id);
      if (editingExpenseId === item.id) resetExpenseForm();
      await reload(false);
    });
  };

  const onCloseMonth = async () => {
    if (!selectedMonth) return;

    if (selectedMonth.closed) {
      const current = await getCurrentMonth();
      if (onMonthClosed) {
        onMonthClosed(current);
      } else {
        reload(false);
      }
      return;
    }

    const ok = window.confirm(
      `Close ${selectedMonth?.label}? This archives it and rolls the ${balance < 0 ? 'shortfall' : 'leftover'} into savings. You can undo this from History if you haven't added anything to the new month yet.`
    );
    if (!ok) return;
    const newMonth = await closeMonth();
    let failed = [];
    try {
      failed = await applyRecurringToMonth(newMonth.id, convertBetween);
    } catch (err) {
      console.error('Adding recurring items failed:', err);
      window.alert("The month was closed, but recurring items couldn't be added. Add them by hand for now.");
    }
    if (failed.length) {
      window.alert(`${failed.length} recurring move${failed.length > 1 ? 's' : ''} to accounts couldn't be made (exchange rates unavailable or the account changed). Add ${failed.length > 1 ? 'them' : 'it'} by hand under "Move to accounts".`);
    }
    if (newMonth && onMonthClosed) {
      onMonthClosed(newMonth);
    } else {
      reload(false);
    }
  };

  if (!selectedMonth) return <div className="screen">Please select a month.</div>;
  if (loading) return <div className="screen">Loading…</div>;

  return (
    <div className="screen">
      <div className="top-bar">
        <h1 style={{ fontSize: 22, marginBottom: 2 }}>Expense Planner</h1>
        <p className="hint month-label">{selectedMonth?.label}</p>
        <div className="currency-row">
          {Object.keys(CURRENCY_CODES).map((c) => (
            <button key={c} className={`chip ${c === currency ? 'active' : ''}`} onClick={() => changeCurrency(c)}>{CURRENCY_CODES[c]} ({c})</button>
          ))}
        </div>
      </div>

      <div className="stats-row">
        <div className="stats-col">
          <StatCard label="Income" value={fmt(incomeTotal)} color="#3B6D11" />
          <StatCard label="Expenses" value={fmt(expenseTotal)} color="#993C1D" />
          <StatCard label="Moved to accounts" value={fmt(movedTotal)} color="#2F6F5E" />
          <StatCard label="Balance" value={fmt(balance)} color={balance < 0 ? '#993C1D' : '#1F2A24'} />
        </div>
        <BudgetDonut incomeTotal={incomeTotal} expenses={expenses} fmt={fmt} convert={convert} currency={currency} />
      </div>
      {rateError && <p className="hint" style={{ marginTop: -8, marginBottom: 12 }}>Couldn't fetch live exchange rates — showing {currency !== '$' ? 'home-currency' : 'unconverted'} amounts.</p>}

      <div className="section">
        <h2>Income</h2>
        <p className="hint">Click an entry to edit it</p>
        {income.length === 0 && <p className="empty">No income logged yet.</p>}
        {income.map((item) => (
          <button key={item.id} className="row-item" onClick={() => onStartEditIncome(item)}>
            <span><span className="entry-date">{formatDayMonth(item.created_at)}</span>{item.recurring_id && <span className="recurring-mark" title="Repeats every month">↻</span>}{incomeLabel(item.category)}{item.source ? ` — ${item.source}` : ''}</span>
            <span className="row-right">
              <span>{fmt(item.amount, item.currency || 'USD')}</span>
              <span
                role="button" tabIndex={0} className="remove-btn"
                onClick={(e) => { e.stopPropagation(); onDeleteIncome(item); }}
              >×</span>
            </span>
          </button>
        ))}
        <div className="category-row">
          {INCOME_CATEGORIES.map((c) => (
            <button key={c} className={`chip pill ${c === incCategory ? 'active' : ''}`} onClick={() => setIncCategory(c)}>{incomeLabel(c)}</button>
          ))}
        </div>
        <div className="form-row">
          <input placeholder="Note (optional)" value={incSource} onChange={(e) => setIncSource(e.target.value)} />
          <input placeholder="Amount" type="number" inputMode="decimal" value={incAmount} onChange={(e) => setIncAmount(e.target.value)} />
          <select value={incCurrency} onChange={(e) => setIncCurrency(e.target.value)} style={{ padding: '4px', borderRadius: '4px' }}>
            {Object.entries(CURRENCY_CODES).map(([code, symbol]) => (
              <option key={code} value={code}>{symbol} ({code})</option>
            ))}
          </select>
          <button className="add-btn" onClick={onSaveIncome} disabled={savingIncome}>{editingIncomeId ? 'Save' : 'Add'}</button>
        </div>
        {!selectedMonth.closed && (
          <label className="repeat-toggle">
            <input type="checkbox" checked={incRepeat} onChange={(e) => setIncRepeat(e.target.checked)} /> Repeat every month
          </label>
        )}
        {editingIncomeId && <button className="cancel-edit" onClick={resetIncomeForm}>Cancel edit</button>}
        {!!incError && <p className="error-text">{incError}</p>}
      </div>

      <div className="section">
        <h2>Expenses</h2>
        <p className="hint">Click an entry to edit it</p>
        {expenses.length === 0 && <p className="empty">No expenses logged yet.</p>}
        {expenses.map((item) => (
          <button key={item.id} className="row-item" onClick={() => onStartEditExpense(item)}>
            <span><span className="entry-date">{formatDayMonth(item.created_at)}</span>{item.recurring_id && <span className="recurring-mark" title="Repeats every month">↻</span>}{expenseLabel(item.category)}{item.note ? ` — ${item.note}` : ''}</span>
            <span className="row-right">
              <span>{fmt(item.amount, item.currency || 'USD')}</span>
              <span
                role="button" tabIndex={0} className="remove-btn"
                onClick={(e) => { e.stopPropagation(); onDeleteExpense(item); }}
              >×</span>
            </span>
          </button>
        ))}
        <div className="category-row">
          {CATEGORIES.map((c) => (
            <button key={c} className={`chip pill ${c === expCategory ? 'active' : ''}`} onClick={() => setExpCategory(c)}>{expenseLabel(c)}</button>
          ))}
        </div>
        <div className="form-row">
          <input placeholder="Note (optional)" value={expNote} onChange={(e) => setExpNote(e.target.value)} />
          <input placeholder="Amount" type="number" inputMode="decimal" value={expAmount} onChange={(e) => setExpAmount(e.target.value)} />
          <select value={expCurrency} onChange={(e) => setExpCurrency(e.target.value)} style={{ padding: '4px', borderRadius: '4px' }}>
            {Object.entries(CURRENCY_CODES).map(([code, symbol]) => (
              <option key={code} value={code}>{symbol} ({code})</option>
            ))}
          </select>
          <button className="add-btn" onClick={onSaveExpense} disabled={savingExpense}>{editingExpenseId ? 'Save' : 'Add'}</button>
        </div>
        {!selectedMonth.closed && (
          <label className="repeat-toggle">
            <input type="checkbox" checked={expRepeat} onChange={(e) => setExpRepeat(e.target.checked)} /> Repeat every month
          </label>
        )}
        {editingExpenseId && <button className="cancel-edit" onClick={resetExpenseForm}>Cancel edit</button>}
        {!!error && <p className="error-text">{error}</p>}
      </div>

      {recurring.length > 0 && (
        <div className="section">
          <h2>Recurring</h2>
          <p className="hint">Added automatically to each new month. Deleting one here doesn't remove entries already added.</p>
          {sortedRecurring.map((item) => (
            <div key={item.id} className={`row-item recurring-row ${item.active ? '' : 'paused'}`}>
              <span>
                {item.kind === 'income' && incomeLabel(item.category)}
                {item.kind === 'expense' && expenseLabel(item.category)}
                {item.kind === 'transfer' && `→ ${accountLabel(accounts.find((a) => a.id === item.to_account_id)?.label || '')}`}
                {item.note ? ` — ${item.note}` : ''}
              </span>
              <span className="row-right">
                <span style={{ color: { income: '#3B6D11', expense: '#993C1D', transfer: '#2F6F5E' }[item.kind] }}>
                  {{ income: '+', expense: '−', transfer: '' }[item.kind]}{fmt(item.amount, item.currency || 'USD')}
                </span>
                <button className="chip" disabled={savingRecurring}
                  onClick={() => runRecurring(async () => { await setRecurringActive(item.id, !item.active); await reload(false); })}>
                  {item.active ? 'Pause' : 'Resume'}
                </button>
                <span
                  role="button" tabIndex={0} className="remove-btn"
                  onClick={() => {
                    if (!window.confirm('Stop repeating this every month?')) return;
                    runRecurring(async () => { await deleteRecurringItem(item.id); await reload(false); });
                  }}
                >×</span>
              </span>
            </div>
          ))}
          {!!recError && <p className="error-text">{recError}</p>}
        </div>
      )}

      {(!selectedMonth.closed || transfers.length > 0) && (
        <div className="section">
          <h2>Move to accounts</h2>
          <p className="hint">Put part of this month's income into one of your accounts. It isn't counted as an expense. To move money between accounts, use Savings and Accounts.</p>
          <TransferList transfers={transfers} onChange={() => reload(false)} />
          {!selectedMonth.closed && (
            <TransferForm
              sources={[{ key: 'month', kind: 'month', label: MONTH_LABEL, available: balance }]}
              destinations={accountTargets}
              monthId={selectedMonth.id}
              currency={currency} convert={convert} convertBetween={convertBetween} fmt={fmt}
              onDone={() => reload(false)}
              allowRepeat
            />
          )}
        </div>
      )}

      <div className="savings-row">
        <div>
          <span className="label" style={{ display: 'block' }}>This month, so far</span>
          <span className="value" style={{ color: balance < 0 ? '#993C1D' : '#1F2A24' }}>{fmt(balance)}</span>
        </div>
        <button className="close-btn" onClick={onCloseMonth}>
          {selectedMonth?.closed ? 'Return to current month' : 'Close month'}
        </button>
      </div>
      <RatesCredit />
    </div>
  );
}


