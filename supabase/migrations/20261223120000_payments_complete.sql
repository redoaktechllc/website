-- Payments across the business: pay links, subscriptions, refunds, exceptions, owner alerts.
-- Runbook: docs/runbooks/payments.md. Tests: tests/db/payments.test.ts (real SQL in PGlite).
--
--   payment_requests       a private pay link the owner sends after a call (/pay/<token>)
--   subscription_payments  every paid subscription invoice (first month, renewals, installments)
--   pending_refunds        a refund that reached us before its order existed
--   payment_exceptions     a paid session we couldn't match to something we sell
--   payment_alerts         things the owner must know, each emailed once (claim → send → stamp)
--   payment_ledger         view: every dollar in, by division and offer
--
-- Order and refund writes for one payment take the same transaction lock, so whichever runs
-- second sees the first one's result. Everything here is service role only and additive: the
-- code that was live before this migration keeps working.

-- ─── payment_requests ──────────────────────────────────────────────────────────────────
create table public.payment_requests (
  id                 uuid primary key default gen_random_uuid(),
  token              text not null unique check (char_length(token) >= 32),
  livemode           boolean not null,            -- a test link can never be paid live, or the reverse
  item               text not null,               -- slug from src/lib/payable.ts
  division           text not null check (division in ('ai', 'build')),
  part               text not null check (part in ('full', 'monthly', 'installment', 'deposit', 'final')),
  price_kind         text not null check (price_kind in ('full', 'founding', 'installment', 'deposit', 'final')),
  recurring          boolean not null default false,
  amount_cents       integer not null check (amount_cents >= 50),
  intro_cents        integer check (intro_cents >= 50),   -- first 3 months of a founding retainer
  total_cents        integer not null check (total_cents >= 50),
  email              text not null,
  name               text,
  status             text not null default 'open' check (status in ('open', 'paid', 'void')),
  expires_at         timestamptz not null,
  stripe_session_id  text,                        -- the last checkout opened from this link
  order_id           uuid references public.orders (id) on delete set null,
  paid_at            timestamptz,
  deposit_request_id uuid references public.payment_requests (id),
  credit_order_id    uuid references public.orders (id),   -- Audit fee credited toward a Sprint
  created_at         timestamptz not null default now()
);
-- One live final invoice per deposit, and an Audit is credited once.
create unique index payment_requests_final_key on public.payment_requests (deposit_request_id)
  where deposit_request_id is not null and status <> 'void';
create unique index payment_requests_credit_key on public.payment_requests (credit_order_id)
  where credit_order_id is not null and status <> 'void';
create index payment_requests_created_idx on public.payment_requests (created_at desc);

-- ─── orders ────────────────────────────────────────────────────────────────────────────
alter table public.orders
  add column division           text not null default 'ai' check (division in ('ai', 'build')),
  add column payment_request_id uuid references public.payment_requests (id) on delete set null,
  add column amount_refunded    integer not null default 0;
update public.orders set amount_refunded = amount_total where status = 'refunded';

alter table public.orders drop constraint if exists orders_price_kind_check;
alter table public.orders add constraint orders_price_kind_check
  check (price_kind in ('full', 'founding', 'installment', 'deposit', 'final'));
create index orders_subscription_idx on public.orders (stripe_subscription) where stripe_subscription is not null;

-- ─── subscriptions: anything billed monthly, not only weekly coaching ───────────────────
-- Member access still checks offer = 'weekly-coaching', so a retainer opens no lessons.
alter table public.subscriptions drop constraint if exists subscriptions_offer_check;
alter table public.subscriptions
  add column division text not null default 'ai' check (division in ('ai', 'build'));

