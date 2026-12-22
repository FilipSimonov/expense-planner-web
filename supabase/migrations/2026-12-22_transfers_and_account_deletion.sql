-- Run once in Supabase: SQL Editor -> New query -> paste -> Run.
-- Safe to run again. Run it BEFORE deploying the matching app version.

-- The app already saves a currency per entry; make sure the columns exist.
alter table income add column if not exists currency text not null default 'USD';
alter table expenses add column if not exists currency text not null default 'USD';
alter table savings_accounts add column if not exists currency text not null default 'USD';

-- Money moved between this month's income, rolled-over savings and accounts.
create table if not exists transfers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  month_id uuid references months (id) on delete cascade, -- only set when from_kind = 'month'
  from_kind text not null check (from_kind in ('month', 'rollover', 'account')),
  to_kind text not null check (to_kind in ('rollover', 'account')),
  from_account_id uuid references savings_accounts (id) on delete set null,
  to_account_id uuid references savings_accounts (id) on delete set null,
  from_label text not null,
  to_label text not null,
  amount numeric not null check (amount > 0),
  currency text not null,
  to_amount numeric not null check (to_amount > 0),
  to_currency text not null,
  created_at timestamptz not null default now(),
  check ((from_kind = 'month') = (month_id is not null))
);

alter table transfers enable row level security;
grant select, insert, delete on transfers to authenticated;
drop policy if exists "own transfers" on transfers;
create policy "own transfers" on transfers for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Balances and the transfer record change together or not at all.
-- These run with the caller's permissions, so Row Level Security still applies.
create or replace function create_transfer(
  p_from_kind text, p_from_account uuid, p_month uuid,
  p_to_kind text, p_to_account uuid,
  p_amount numeric, p_currency text,
  p_to_amount numeric, p_to_currency text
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
                         from_label, to_label, amount, currency, to_amount, to_currency)
  values (case when p_from_kind = 'month' then p_month end, p_from_kind, p_to_kind,
          case when p_from_kind = 'account' then p_from_account end,
          case when p_to_kind = 'account' then p_to_account end,
          v_from_label, v_to_label, p_amount, p_currency, p_to_amount, p_to_currency);
end;
$$;

create or replace function delete_transfer(p_id uuid) returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  t transfers%rowtype;
begin
  delete from transfers where id = p_id returning * into t;
  if not found then return; end if;

  if t.to_kind = 'account' then
    if t.to_account_id is null then
      -- Money from a month can always go back to that month.
      if t.from_kind <> 'month' then
        raise exception 'Cannot undo: the destination account was deleted';
      end if;
    else
      update savings_accounts set amount = amount - t.to_amount
        where id = t.to_account_id and currency = t.to_currency and amount >= t.to_amount;
      if not found then
        raise exception 'Cannot undo: the destination account no longer holds that amount in that currency';
      end if;
    end if;
  end if;

  if t.from_kind = 'account' then
    update savings_accounts set amount = amount + t.amount
      where id = t.from_account_id and currency = t.currency;
    if not found then
      raise exception 'Cannot undo: the source account was deleted or changed currency';
    end if;
  end if;
end;
$$;

revoke all on function create_transfer(text, uuid, uuid, text, uuid, numeric, text, numeric, text) from public, anon;
revoke all on function delete_transfer(uuid) from public, anon;
grant execute on function create_transfer(text, uuid, uuid, text, uuid, numeric, text, numeric, text) to authenticated;
grant execute on function delete_transfer(uuid) to authenticated;

-- "Delete my account": removes the signed-in user's login. Every table
-- references auth.users with "on delete cascade", so their data goes with it.
-- It takes no arguments, so a user can only ever delete themselves.
create or replace function delete_my_account() returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Not signed in';
  end if;
  delete from auth.users where id = auth.uid();
end;
$$;

revoke all on function delete_my_account() from public, anon;
grant execute on function delete_my_account() to authenticated;
