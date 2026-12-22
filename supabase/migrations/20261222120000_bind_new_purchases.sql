-- Bind a purchase to an account that already exists. on_auth_user_change binds purchases made
-- BEFORE the account was confirmed; this covers the other order: a confirmed account (for
-- example a free account from a Clarity Call booking) that buys later with the same email.
-- Same rule as before: only a confirmed email binds, compared case-insensitively.
create or replace function private.bind_purchase_to_account() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.user_id is null and new.email is not null then
    select u.id into new.user_id
      from auth.users u
     where lower(u.email) = lower(new.email) and u.email_confirmed_at is not null
     order by u.email_confirmed_at
     limit 1;
  end if;
  return new;
end;
$$;

revoke all on function private.bind_purchase_to_account() from public;

create trigger orders_bind_account
  before insert on public.orders
  for each row execute function private.bind_purchase_to_account();
create trigger subscriptions_bind_account
  before insert on public.subscriptions
  for each row execute function private.bind_purchase_to_account();