create table public.subscription_payments (
  stripe_invoice_id      text primary key,
  stripe_subscription_id text not null,
  stripe_payment_intent  text,
  livemode               boolean not null,
  division               text not null default 'ai',
  offer                  text not null,
  billing_reason         text,
  email                  text,
  amount_paid            integer not null,
  amount_refunded        integer not null default 0,
  currency               text not null default 'usd',
  status                 text not null default 'paid' check (status in ('paid', 'refunded')),
  paid_at                timestamptz not null,
  created_at             timestamptz not null default now()
);
create index subscription_payments_sub_idx on public.subscription_payments (stripe_subscription_id);
create index subscription_payments_pi_idx on public.subscription_payments (stripe_payment_intent);

-- ─── pending_refunds, payment_exceptions, payment_alerts ───────────────────────────────
create table public.pending_refunds (
  payment_intent text primary key,
  livemode       boolean not null,
  amount         integer not null,
  is_full        boolean not null,
  received_at    timestamptz not null default now(),
  consumed_at    timestamptz,
  order_id       uuid references public.orders (id) on delete set null
);

create table public.payment_exceptions (
  stripe_session_id text primary key,
  reason            text not null,
  metadata          jsonb not null default '{}' check (jsonb_typeof(metadata) = 'object'),
  livemode          boolean not null,
  created_at        timestamptz not null default now(),
  resolved_at       timestamptz,
  resolution        text
);

create table public.payment_alerts (
  key        text primary key,                    -- e.g. "dispute:dp_…": one email per key, ever
  kind       text not null,
  livemode   boolean not null,
  detail     jsonb not null default '{}' check (jsonb_typeof(detail) = 'object'),
  started_at timestamptz,                         -- 5-minute lease while sending
  alerted_at timestamptz,
  created_at timestamptz not null default now()
);

-- ─── Functions ─────────────────────────────────────────────────────────────────────────
create or replace function private.lock_payment(k text) returns void
language sql volatile set search_path = '' as $$
  select pg_advisory_xact_lock(hashtextextended('payment:' || k, 0));
$$;

-- Insert the order once per Checkout Session. A refund that is already known applies at birth,
-- so a refunded buyer never gets a welcome. Marks the pay link paid (first order wins).
-- outcome: created | created_refunded | exists
create or replace function public.record_paid_order(o jsonb)
returns table (order_id uuid, outcome text, status text)
language plpgsql volatile security definer set search_path = '' as $$
#variable_conflict use_column
declare
  r        public.orders;
  pi       text := nullif(o ->> 'stripe_payment_intent', '');
  sub      text := nullif(o ->> 'stripe_subscription', '');
  waiting  public.pending_refunds;
  refunded boolean := false;
  new_id   uuid;
begin
  if coalesce(o ->> 'stripe_session_id', '') = '' then
    raise exception 'record_paid_order: stripe_session_id is required' using errcode = '22023';
  end if;
  r := jsonb_populate_record(null::public.orders, o);

  if pi is not null then
    perform private.lock_payment(pi);
    select * into waiting from public.pending_refunds p where p.payment_intent = pi and p.consumed_at is null;
    refunded := coalesce(waiting.is_full, false);
  end if;
  if sub is not null then
    perform private.lock_payment(sub);
    refunded := refunded or exists (
      select 1 from public.subscription_payments p
       where p.stripe_subscription_id = sub and p.billing_reason = 'subscription_create' and p.status = 'refunded');
  end if;

  insert into public.orders (
    stripe_session_id, stripe_payment_intent, stripe_subscription, stripe_customer, livemode, division,
    offer, price_kind, amount_total, amount_refunded, currency, status, email, name, phone,
    gift_recipient_name, gift_recipient_email, gift_message, payment_request_id)
  values (
    r.stripe_session_id, pi, sub, r.stripe_customer, r.livemode, coalesce(r.division, 'ai'),
    r.offer, r.price_kind, r.amount_total, coalesce(waiting.amount, 0), coalesce(r.currency, 'usd'),
    case when refunded then 'refunded' else 'paid' end, r.email, r.name, r.phone,
    r.gift_recipient_name, r.gift_recipient_email, r.gift_message, r.payment_request_id)
  on conflict do nothing
  returning id into new_id;

  if new_id is null then
    select x.id, x.status into order_id, status from public.orders x where x.stripe_session_id = r.stripe_session_id;
    if order_id is null then
      raise exception 'record_paid_order: payment % already belongs to another session', pi using errcode = '23505';
    end if;
    outcome := 'exists';
    return next;
    return;
  end if;

  if waiting.payment_intent is not null then
    update public.pending_refunds set consumed_at = now(), order_id = new_id where payment_intent = pi;
  end if;
  if r.payment_request_id is not null then
    update public.payment_requests set status = 'paid', order_id = new_id, paid_at = now()
     where id = r.payment_request_id and order_id is null;
  end if;

  order_id := new_id;
  outcome := case when refunded then 'created_refunded' else 'created' end;
  status := case when refunded then 'refunded' else 'paid' end;
  return next;
