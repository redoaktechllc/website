-- Payment delivery (#3a, docs/designs/client-portal-and-growth.md §5 and §6).
--
-- Each after-payment email is claim → send → stamp:
--   claim  = a conditional UPDATE that sets <step>_started_at (a 5-minute lease) only while the
--            step is unstamped and no fresh lease exists, so two webhook deliveries running at
--            once can't both send;
--   send   = Resend, with Idempotency-Key "<orders.id>:<step>";
--   stamp  = <step>_at, set only after the provider accepted the email.
-- An expired, unstamped lease (a crashed attempt) is reclaimed by the next delivery.
--
-- Overlaps 20261220120000_portal_foundation.sql (payment_failed status and
-- payment_failed_email_at). Everything here is idempotent so either migration can land first.
-- NOTE for the portal branch: its `add column payment_failed_email_at` has no `if not exists`;
-- if this migration is applied first, that line must gain `if not exists`.

-- Async payment failures are recorded as orders with status 'payment_failed' (no access).
alter table public.orders drop constraint if exists orders_status_check;
alter table public.orders add constraint orders_status_check
  check (status in ('paid', 'refunded', 'payment_failed'));

alter table public.orders
  add column if not exists payment_failed_email_at          timestamptz,
  add column if not exists welcome_email_started_at         timestamptz,
  add column if not exists owner_alert_started_at           timestamptz,
  add column if not exists payment_failed_email_started_at  timestamptz;

-- One order per payment: a refund or retry can never match two rows.
create unique index if not exists orders_payment_intent_key
  on public.orders (stripe_payment_intent) where stripe_payment_intent is not null;

comment on column public.orders.welcome_email_started_at is
  'Lease for the welcome email step (claim → send → stamp). Older than 5 minutes and unstamped = reclaimable.';
comment on column public.orders.owner_alert_started_at is
  'Lease for the owner alert step. Older than 5 minutes and unstamped = reclaimable.';
comment on column public.orders.payment_failed_email_started_at is
  'Lease for the "your payment didn''t go through" email. Older than 5 minutes and unstamped = reclaimable.';
