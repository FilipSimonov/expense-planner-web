import { supabase } from './supabaseClient';
import { CURRENCY_CODES } from './currency';

export async function getCurrentMonth() {
  const { data, error } = await supabase
    .from('months')
    .select('id, label, closed, closed_at, created_at')
    .eq('closed', false)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  if (data) return data;

  // First-ever login: create the first month row.
  const label = new Date().toLocaleString('default', { month: 'long', year: 'numeric' });
  const { data: created, error: insertError } = await supabase
    .from('months')
    .insert({ label })
    .select()
    .single();
  if (insertError) throw insertError;
  return created;
}

export async function getClosedMonths() {
  const { data, error } = await supabase
    .from('months')
    .select('id, label, closed, closed_at, created_at')
    .eq('closed', true)
    .order('created_at', { ascending: false });
  if (error) throw error;
  return data;
}

export async function getLastThreeMonths() {
  const current = await getCurrentMonth();
  const closed = await getClosedMonths();
  
  const months = [current];
  if (closed.length > 0) {
    months.push(...closed.slice(0, 2));
  }
  
  return months;
}

export async function getIncomeForMonth(monthId) {
  const { data, error } = await supabase.from('income').select('*').eq('month_id', monthId).order('created_at', { ascending: false });
  if (error) throw error;
  return data;
}

export async function addIncome(monthId, category, source, amount, currency, recurringId = null) {
  const row = { month_id: monthId, category, source, amount, currency };
  if (recurringId) row.recurring_id = recurringId;
  const { error } = await supabase.from('income').insert(row);
  if (error) throw error;
}

// recurringId: leave undefined to keep the current link, or pass an id / null to change it.
export async function updateIncome(id, category, source, amount, currency, recurringId) {
  const row = { category, source, amount, currency };
  if (recurringId !== undefined) row.recurring_id = recurringId;
  const { error } = await supabase.from('income').update(row).eq('id', id);
  if (error) throw error;
}

export async function deleteIncome(id) {
  const { error } = await supabase.from('income').delete().eq('id', id);
  if (error) throw error;
}

export async function getExpensesForMonth(monthId) {
  const { data, error } = await supabase.from('expenses').select('*').eq('month_id', monthId).order('created_at', { ascending: false });
  if (error) throw error;
  return data;
}

export async function addExpense(monthId, category, amount, note, currency, recurringId = null) {
  const row = { month_id: monthId, category, amount, note, currency };
  if (recurringId) row.recurring_id = recurringId;
  const { error } = await supabase.from('expenses').insert(row);
  if (error) throw error;
}

// recurringId: leave undefined to keep the current link, or pass an id / null to change it.
export async function updateExpense(id, category, amount, note, currency, recurringId) {
  const row = { category, amount, note, currency };
  if (recurringId !== undefined) row.recurring_id = recurringId;
  const { error } = await supabase.from('expenses').update(row).eq('id', id);
  if (error) throw error;
}

export async function deleteExpense(id) {
  const { error } = await supabase.from('expenses').delete().eq('id', id);
  if (error) throw error;
}

export async function getMonthData(monthId) {
  const [income, expenses] = await Promise.all([getIncomeForMonth(monthId), getExpensesForMonth(monthId)]);
  return { income, expenses };
}



export async function getSavingsAccounts() {
  const { data, error } = await supabase.from('savings_accounts').select('*').order('created_at', { ascending: false });
  if (error) throw error;
  return data;
}

export async function addSavingsAccount(label, amount, currency) {
  const { error } = await supabase.from('savings_accounts').insert({ label, amount, currency });
  if (error) throw error;
}

export async function updateSavingsAccount(id, label, amount, currency) {
  const { error } = await supabase.from('savings_accounts').update({ label, amount, currency }).eq('id', id);
  if (error) throw error;
}

export async function deleteSavingsAccount(id) {
  const { error } = await supabase.from('savings_accounts').delete().eq('id', id);
  if (error) throw error;
}

export async function getSavingsAccountsTotal() {
  return getSavingsAccounts();
}

export async function getSavingsTotal() {
  const closedMonths = await getClosedMonths();
  return await Promise.all(closedMonths.map(async (m) => {
    const [income, expenses] = await Promise.all([
      getIncomeForMonth(m.id),
      getExpensesForMonth(m.id)
    ]);

    const aggregateByCurrency = (items) => {
      return items.reduce((acc, item) => {
        const curr = item.currency || 'USD';
        acc[curr] = (acc[curr] || 0) + Number(item.amount);
        return acc;
      }, {});
    };

    return {
      monthId: m.id,
      incomeTotals: aggregateByCurrency(income),
      expenseTotals: aggregateByCurrency(expenses)
    };
  }));
}