end;
$$;

-- A refund of a one-time payment. `cents` is the total refunded so far.
-- Returns: refunded | partial | already_refunded | not_paid | pending
create or replace function public.record_refund(pi text, live boolean, cents integer, is_full boolean)
returns text
language plpgsql volatile security definer set search_path = '' as $$
declare st text;
begin
  if coalesce(pi, '') = '' then
    raise exception 'record_refund: payment intent is required' using errcode = '22023';
  end if;
  perform private.lock_payment(pi);

  select o.status into st from public.orders o where o.stripe_payment_intent = pi;
  if st is null then
    insert into public.pending_refunds as p (payment_intent, livemode, amount, is_full) values (pi, live, cents, record_refund.is_full)
    on conflict (payment_intent) do update
      set amount = greatest(p.amount, excluded.amount), is_full = p.is_full or excluded.is_full;
    return 'pending';
  end if;
  if st = 'refunded' then return 'already_refunded'; end if;
  if st <> 'paid' then return 'not_paid'; end if;

  update public.orders o
     set amount_refunded = greatest(o.amount_refunded, cents),
         status = case when record_refund.is_full then 'refunded' else o.status end
   where o.stripe_payment_intent = pi;
  return case when is_full then 'refunded' else 'partial' end;
end;
$$;

-- Copy a Stripe subscription. `updated_from_event_created` is when we read it from Stripe, so a
-- slow handler holding an older copy can't overwrite a newer one.
create or replace function public.sync_subscription(s jsonb) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare r public.subscriptions := jsonb_populate_record(null::public.subscriptions, s);
begin
  insert into public.subscriptions as t (
    stripe_subscription_id, stripe_customer_id, email, offer, division, livemode, status,
    current_period_end, cancel_at_period_end, updated_from_event_created)
  values (
    r.stripe_subscription_id, r.stripe_customer_id, r.email, r.offer, coalesce(r.division, 'ai'), r.livemode, r.status,
    r.current_period_end, coalesce(r.cancel_at_period_end, false), r.updated_from_event_created)
  on conflict (stripe_subscription_id) do update set
    status = excluded.status,
    email = coalesce(t.email, excluded.email),
    current_period_end = excluded.current_period_end,
    cancel_at_period_end = excluded.cancel_at_period_end,
    updated_from_event_created = excluded.updated_from_event_created
  where t.updated_from_event_created is null or t.updated_from_event_created <= excluded.updated_from_event_created;
end;
$$;

