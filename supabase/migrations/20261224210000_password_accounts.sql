-- Email + password accounts that work before the email is confirmed (owner, 2026-12-24).
--
-- Supabase's "Confirm email" is off, so a new account gets a session at once. That also makes
-- Supabase stamp auth.users.email_confirmed_at on everyone, so it no longer proves anything.
-- The proof now lives in profiles.email_verified_at, and only confirm_my_email() sets it, for a
-- session that came from an emailed link. Purchases bind on that and nothing else: signing up
-- with a client's email shows none of what they bought.
--
-- Someone could also sign up with a client's email first and wait for the client to confirm it.
-- So the first confirmation also needs the account's password, or a new password, which signs
-- every other device out.

alter table public.profiles
  add column email_verified_at timestamptz,
  add column terms_version     text check (char_length(terms_version) <= 40),
  add column terms_accepted_at timestamptz;
grant select (email_verified_at) on public.profiles to authenticated;
comment on column public.profiles.email_verified_at is
  'Set only by confirm_my_email(). auth.users.email_confirmed_at proves nothing while "Confirm email" is off.';

-- ─── A new account: profile, name and the terms it agreed to. No purchases yet. ────────
create or replace function private.on_auth_user_change() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  meta  jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  terms text  := nullif(left(btrim(meta ->> 'terms_version'), 40), '');
begin
  insert into public.profiles (id, email, display_name, terms_version, terms_accepted_at)
  values (new.id, new.email, nullif(left(btrim(meta ->> 'full_name'), 80), ''),
          terms, case when terms is not null then now() end)
  on conflict (id) do update set
    email             = excluded.email,
    -- An account made by a booking has neither until its person signs up.
    display_name      = coalesce(public.profiles.display_name, excluded.display_name),
    terms_version     = coalesce(public.profiles.terms_version, excluded.terms_version),
    terms_accepted_at = coalesce(public.profiles.terms_accepted_at, excluded.terms_accepted_at);
  return new;
end;
$$;

-- With "Confirm email" off, Supabase also applies an email change without checking the new
-- address. The portal has no way to change it, so refuse: the owner does it by hand.
create or replace function private.refuse_email_change() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception 'email_change_not_allowed' using errcode = '42501';
end;
$$;
create trigger on_auth_user_email_locked
  before update of email on auth.users
  for each row when (coalesce(old.email, '') <> '' and new.email is distinct from old.email)
  execute function private.refuse_email_change();

-- ─── Purchases bind to the confirmed account ───────────────────────────────────────────
create or replace function private.bind_purchase_to_account() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.user_id is null and new.email is not null then
    select p.id into new.user_id
      from public.profiles p
     where lower(p.email) = lower(new.email) and p.email_verified_at is not null
     order by p.email_verified_at
     limit 1;
  end if;
  return new;
end;
$$;

-- ─── Is the caller's sign-in still open? ───────────────────────────────────────────────
-- An access token outlives its session by up to an hour. Purchases and survey answers check
-- the session, so a device that was signed out can't read them in that hour.
create or replace function private.session_open() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from auth.sessions s
     where s.id = nullif(auth.jwt() ->> 'session_id', '')::uuid and s.user_id = auth.uid());
$$;
create policy orders_open_session on public.orders as restrictive for select to authenticated
  using ((select private.session_open()));
create policy subscriptions_open_session on public.subscriptions as restrictive for select to authenticated
  using ((select private.session_open()));
create policy intake_open_session on public.intake_responses as restrictive for all to authenticated
  using ((select private.session_open())) with check ((select private.session_open()));

-- ─── Confirm the caller's email ────────────────────────────────────────────────────────
-- Call it right after an emailed link signed the browser in.
--   password_session  a session of the same account opened with its password
--   reset             the person is about to choose a new password instead
-- Returns 'confirmed', 'choose_password' (confirmed; the account has no password), or
-- 'need_password' (nothing changed: call again with one of the two arguments).
create or replace function public.confirm_my_email(password_session uuid default null, reset boolean default false)
returns text
language plpgsql security definer set search_path = '' as $$
declare
  uid     uuid := auth.uid();
  current uuid := nullif(auth.jwt() ->> 'session_id', '')::uuid;
  mail    text;
  has_pw  boolean;
  known   boolean;
begin
  if uid is null or not private.session_open() then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  -- Signed by Supabase: 'otp' is there only when the session came from an emailed link.
  if not exists (select 1 from jsonb_array_elements(coalesce(auth.jwt() -> 'amr', '[]'::jsonb)) a
                  where a ->> 'method' = 'otp') then
    raise exception 'emailed_link_needed' using errcode = '42501';
  end if;

  select u.email, coalesce(u.encrypted_password, '') <> '' into mail, has_pw
    from auth.users u where u.id = uid for update;
  if (select p.email_verified_at is not null from public.profiles p where p.id = uid) then
    return case when has_pw then 'confirmed' else 'choose_password' end;
  end if;

  known := password_session is distinct from current and exists (
    select 1 from auth.sessions s
      join auth.mfa_amr_claims c on c.session_id = s.id
     where s.id = password_session and s.user_id = uid and c.authentication_method = 'password');

  if has_pw and not known then
    if not reset then return 'need_password'; end if;
    -- Whoever set that password may not own this email: drop it and every other sign-in.
    update auth.users set encrypted_password = '' where id = uid;
    delete from auth.sessions s where s.user_id = uid and s.id <> current;
    has_pw := false;
  end if;

  update public.profiles set email_verified_at = now() where id = uid;
  update public.orders set user_id = uid
   where user_id is null and lower(email) = lower(mail);
  update public.subscriptions set user_id = uid
   where user_id is null and lower(email) = lower(mail);
  -- A gift reaches its recipient only after the owner released it.
  update public.orders set gift_recipient_user_id = uid
   where offer = 'gift' and gift_recipient_user_id is null and gift_released_at is not null
     and lower(gift_recipient_email) = lower(mail);

  return case when has_pw then 'confirmed' else 'choose_password' end;
end;
$$;

revoke all on function private.refuse_email_change(), private.session_open() from public, anon;
grant execute on function private.session_open() to authenticated;
revoke all on function public.confirm_my_email(uuid, boolean) from public, anon;
grant execute on function public.confirm_my_email(uuid, boolean) to authenticated;
