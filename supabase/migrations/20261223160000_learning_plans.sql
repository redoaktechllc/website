-- learning_plans: the personalized lesson order Red Oak Core writes for each client.
--
-- Hand-off (Core is not reachable from Vercel, so everything goes through this database):
--   1. A client submits the intake (submit_intake) or answers follow-up questions
--      (answer_follow_up), which bumps intake_responses.version.
--   2. Core polls pending_plan_requests() with the service key, runs its planner on the
--      answers and the catalog (plan_catalog()), and upserts one learning_plans row per user
--      with intake_version = the version it planned from.
--   3. The website only reads the caller's own row. Without a row it shows the default path
--      (curriculum order, Level 1 first).
--
-- Rules
--   * Only service_role writes plans. Clients read their own row, granted columns only.
--   * Every slug in `path` exists in lessons, no repeats; `start` is in `path`;
--     follow_up holds at most 3 well-formed questions (trigger below).
--   * pending_plan_requests() returns user_id, answers, intake_version and completed slugs:
--     never email or name. A plan the owner wrote (source='owner') is never re-requested.
--   * Tests: tests/db/learning-plans.test.ts (npm run test:db).
--
-- Additive only.

create table public.learning_plans (
  user_id        uuid primary key references public.profiles (id) on delete cascade,
  path           text[] not null check (cardinality(path) <= 40),
  start          text,
  rationale      text check (char_length(rationale) <= 400),
  follow_up      jsonb not null default '[]',
  source         text not null check (source in ('model', 'fallback', 'owner')),
  intake_version integer check (intake_version >= 0),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

-- A follow-up question: {key, question, kind, choices?}. key is snake_case (it becomes the
-- answer key "fu_<key>"); single and multi need 2–8 choices; text takes none.
create or replace function private.valid_follow_up(f jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select jsonb_typeof(f) = 'array'
     and jsonb_array_length(f) <= 3
     and (select count(distinct q ->> 'key') from jsonb_array_elements(f) q) = jsonb_array_length(f)
     and not exists (
       select 1 from jsonb_array_elements(f) q
       where not (
         jsonb_typeof(q) = 'object'
         and not exists (select 1 from jsonb_object_keys(q) k where k not in ('key', 'question', 'kind', 'choices'))
         and coalesce(q ->> 'key' ~ '^[a-z][a-z0-9_]{0,39}$', false)
         and jsonb_typeof(q -> 'question') = 'string'
         and char_length(q ->> 'question') between 1 and 200
         and coalesce(q ->> 'kind' in ('single', 'multi', 'text'), false)
         and (
           case when q ->> 'kind' = 'text'
             then q -> 'choices' is null or q -> 'choices' = 'null'::jsonb
             else jsonb_typeof(q -> 'choices') = 'array'
                  and jsonb_array_length(q -> 'choices') between 2 and 8
                  and not exists (
                    select 1 from jsonb_array_elements(q -> 'choices') c
                    where jsonb_typeof(c) <> 'string' or char_length(c #>> '{}') not between 1 and 120)
           end)
       ));
$$;

create or replace function private.check_learning_plan() returns trigger
language plpgsql security definer set search_path = '' as $$
declare bad text;
begin
  if array_position(new.path, null) is not null then
    raise exception 'plan_invalid_path' using errcode = '22023';
  end if;
  if (select count(distinct s) from unnest(new.path) s) <> cardinality(new.path) then
    raise exception 'plan_duplicate_lesson' using errcode = '22023';
  end if;
  select s into bad from unnest(new.path) s
   where not exists (select 1 from public.lessons l where l.slug = s) limit 1;
  if bad is not null then
    raise exception 'plan_unknown_lesson:%', bad using errcode = '22023';
  end if;
  if new.start is not null and not (new.start = any (new.path)) then
    raise exception 'plan_start_not_in_path' using errcode = '22023';
  end if;
  if not private.valid_follow_up(new.follow_up) then
    raise exception 'plan_invalid_follow_up' using errcode = '22023';
  end if;
  new.updated_at := now();
  if tg_op = 'INSERT' then new.created_at := now(); end if;
  return new;
end;
$$;

create trigger learning_plans_check
  before insert or update on public.learning_plans
  for each row execute function private.check_learning_plan();

-- ─── For Core (service_role only) ──────────────────────────────────────────────────────

-- Submitted intakes with no plan for their current version. Oldest change first.
-- completed = lessons whose every homework item is ticked.
create or replace function public.pending_plan_requests(max_rows integer default 50)
returns table (user_id uuid, answers jsonb, intake_version integer, completed text[])
language sql stable security invoker set search_path = '' as $$
  select i.user_id, i.answers, i.version,
         coalesce((
           select array_agg(l.slug order by l.level, l.sort_order)
           from public.lessons l
           where l.homework_count > 0
             and (select count(*) from public.progress p
                  where p.user_id = i.user_id and p.lesson_slug = l.slug) >= l.homework_count
         ), '{}'::text[])
  from public.intake_responses i
  left join public.learning_plans lp on lp.user_id = i.user_id
  where i.submitted_at is not null
    and (lp.user_id is null or (lp.source <> 'owner' and coalesce(lp.intake_version, 0) < i.version))
  order by i.updated_at, i.user_id
  limit greatest(1, least(coalesce(max_rows, 50), 200));
$$;

-- The planner's catalog: published lessons in curriculum order. Until lessons carry their
-- own prerequisites, each lesson's prerequisite is the published lesson before it.
-- TODO(owner): replace with real prerequisites when the curriculum defines them.
create or replace function public.plan_catalog()
returns table (slug text, level text, title text, prerequisites text[])
language sql stable security invoker set search_path = '' as $$
  select l.slug, l.level, l.title,
         case when lag(l.slug) over w is null then '{}'::text[] else array[lag(l.slug) over w] end
  from public.lessons l
  where l.published
  window w as (order by l.level, l.sort_order)
  order by l.level, l.sort_order;
$$;

-- ─── For clients ───────────────────────────────────────────────────────────────────────

-- Answers to the plan's follow-up questions. Stored with the submitted intake under
-- "fu_<key>" and the intake version is bumped, so Core plans again. Raises
-- intake_not_submitted, follow_up_not_open, follow_up_empty, follow_up_unknown:<key>,
-- follow_up_invalid:<key> or intake_invalid.
create or replace function public.answer_follow_up(answers jsonb) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  i public.intake_responses;
  p public.learning_plans;
  q jsonb;
  k text;
  v jsonb;
  merged jsonb;
  next_version integer;
begin
  if uid is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  select * into i from public.intake_responses r where r.user_id = uid for update;
  if not found or i.submitted_at is null then
    raise exception 'intake_not_submitted' using errcode = '22023';
  end if;
  select * into p from public.learning_plans lp where lp.user_id = uid;
  if not found or jsonb_array_length(p.follow_up) = 0 or coalesce(p.intake_version, 0) < i.version then
    raise exception 'follow_up_not_open' using errcode = '22023';
  end if;
  if jsonb_typeof(answers) <> 'object' or answers = '{}'::jsonb then
    raise exception 'follow_up_empty' using errcode = '22023';
  end if;
  if not private.valid_answers(answers) then raise exception 'intake_invalid' using errcode = '22023'; end if;

  merged := i.answers;
  for k, v in select e.key, e.value from jsonb_each(answers) e loop
    select x into q from jsonb_array_elements(p.follow_up) x where x ->> 'key' = k;
    if q is null then raise exception 'follow_up_unknown:%', k using errcode = '22023'; end if;
    if not (
      case q ->> 'kind'
        when 'text' then jsonb_typeof(v) = 'string'
        when 'single' then jsonb_typeof(v) = 'string' and (q -> 'choices') ? (v #>> '{}')
        else jsonb_typeof(v) = 'array' and jsonb_array_length(v) > 0
             and not exists (select 1 from jsonb_array_elements_text(v) c where not ((q -> 'choices') ? c))
      end) then
      raise exception 'follow_up_invalid:%', k using errcode = '22023';
    end if;
    merged := merged || jsonb_build_object('fu_' || k, v);
  end loop;
  if not private.valid_answers(merged) then raise exception 'intake_invalid' using errcode = '22023'; end if;

  update public.intake_responses r
     set answers = merged, version = r.version + 1, updated_at = now()
   where r.user_id = uid
  returning r.version into next_version;
  return next_version;
end;
$$;

-- ═══ Grants and policies ═══════════════════════════════════════════════════════════════
revoke execute on function private.valid_follow_up(jsonb), private.check_learning_plan()
  from public, anon, authenticated;
grant execute on function private.valid_follow_up(jsonb), private.check_learning_plan() to service_role;

revoke execute on function public.pending_plan_requests(integer), public.plan_catalog(),
  public.answer_follow_up(jsonb) from public, anon, authenticated;
grant execute on function public.pending_plan_requests(integer), public.plan_catalog() to service_role;
grant execute on function public.answer_follow_up(jsonb) to authenticated;

alter table public.learning_plans enable row level security;
revoke all on public.learning_plans from public, anon, authenticated;
grant select, insert, update, delete on public.learning_plans to service_role;

-- Clients read their own plan (owner reads all). No writes: Core and the owner use the server.
grant select (user_id, path, start, rationale, follow_up, intake_version, updated_at)
  on public.learning_plans to authenticated;
create policy learning_plans_read on public.learning_plans for select to authenticated
  using (user_id = (select auth.uid()) or private.is_owner((select auth.uid())));

comment on table public.learning_plans is
  'Personalized lesson order written by Red Oak Core (service role). Clients read their own row.';
comment on function public.pending_plan_requests(integer) is
  'For Red Oak Core: submitted intakes with no plan for their current version. No contact data.';