-- Record one paid invoice and extend access to `through`. A replay changes nothing.
create or replace function public.record_subscription_payment(p jsonb, through timestamptz) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare r public.subscription_payments := jsonb_populate_record(null::public.subscription_payments, p); st text;
begin
  perform private.lock_payment(r.stripe_subscription_id);
  insert into public.subscription_payments (
    stripe_invoice_id, stripe_subscription_id, stripe_payment_intent, livemode, division, offer,
    billing_reason, email, amount_paid, currency, paid_at)
  values (
    r.stripe_invoice_id, r.stripe_subscription_id, r.stripe_payment_intent, r.livemode, coalesce(r.division, 'ai'), r.offer,
    r.billing_reason, r.email, r.amount_paid, coalesce(r.currency, 'usd'), r.paid_at)
  on conflict (stripe_invoice_id) do nothing;

  select x.status into st from public.subscription_payments x where x.stripe_invoice_id = r.stripe_invoice_id;
  if st = 'paid' then
    update public.subscriptions s set paid_through = greatest(s.paid_through, through)
     where s.stripe_subscription_id = r.stripe_subscription_id;
  end if;
end;
$$;

-- Refund of a subscription invoice (recorded first by record_subscription_payment). A fully
-- refunded first month also refunds the order that started it.
create or replace function public.refund_subscription_payment(invoice text, cents integer, is_full boolean) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare r public.subscription_payments;
begin
  select * into r from public.subscription_payments x where x.stripe_invoice_id = invoice;
  if not found then raise exception 'refund_subscription_payment: unknown invoice %', invoice using errcode = '22023'; end if;
  perform private.lock_payment(r.stripe_subscription_id);
  update public.subscription_payments x
     set amount_refunded = greatest(x.amount_refunded, cents),
         status = case when is_full then 'refunded' else x.status end
   where x.stripe_invoice_id = invoice;
  if is_full and r.billing_reason = 'subscription_create' then
    update public.orders o set status = 'refunded', amount_refunded = o.amount_total
     where o.stripe_subscription = r.stripe_subscription_id and o.status = 'paid';
  end if;
end;
$$;

-- ─── payment_ledger: money in, once ────────────────────────────────────────────────────
-- A subscription's first month is both an order and an invoice; it is counted from the invoice.
create view public.payment_ledger with (security_invoker = true) as
  select o.created_at as paid_at, o.livemode, o.division, o.offer, o.price_kind as kind, o.email,
         o.amount_total as gross_cents, o.amount_refunded as refunded_cents,
         o.amount_total - o.amount_refunded as net_cents, o.currency, o.stripe_payment_intent as reference
    from public.orders o
   where o.status in ('paid', 'refunded') and o.stripe_subscription is null
  union all
  select p.paid_at, p.livemode, p.division, p.offer,
         case when p.billing_reason = 'subscription_create' then 'first_month' else 'renewal' end, p.email,
         p.amount_paid, p.amount_refunded, p.amount_paid - p.amount_refunded, p.currency, p.stripe_invoice_id
    from public.subscription_payments p;

-- ─── Access: service role only ─────────────────────────────────────────────────────────
alter table public.payment_requests      enable row level security;
alter table public.subscription_payments enable row level security;
alter table public.pending_refunds       enable row level security;
alter table public.payment_exceptions    enable row level security;
alter table public.payment_alerts        enable row level security;

revoke all on public.payment_requests, public.subscription_payments, public.pending_refunds,
  public.payment_exceptions, public.payment_alerts, public.payment_ledger from public, anon, authenticated;
grant select, insert, update on public.payment_requests, public.subscription_payments, public.pending_refunds,
  public.payment_exceptions, public.payment_alerts to service_role;
grant select on public.payment_ledger to service_role;

revoke execute on function private.lock_payment(text), public.record_paid_order(jsonb),
  public.record_refund(text, boolean, integer, boolean), public.sync_subscription(jsonb),
  public.record_subscription_payment(jsonb, timestamptz), public.refund_subscription_payment(text, integer, boolean)
  from public, anon, authenticated;
grant execute on function private.lock_payment(text), public.record_paid_order(jsonb),
  public.record_refund(text, boolean, integer, boolean), public.sync_subscription(jsonb),
  public.record_subscription_payment(jsonb, timestamptz), public.refund_subscription_payment(text, integer, boolean)
  to service_role;
