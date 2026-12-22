-- Portal foundation (#4, docs/designs/client-portal-and-growth.md §5), owner decision D24:
-- free accounts plus paid tiers. Anyone can sign up by email link and track the free
-- lessons; paid purchases unlock member lessons, intake and sign-offs.
--
-- Access model
--   * Every application table has RLS on. anon gets nothing. authenticated gets only the
--     columns and rows listed below. service_role (the server, SUPABASE_SECRET_KEY) does
--     payments, lifecycle writes, sign-offs and owner actions.
--   * Rules that need other tables live in schema `private` (not exposed by the Data API),
--     as security-definer functions with an empty search_path.
--   * Purchases bind to an account only through a CONFIRMED email (trigger on auth.users),
--     so typing someone else's email at signup grants nothing.
--   * The database is the only authority on access. The portal UI asks it
--     (has_member_access(), get_lesson()) and never re-derives entitlement.
--   * Tests: tests/db/portal.test.ts (npm run test:db), offline in PGlite.
--
-- Additive only: existing orders rows and the webhook keep working unchanged.

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

-- ─── app_config: one row of runtime switches ───────────────────────────────────────────
create table public.app_config (
  id                   boolean primary key default true check (id),
  require_livemode     boolean not null default false,  -- true in production once Stripe is live
  members_open         boolean not null default false,  -- paid member access; owner always has it
  intake_required_keys text[]  not null default '{}',   -- set when the intake questions are approved
  updated_at           timestamptz not null default now()
);
insert into public.app_config (id) values (true);
alter table public.app_config enable row level security;
revoke all on public.app_config from public, anon, authenticated;
grant select, update on public.app_config to service_role;

-- ─── orders: identity, gift release and login-link fields ──────────────────────────────
alter table public.orders drop constraint if exists orders_status_check;
alter table public.orders add constraint orders_status_check
  check (status in ('paid', 'refunded', 'payment_failed'));

alter table public.orders
  add column if not exists user_id                  uuid references auth.users (id) on delete set null,
  add column if not exists gift_recipient_user_id   uuid references auth.users (id) on delete set null,
  add column if not exists gift_released_at         timestamptz,
  add column if not exists gift_invited_at          timestamptz,
  add column if not exists gift_certificate_sent_at timestamptz,
  add column if not exists invited_at               timestamptz,
  add column if not exists payment_failed_email_at  timestamptz,
  add column if not exists login_link_issued_at     timestamptz,
  add column if not exists login_link_expires_at    timestamptz,
  add column if not exists login_link_hash          text,
  add column if not exists login_link_payload       jsonb;

create index if not exists orders_user_id_idx on public.orders (user_id);
create index if not exists orders_gift_recipient_idx on public.orders (gift_recipient_user_id);
create index if not exists orders_gift_recipient_email_idx on public.orders (lower(gift_recipient_email));

-- ─── profiles: one per auth user ───────────────────────────────────────────────────────
create table public.profiles (
  id                  uuid primary key references auth.users (id) on delete cascade,
  email               text not null,
  display_name        text check (char_length(display_name) <= 80),
  role                text not null default 'client' check (role in ('client', 'owner')),
  session_one_held_at timestamptz,
  created_at          timestamptz not null default now()
);
create index profiles_email_idx on public.profiles (lower(email));

-- ─── subscriptions: weekly-coaching lifecycle (written by the webhook, #3b) ────────────
create table public.subscriptions (
  id                        uuid primary key default gen_random_uuid(),
  user_id                   uuid references auth.users (id) on delete set null,
  email                     text,
  stripe_customer_id        text,
  stripe_subscription_id    text not null unique,
  offer                     text not null check (offer = 'weekly-coaching'),
  livemode                  boolean not null,
  status                    text not null check (status in (
                              'active', 'trialing', 'past_due', 'canceled', 'unpaid',
                              'incomplete', 'incomplete_expired', 'paused')),
  current_period_end        timestamptz,
  cancel_at_period_end      boolean not null default false,
  paid_through              timestamptz,
  updated_from_event_created timestamptz,
  utm_source text, utm_medium text, utm_campaign text, utm_term text, utm_content text,
  created_at                timestamptz not null default now()
);
create index subscriptions_user_id_idx on public.subscriptions (user_id);
create index subscriptions_email_idx on public.subscriptions (lower(email));

-- ─── intake_responses: one per user, drafts until submitted or waived ──────────────────
create or replace function private.valid_answers(a jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select jsonb_typeof(a) = 'object'
     and (select count(*) from jsonb_object_keys(a)) <= 20
     and not exists (
       select 1 from jsonb_each(a) e
       where not (
         (jsonb_typeof(e.value) = 'string' and char_length(e.value #>> '{}') <= 500)
         or (jsonb_typeof(e.value) = 'array'
             and jsonb_array_length(e.value) <= 20
             and not exists (
               select 1 from jsonb_array_elements(e.value) v
               where jsonb_typeof(v) <> 'string' or char_length(v #>> '{}') > 500))
       ));
$$;

create table public.intake_responses (
  user_id          uuid primary key references public.profiles (id) on delete cascade,
  answers          jsonb not null default '{}' check (private.valid_answers(answers)),
  version          integer not null default 1,
  submitted_at     timestamptz,
  intake_waived_at timestamptz,
  updated_at       timestamptz not null default now()
);

-- ─── lessons: outline is visible to members of the portal, bodies only via get_lesson ──
create table public.lessons (
  slug       text primary key,                       -- = topic slug in src/lib/education.ts
  level      text not null check (level in ('1', '2', '3', '4')),
  title      text not null,
  sort_order integer not null,
  access     text not null default 'member' check (access in ('free', 'member')),
  body       text not null default '',
  video_url  text,
  transcript text,
  homework   jsonb not null default '[]' check (jsonb_typeof(homework) = 'array'),
  homework_count integer generated always as (jsonb_array_length(homework)) stored,
  published  boolean not null default false,
  unique (level, sort_order)
);

-- ─── progress: one row per ticked homework item ────────────────────────────────────────
create table public.progress (
  user_id      uuid not null references public.profiles (id) on delete cascade,
  lesson_slug  text not null references public.lessons (slug) on delete cascade,
  item         text not null check (char_length(item) between 1 and 64),
  completed_at timestamptz not null default now(),
  unique (user_id, lesson_slug, item)
);
create index progress_user_id_idx on public.progress (user_id);

-- ─── level_signoffs: Giancarlo signs off a level ───────────────────────────────────────
create table public.level_signoffs (
  user_id   uuid not null references public.profiles (id) on delete cascade,
  level     text not null check (level in ('1', '2', '3', '4')),
  signed_by uuid not null references public.profiles (id),
  signed_at timestamptz not null default now(),
  unique (user_id, level)
);

-- ═══ Rules ═════════════════════════════════════════════════════════════════════════════

create or replace function private.is_owner(uid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select p.role = 'owner' from public.profiles p where p.id = uid), false);
$$;

-- Paid learning entitlement at time `at`.
--   lifetime: a paid jumpstart or build-it order of the user, or a released gift to them
--   weekly:   active/trialing through paid_through, past_due through paid_through + 7 days
--   refunded and failed purchases never count; require_livemode drops sandbox rows
create or replace function private.member_access_for(uid uuid, at timestamptz) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare cfg public.app_config;
begin
  if uid is null then return false; end if;
  if private.is_owner(uid) then return true; end if;
  select * into cfg from public.app_config where id;
  if not cfg.members_open then return false; end if;

  return exists (
      select 1 from public.orders o
      where o.status = 'paid'
        and (o.livemode or not cfg.require_livemode)
        and o.created_at <= at
        and (
          (o.user_id = uid and o.offer in ('jumpstart', 'build-it'))
          or (o.offer = 'gift' and o.gift_recipient_user_id = uid
              and o.gift_released_at is not null and o.gift_released_at <= at)
        ))
    or exists (
      select 1 from public.subscriptions s
      where s.user_id = uid
        and s.offer = 'weekly-coaching'
        and (s.livemode or not cfg.require_livemode)
        and s.paid_through is not null
        and (
          (s.status in ('active', 'trialing') and s.paid_through >= at)
          or (s.status = 'past_due' and s.paid_through + interval '7 days' >= at)
        ));
end;
$$;

create or replace function private.intake_done(uid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.intake_responses i
    where i.user_id = uid and (i.submitted_at is not null or i.intake_waived_at is not null));
$$;

-- Free lessons: any signed-in account. Member lessons: paid access and a finished or
-- waived intake. Unpublished lessons: owner only.
create or replace function private.can_access_lesson(uid uuid, lesson text) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare l public.lessons;
begin
  if uid is null then return false; end if;
  select * into l from public.lessons where slug = lesson;
  if not found then return false; end if;
  if private.is_owner(uid) then return true; end if;
  if not l.published then return false; end if;
  if l.access = 'free' then return true; end if;
  return private.member_access_for(uid, now()) and private.intake_done(uid);
end;
$$;

create or replace function private.is_homework_item(lesson text, item_id text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.lessons l, jsonb_array_elements(l.homework) h
    where l.slug = lesson and h ->> 'id' = item_id);
$$;

-- Bind purchases to an account once its email is confirmed. Also creates the profile.
create or replace function private.on_auth_user_change() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, email) values (new.id, new.email)
  on conflict (id) do update set email = excluded.email;

  if new.email_confirmed_at is not null and new.email is not null then
    update public.orders set user_id = new.id
     where user_id is null and lower(email) = lower(new.email);
    update public.subscriptions set user_id = new.id
     where user_id is null and lower(email) = lower(new.email);
    -- A gift reaches its recipient only after the owner released it.
    update public.orders set gift_recipient_user_id = new.id
     where offer = 'gift' and gift_recipient_user_id is null and gift_released_at is not null
       and lower(gift_recipient_email) = lower(new.email);
  end if;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.on_auth_user_change();
create trigger on_auth_user_confirmed
  after update of email, email_confirmed_at on auth.users
  for each row execute function private.on_auth_user_change();

-- ─── Public functions the portal calls (all use auth.uid(), never a passed-in user) ────

create or replace function public.is_owner() returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_owner(auth.uid());
$$;

create or replace function public.has_member_access(at timestamptz default now()) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.member_access_for(auth.uid(), at);
$$;

create or replace function public.portal_config() returns table (members_open boolean, intake_required_keys text[])
language sql stable security definer set search_path = '' as $$
  select c.members_open, c.intake_required_keys from public.app_config c where c.id;
$$;

-- Protected lesson content. Returns no row when the caller may not read it.
create or replace function public.get_lesson(lesson text)
returns table (slug text, level text, title text, body text, video_url text, transcript text, homework jsonb)
language sql stable security definer set search_path = '' as $$
  select l.slug, l.level, l.title, l.body, l.video_url, l.transcript, l.homework
  from public.lessons l
  where l.slug = lesson and private.can_access_lesson(auth.uid(), l.slug);
$$;

-- Finalize the caller's intake. Raises intake_already_final / intake_missing:<key>.
create or replace function public.submit_intake(answers jsonb) returns timestamptz
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); req text[]; k text; done timestamptz;
begin
  if uid is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  if not private.valid_answers(answers) then raise exception 'intake_invalid' using errcode = '22023'; end if;
  select c.intake_required_keys into req from public.app_config c where c.id;
  foreach k in array req loop
    if not (answers ? k)
       or (jsonb_typeof(answers -> k) = 'string' and btrim(answers ->> k) = '')
       or answers -> k = '[]'::jsonb then
      raise exception 'intake_missing:%', k using errcode = '22023';
    end if;
  end loop;
  if private.intake_done(uid) then raise exception 'intake_already_final' using errcode = '22023'; end if;

  insert into public.intake_responses as i (user_id, answers, submitted_at, updated_at)
  values (uid, answers, now(), now())
  on conflict (user_id) do update
    set answers = excluded.answers, submitted_at = excluded.submitted_at, updated_at = now()
    where i.submitted_at is null and i.intake_waived_at is null
  returning i.submitted_at into done;
  return done;
end;
$$;

-- ═══ Grants and policies ═══════════════════════════════════════════════════════════════
-- Postgres grants EXECUTE on new functions to PUBLIC; take that back everywhere first.
revoke execute on all functions in schema private from public, anon, authenticated;
revoke execute on function public.is_owner(), public.has_member_access(timestamptz),
  public.portal_config(), public.get_lesson(text), public.submit_intake(jsonb) from public, anon;
grant execute on function public.is_owner(), public.has_member_access(timestamptz),
  public.portal_config(), public.get_lesson(text), public.submit_intake(jsonb) to authenticated;
grant execute on function public.portal_config() to anon;
grant usage on schema private to service_role;
grant execute on all functions in schema private to service_role;
-- RLS policies and check constraints run as the caller, so the helpers they use must be
-- executable by authenticated. `private` is not in the API's exposed schemas, so clients
-- still cannot call them directly.
grant usage on schema private to authenticated;
grant execute on function private.is_owner(uuid), private.can_access_lesson(uuid, text),
  private.is_homework_item(text, text), private.valid_answers(jsonb) to authenticated;

alter table public.profiles         enable row level security;
alter table public.subscriptions    enable row level security;
alter table public.intake_responses enable row level security;
alter table public.lessons          enable row level security;
alter table public.progress         enable row level security;
alter table public.level_signoffs   enable row level security;

revoke all on public.profiles, public.subscriptions, public.intake_responses, public.lessons,
  public.progress, public.level_signoffs from public, anon, authenticated;
grant select, insert, update, delete on public.profiles, public.subscriptions, public.intake_responses,
  public.lessons, public.progress, public.level_signoffs to service_role;

-- profiles: read own (owner reads all), change only display_name.
grant select (id, email, display_name, role, session_one_held_at, created_at) on public.profiles to authenticated;
grant update (display_name) on public.profiles to authenticated;
create policy profiles_read on public.profiles for select to authenticated
  using (id = (select auth.uid()) or private.is_owner((select auth.uid())));
create policy profiles_update_own on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- orders: own purchases, safe columns only (no emails, phones or login-link material).
grant select (id, offer, price_kind, amount_total, currency, status, livemode, user_id,
  gift_recipient_name, gift_released_at, gift_invited_at, gift_certificate_sent_at, created_at)
  on public.orders to authenticated;
create policy orders_read_own on public.orders for select to authenticated
  using (user_id = (select auth.uid()) or private.is_owner((select auth.uid())));

-- subscriptions: own rows, read only.
grant select (id, user_id, offer, livemode, status, current_period_end, cancel_at_period_end,
  paid_through, created_at) on public.subscriptions to authenticated;
create policy subscriptions_read_own on public.subscriptions for select to authenticated
  using (user_id = (select auth.uid()) or private.is_owner((select auth.uid())));

-- intake: read own; write own answers while still a draft. Timestamps are not writable.
grant select (user_id, answers, version, submitted_at, intake_waived_at, updated_at) on public.intake_responses to authenticated;
grant insert (user_id, answers, version) on public.intake_responses to authenticated;
grant update (answers, version, updated_at) on public.intake_responses to authenticated;
create policy intake_read on public.intake_responses for select to authenticated
  using (user_id = (select auth.uid()) or private.is_owner((select auth.uid())));
create policy intake_insert_draft on public.intake_responses for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy intake_update_draft on public.intake_responses for update to authenticated
  using (user_id = (select auth.uid()) and submitted_at is null and intake_waived_at is null)
  with check (user_id = (select auth.uid()) and submitted_at is null and intake_waived_at is null);

-- lessons: the published outline (no body, video or homework) for any signed-in account.
grant select (slug, level, title, sort_order, access, published, homework_count) on public.lessons to authenticated;
create policy lessons_outline on public.lessons for select to authenticated
  using (published or private.is_owner((select auth.uid())));

-- progress: tick and untick real homework items of lessons the caller can open.
grant select (user_id, lesson_slug, item, completed_at) on public.progress to authenticated;
grant insert (user_id, lesson_slug, item), delete on public.progress to authenticated;
create policy progress_read on public.progress for select to authenticated
  using (user_id = (select auth.uid()) or private.is_owner((select auth.uid())));
create policy progress_tick on public.progress for insert to authenticated
  with check (user_id = (select auth.uid())
              and private.can_access_lesson((select auth.uid()), lesson_slug)
              and private.is_homework_item(lesson_slug, item));
create policy progress_untick on public.progress for delete to authenticated
  using (user_id = (select auth.uid()) and private.can_access_lesson((select auth.uid()), lesson_slug));

-- level_signoffs: read own; written only by the owner actions on the server.
grant select (user_id, level, signed_by, signed_at) on public.level_signoffs to authenticated;
create policy signoffs_read on public.level_signoffs for select to authenticated
  using (user_id = (select auth.uid()) or private.is_owner((select auth.uid())));

comment on table public.profiles is 'One per auth user. Clients change only display_name; role is set by documented SQL.';
comment on table public.lessons is 'Curriculum lessons. Bodies only through get_lesson(); outline columns are readable.';
comment on function public.has_member_access(timestamptz) is 'Paid learning entitlement of the caller at a time.';
