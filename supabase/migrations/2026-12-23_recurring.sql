-- Run once in Supabase: SQL Editor -> New query -> paste -> Run.
-- Safe to run again. Run it BEFORE deploying the matching app version.
-- Needs 2026-12-22_transfers_and_account_deletion.sql to have been run first.

-- Income, expenses and moves to accounts that repeat every month. Each active
-- item is copied into a new month when the previous month is closed.
create table if not exists recurring_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null,
  category text not null,
  note text default '', -- copied to income.source / expenses.note
  amount numeric not null check (amount > 0),
  currency text not null default 'USD',
  active boolean not null default true,
  created_at timestamptz not null default now()
);

-- Moves to accounts: the destination. Deleting the account stops the move.
alter table recurring_items add column if not exists to_account_id uuid references savings_accounts (id) on delete cascade;
alter table recurring_items drop constraint if exists recurring_items_kind_check;
alter table recurring_items add constraint recurring_items_kind_check check (kind in ('income', 'expense', 'transfer'));

alter table recurring_items enable row level security;
grant select, insert, update, delete on recurring_items to authenticated;
drop policy if exists "own recurring_items" on recurring_items;
create policy "own recurring_items" on recurring_items for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Entries created from a recurring item point back to it. Deleting the item
-- keeps the entries already added. At most one copy per item per month.
alter table income add column if not exists recurring_id uuid references recurring_items (id) on delete set null;
alter table expenses add column if not exists recurring_id uuid references recurring_items (id) on delete set null;
alter table transfers add column if not exists recurring_id uuid references recurring_items (id) on delete set null;
create unique index if not exists income_month_recurring on income (month_id, recurring_id);
create unique index if not exists expenses_month_recurring on expenses (month_id, recurring_id);
create unique index if not exists transfers_month_recurring on transfers (month_id, recurring_id);

-- create_transfer gains an optional p_recurring. A recurring move that was
-- already made this month is skipped instead of being made twice.
drop function if exists create_transfer(text, uuid, uuid, text, uuid, numeric, text, numeric, text);
create or replace function create_transfer(
  p_from_kind text, p_from_account uuid, p_month uuid,
  p_to_kind text, p_to_account uuid,
  p_amount numeric, p_currency text,
  p_to_amount numeric, p_to_currency text,
  p_recurring uuid default null
) returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_from_label text;
  v_to_label text;
begin
  if p_amount is null or p_amount <= 0 or p_to_amount is null or p_to_amount <= 0 then
    raise exception 'Enter a valid amount';
  end if;
  if p_from_kind = 'rollover' and p_to_kind = 'rollover' then
    raise exception 'Choose two different places';
  end if;
  if p_from_kind = 'account' and p_to_kind = 'account' and p_from_account = p_to_account then
    raise exception 'Choose two different accounts';
  end if;
  if p_currency = p_to_currency and p_amount <> p_to_amount then
    raise exception 'Amounts must match when the currency is the same';
  end if;
  if p_recurring is not null then
    perform 1 from transfers where month_id = p_month and recurring_id = p_recurring;
    if found then return; end if;
  end if;

  if p_from_kind = 'account' then
    update savings_accounts set amount = amount - p_amount
      where id = p_from_account and currency = p_currency and amount >= p_amount
      returning label into v_from_label;
    if not found then raise exception 'Not enough money in that account'; end if;
  elsif p_from_kind = 'month' then
    perform 1 from months where id = p_month and not closed;
    if not found then raise exception 'That month is closed'; end if;
    v_from_label := 'This month''s income';
  else
    v_from_label := 'Rolled-over savings';
  end if;

  if p_to_kind = 'account' then
    update savings_accounts set amount = amount + p_to_amount
      where id = p_to_account and currency = p_to_currency
      returning label into v_to_label;
    if not found then raise exception 'Destination account not found'; end if;
  else
    v_to_label := 'Rolled-over savings';
  end if;

  insert into transfers (month_id, from_kind, to_kind, from_account_id, to_account_id,
                         from_label, to_label, amount, currency, to_amount, to_currency, recurring_id)
  values (case when p_from_kind = 'month' then p_month end, p_from_kind, p_to_kind,
          case when p_from_kind = 'account' then p_from_account end,
          case when p_to_kind = 'account' then p_to_account end,
          v_from_label, v_to_label, p_amount, p_currency, p_to_amount, p_to_currency, p_recurring);
end;
$$;

revoke all on function create_transfer(text, uuid, uuid, text, uuid, numeric, text, numeric, text, uuid) from public, anon;
grant execute on function create_transfer(text, uuid, uuid, text, uuid, numeric, text, numeric, text, uuid) to authenticated;