function nextMonthLabel(label) {
  const monthNames = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December',
  ];
  const [name, yearStr] = label.split(' ');
  let idx = monthNames.indexOf(name) + 1;
  let year = parseInt(yearStr, 10);
  if (idx > 11) { idx = 0; year += 1; }
  return `${monthNames[idx]} ${year}`;
}

export async function closeMonth() {
  const current = await getCurrentMonth();
  const { error: closeError } = await supabase
    .from('months')
    .update({ closed: true, closed_at: new Date().toISOString() })
    .eq('id', current.id);
  if (closeError) throw closeError;

  const { data: created, error: insertError } = await supabase.from('months').insert({ label: nextMonthLabel(current.label) }).select().single();
  if (insertError) throw insertError;
  return created;
}

export async function reopenMonth(monthId) {
  const closedMonths = await getClosedMonths();
  if (!closedMonths.length || closedMonths[0].id !== monthId) return false;

  const current = await getCurrentMonth();
  const [currentIncome, currentExpenses] = await Promise.all([getIncomeForMonth(current.id), getExpensesForMonth(current.id)]);
  // Entries copied from recurring items don't count: deleting the month removes them too.
  const added = (rows) => rows.some((r) => !r.recurring_id);
  if (added(currentIncome) || added(currentExpenses)) return false;
  // Deleting the new month would also delete transfers made from it.
  const transfers = (await getTransfers()).filter((t) => t.month_id === current.id);
  if (added(transfers)) return false;
  // Recurring moves were made automatically: undo them so the accounts get the money back.
  for (const t of transfers) await deleteTransfer(t.id);

  const { error: deleteError } = await supabase.from('months').delete().eq('id', current.id);
  if (deleteError) throw deleteError;

  const { data: reopened, error: reopenError } = await supabase.from('months').update({ closed: false, closed_at: null }).eq('id', monthId).select().single();
  if (reopenError) throw reopenError;
  return reopened;
}

export async function getCurrency() {
  const { data: userData } = await supabase.auth.getUser();
  const userId = userData.user.id;
  const { data, error } = await supabase.from('user_settings').select('currency').eq('user_id', userId).maybeSingle();
  if (error) throw error;
  if (data) return data.currency;
  await supabase.from('user_settings').insert({ user_id: userId, currency: 'USD' });
  return 'USD';
}

export async function setCurrency(currency) {
  const { data: userData } = await supabase.auth.getUser();
  const userId = userData.user.id;
  const { error } = await supabase.from('user_settings').upsert({ user_id: userId, currency });
  if (error) throw error;
}

export async function getTransfers() {
  const { data, error } = await supabase.from('transfers').select('*').order('created_at', { ascending: false });
  // Table missing: the SQL migration hasn't been run yet. Keep the rest of the app usable.
  if (error && (error.code === '42P01' || error.code === 'PGRST205')) return [];
  if (error) throw error;
  return data;
}

export async function createTransfer({ from, to, monthId, amount, currency, toAmount, toCurrency, recurringId = null }) {
  const params = {
    p_from_kind: from.kind,
    p_from_account: from.id ?? null,
    p_month: from.kind === 'month' ? monthId : null,
    p_to_kind: to.kind,
    p_to_account: to.id ?? null,
    p_amount: amount,
    p_currency: currency,
    p_to_amount: toAmount,
    p_to_currency: toCurrency,
  };
  // Only sent when set, so ordinary moves keep working before the recurring migration runs.
  if (recurringId) params.p_recurring = recurringId;
  const { error } = await supabase.rpc('create_transfer', params);
  if (error) throw error;
}

export async function getRecurringItems() {
  const { data, error } = await supabase.from('recurring_items').select('*').order('created_at', { ascending: true });
  // Table missing: the SQL migration hasn't been run yet. Keep the rest of the app usable.
  if (error && (error.code === '42P01' || error.code === 'PGRST205')) return [];
  if (error) throw error;
  return data;
}

export async function addRecurringItem({ kind, category, note = '', amount, currency, toAccountId = null }) {
  const row = { kind, category, note, amount, currency };
  if (toAccountId) row.to_account_id = toAccountId;
  const { data, error } = await supabase.from('recurring_items').insert(row).select().single();
  if (error) throw error;
  return data;
}

