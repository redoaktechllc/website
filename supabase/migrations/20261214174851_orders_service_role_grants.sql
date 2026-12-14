-- The server (Supabase secret key = service_role) must be able to record and update orders.
-- New projects no longer grant new tables to the API roles automatically, and the first
-- migration only revoked anon/authenticated. service_role bypasses RLS; anon and
-- authenticated still have no access at all. No DELETE: orders are a permanent record
-- (a refund sets status = 'refunded').
grant select, insert, update on public.orders to service_role;
