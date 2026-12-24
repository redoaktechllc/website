-- Courses beside the AI Journey, real lesson prerequisites, and the owner's client actions.
--
--   * lessons.course: null = the AI Journey (slugs match src/lib/education.ts). A name = a
--     course written in Red Oak Core and sent here unpublished with the service key.
--   * lessons.prerequisites: slugs to finish first. plan_catalog() uses them for courses and
--     keeps "the lesson before it" for the AI Journey.
--   * owner_* functions: the only client-side writes to another person's rows. Each checks
--     is_owner for auth.uid() itself, so no service key is needed in a browser or function.
--   * Tests: tests/db/portal-learning.test.ts (npm run test:db).
--
-- Additive, except that lesson order is now unique within the AI Journey only.

alter table public.lessons
  add column course text check (char_length(course) between 1 and 300),
  add column prerequisites text[] not null default '{}';
alter table public.lessons drop constraint lessons_level_sort_order_key;
create unique index lessons_journey_order on public.lessons (level, sort_order) where course is null;
grant select (course) on public.lessons to authenticated;

create or replace function public.plan_catalog()
returns table (slug text, level text, title text, prerequisites text[])
language sql stable security invoker set search_path = '' as $$
  select l.slug, l.level, l.title,
         case when l.course is not null then array(
                select p.slug from public.lessons p
                where p.published and p.slug = any (l.prerequisites) and p.slug <> l.slug order by p.slug)
              when lag(l.slug) over w is null then '{}'::text[]
              else array[lag(l.slug) over w] end
  from public.lessons l
  where l.published
  window w as (partition by l.course order by l.level, l.sort_order)
  order by l.course nulls first, case when l.course is null then l.level end, l.sort_order, l.slug;
$$;

create or replace function private.require_owner() returns uuid
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_owner(auth.uid()) then raise exception 'not_owner' using errcode = '42501'; end if;
  return auth.uid();
end;
$$;

create or replace function public.owner_sign_off(client uuid, lvl text, signed boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.require_owner();
begin
  if signed then
    insert into public.level_signoffs (user_id, level, signed_by) values (client, lvl, me)
    on conflict (user_id, level) do nothing;
  else
    delete from public.level_signoffs s where s.user_id = client and s.level = lvl;
  end if;
end;
$$;

create or replace function public.owner_session_one(client uuid, held boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_owner();
  update public.profiles p set session_one_held_at = case when held then coalesce(p.session_one_held_at, now()) end
   where p.id = client;
  if not found then raise exception 'unknown_client' using errcode = '22023'; end if;
end;
$$;

create or replace function public.owner_waive_intake(client uuid, waived boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_owner();
  insert into public.intake_responses as i (user_id, intake_waived_at) values (client, case when waived then now() end)
  on conflict (user_id) do update set intake_waived_at = excluded.intake_waived_at
   where i.submitted_at is null;
end;
$$;

revoke execute on function private.require_owner() from public, anon, authenticated;
revoke execute on function public.owner_sign_off(uuid, text, boolean), public.owner_session_one(uuid, boolean),
  public.owner_waive_intake(uuid, boolean) from public, anon;
grant execute on function public.owner_sign_off(uuid, text, boolean), public.owner_session_one(uuid, boolean),
  public.owner_waive_intake(uuid, boolean) to authenticated;