export async function updateRecurringItem(id, { category, note = '', amount, currency }) {
  const { error } = await supabase.from('recurring_items').update({ category, note, amount, currency }).eq('id', id);
  if (error) throw error;
}

export async function setRecurringActive(id, active) {
  const { error } = await supabase.from('recurring_items').update({ active }).eq('id', id);
  if (error) throw error;
}

export async function deleteRecurringItem(id) {
  const { error } = await supabase.from('recurring_items').delete().eq('id', id);
  if (error) throw error;
}

// Copies every active recurring income and expense into the month. Safe to run
// twice: an item already added to this month is skipped. Repeating moves to
// accounts are only marked as waiting; runWaitingMoves makes them once the
// month's income covers them.
export async function applyRecurringToMonth(monthId) {
  const items = (await getRecurringItems()).filter((r) => r.active);
  const base = (r) => ({ month_id: monthId, recurring_id: r.id, category: r.category, amount: r.amount, currency: r.currency });
  const income = items.filter((r) => r.kind === 'income').map((r) => ({ ...base(r), source: r.note || '' }));
  const expenses = items.filter((r) => r.kind === 'expense').map((r) => ({ ...base(r), note: r.note || '' }));
  const opts = { onConflict: 'month_id,recurring_id', ignoreDuplicates: true };
  if (income.length) {
    const { error } = await supabase.from('income').upsert(income, opts);
    if (error) throw error;
  }
  if (expenses.length) {
    const { error } = await supabase.from('expenses').upsert(expenses, opts);
    if (error) throw error;
  }
  await setWaitingMoves(monthId, items.filter((r) => r.kind === 'transfer').map((r) => r.id));
}

// Which repeating moves haven't been made yet, kept in the user's profile so no
// database change is needed: { month, ids }.
export async function getWaitingMoves(monthId) {
  const { data, error } = await supabase.auth.getUser();
  if (error) throw error;
  const waiting = data.user.user_metadata?.waiting_moves;
  return waiting?.month === monthId ? waiting.ids : [];
}

export async function setWaitingMoves(monthId, ids) {
  const { error } = await supabase.auth.updateUser({ data: { waiting_moves: { month: monthId, ids } } });
  if (error) throw error;
}

// Makes the waiting moves that the month's balance now covers. convertBetween
// returns null without exchange rates, and such a move keeps waiting.
export async function runWaitingMoves(monthId, convertBetween) {
  const waiting = await getWaitingMoves(monthId);
  if (!waiting.length) return { made: 0, waiting };
  const [items, accounts, income, expenses, transfers] = await Promise.all([
    getRecurringItems(), getSavingsAccounts(),
    getIncomeForMonth(monthId), getExpensesForMonth(monthId), getTransfers(),
  ]);
  const moved = transfers.filter((t) => t.month_id === monthId);
  const left = [];
  let made = 0;
  for (const id of waiting) {
    const r = items.find((i) => i.id === id);
    if (!r || moved.some((t) => t.recurring_id === id)) continue; // deleted or already made
    const account = accounts.find((a) => a.id === r.to_account_id);
    const toCurrency = account?.currency || 'USD';
    const amount = Number(r.amount);
    // Month balance in the move's currency; NaN if something can't be converted.
    const total = (rows) => rows.reduce((s, row) => s + (convertBetween(Number(row.amount), row.currency || 'USD', r.currency) ?? NaN), 0);
    const available = total(income) - total(expenses) - total(moved);
    const converted = convertBetween(amount, r.currency, toCurrency);
    const toAmount = converted == null ? NaN : Math.round(converted * 100) / 100;
    if (!r.active || !account || !(toAmount > 0) || !(available + 0.005 >= amount)) { left.push(id); continue; }
    try {
      await createTransfer({
        from: { kind: 'month' }, to: { kind: 'account', id: account.id }, monthId,
        amount, currency: r.currency, toAmount, toCurrency, recurringId: id,
      });
      moved.push({ amount, currency: r.currency, recurring_id: id });
      made += 1;
    } catch (err) {
      console.error('Recurring move failed:', err);
      left.push(id);
    }
  }
  if (left.length !== waiting.length) await setWaitingMoves(monthId, left);
  return { made, waiting: left };
}

export async function deleteTransfer(id) {
  const { error } = await supabase.rpc('delete_transfer', { p_id: id });
  if (error) throw error;
}
