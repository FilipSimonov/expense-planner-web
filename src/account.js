import { supabase } from './supabaseClient';
import { TERMS_VERSION } from './legal/config';

export const acceptanceData = () => ({
  accepted_terms_version: TERMS_VERSION,
  accepted_terms_at: new Date().toISOString(),
  age_confirmed: true,
});

export async function downloadMyData() {
  const tables = ['months', 'income', 'expenses', 'savings_accounts', 'transfers', 'recurring_items', 'user_settings'];
  const { data: userData, error: userError } = await supabase.auth.getUser();
  if (userError) throw userError;
  const { email, created_at, user_metadata } = userData.user;
  const out = { exported_at: new Date().toISOString(), account: { email, created_at, ...user_metadata } };

  for (const table of tables) {
    const rows = [];
    // Supabase returns at most 1000 rows per request.
    for (let from = 0; ; from += 1000) {
      const order = table === 'user_settings' ? 'user_id' : 'id';
      const { data, error } = await supabase.from(table).select('*').order(order).range(from, from + 999);
      if (error) throw error;
      rows.push(...data);
      if (data.length < 1000) break;
    }
    out[table] = rows;
  }

  const url = URL.createObjectURL(new Blob([JSON.stringify(out, null, 2)], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'expense-planner-data.json';
  link.click();
  URL.revokeObjectURL(url);
}

export async function deleteMyAccount() {
  const { error } = await supabase.rpc('delete_my_account');
  if (error) throw error;
  // The login no longer exists on the server, so only clear this browser.
  await supabase.auth.signOut({ scope: 'local' });
  window.location.href = '/';
}
