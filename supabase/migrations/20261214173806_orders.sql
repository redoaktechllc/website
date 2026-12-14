-- orders: one row per paid Stripe Checkout Session (Red Oak AI).
--
-- Written ONLY by /api/stripe-webhook, server-side, with the Supabase secret key.
-- The browser never reads or writes this table: RLS is on with no policies, and
-- the anon/authenticated roles have no grants, so the public API returns nothing.
--
-- Idempotency (same pattern as Explore Vieques' fulfillments table): the webhook
-- claims a payment by inserting its stripe_session_id. Stripe retries and
-- redeliveries hit the unique constraint and do nothing twice. Each after-payment
-- step stamps its own *_at column, so a retry redoes only the steps that failed.
--
-- Prices are not stored as a catalog here; they live in src/lib/offers.ts.
-- amount_total is what Stripe actually charged, in cents.

create table public.orders (
  id                    uuid primary key default gen_random_uuid(),
  stripe_session_id     text not null unique,
  stripe_payment_intent text,
  stripe_subscription   text,
  stripe_customer       text,
  livemode              boolean not null,

  offer                 text not null,               -- offer slug from offers.ts
  price_kind            text not null check (price_kind in ('full', 'founding', 'installment')),
  amount_total          integer not null,            -- cents
  currency              text not null default 'usd',
  status                text not null default 'paid' check (status in ('paid', 'refunded')),

  email                 text,
  name                  text,
  phone                 text,
  gift_recipient_name   text,
  gift_recipient_email  text,
  gift_message          text,

  -- After-payment steps (Payments & Revenue Architecture → "After a payment").
  welcome_email_at      timestamptz,
  kit_tagged_at         timestamptz,
  owner_alerted_at      timestamptz,

  created_at            timestamptz not null default now()
);

create index orders_created_at_idx on public.orders (created_at desc);
create index orders_email_idx on public.orders (lower(email));

alter table public.orders enable row level security;
revoke all on public.orders from anon, authenticated;

comment on table public.orders is
  'Paid Red Oak AI checkouts. Written only by the Stripe webhook (service role). No client access.';
