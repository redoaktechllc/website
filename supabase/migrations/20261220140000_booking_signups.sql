-- booking_signups: one row per Cal.com booking that created (or found) a free account (D24).
-- Written only by /api/cal-webhook with the service role. The row is the idempotency key:
-- Cal.com retries a failed delivery, and a booking gets at most one sign-in email.

create table public.booking_signups (
  cal_booking_uid       text primary key,
  email                 text not null,
  event_type            text,
  user_id               uuid references auth.users (id) on delete set null,
  link_email_started_at timestamptz,   -- lease while the sign-in email is being sent
  link_email_at         timestamptz,   -- stamped once Resend accepted it
  created_at            timestamptz not null default now()
);
create index booking_signups_email_idx on public.booking_signups (lower(email));

alter table public.booking_signups enable row level security;
revoke all on public.booking_signups from public, anon, authenticated;
grant select, insert, update on public.booking_signups to service_role;

comment on table public.booking_signups is 'Cal.com bookings that issued a free-account sign-in link. Service role only.';
