-- student_profiles: the teacher's private summary of each student, written by Red Oak Core.
--
--   1. A student sends the survey (submit_intake) or answers a follow-up, which bumps
--      intake_responses.version.
--   2. Core polls pending_student_profiles() with the service key, has the AI model on the
--      owner's own machine summarize the answers, and upserts one row per student.
--   3. Only the owner reads it, on /portal/admin. Students can't, not even their own row.
--
-- pending_student_profiles() returns no name or email, like pending_plan_requests().
-- Deleted with the account. Tests: tests/db/student-profiles.test.ts (npm run test:db).
-- Additive only.

create or replace function private.valid_notes(a text[]) returns boolean
language sql immutable set search_path = '' as $$
  select cardinality(a) <= 4
     and not exists (select 1 from unnest(a) x where x is null or char_length(x) not between 1 and 240);
$$;

create table public.student_profiles (
  user_id        uuid primary key references public.profiles (id) on delete cascade,
  intake_version integer not null check (intake_version >= 1),
  summary        text not null check (char_length(summary) between 1 and 600),
  talk_about     text[] not null default '{}' check (private.valid_notes(talk_about)),
  lesson_ideas   text[] not null default '{}' check (private.valid_notes(lesson_ideas)),
  updated_at     timestamptz not null default now()
);

create or replace function private.touch_student_profile() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end;
$$;
create trigger student_profiles_touch before insert or update on public.student_profiles
  for each row execute function private.touch_student_profile();

-- Sent surveys with no profile for their current version, oldest change first.
create or replace function public.pending_student_profiles(max_rows integer default 20)
returns table (user_id uuid, answers jsonb, intake_version integer)
language sql stable security invoker set search_path = '' as $$
  select i.user_id, i.answers, i.version
  from public.intake_responses i
  left join public.student_profiles s on s.user_id = i.user_id
  where i.submitted_at is not null and (s.user_id is null or s.intake_version < i.version)
  order by i.updated_at, i.user_id
  limit greatest(0, least(max_rows, 100));
$$;

revoke execute on function private.valid_notes(text[]), private.touch_student_profile() from public, anon, authenticated;
grant execute on function private.valid_notes(text[]), private.touch_student_profile() to service_role;
revoke execute on function public.pending_student_profiles(integer) from public, anon, authenticated;
grant execute on function public.pending_student_profiles(integer) to service_role;

alter table public.student_profiles enable row level security;
revoke all on public.student_profiles from public, anon, authenticated;
grant select, insert, update, delete on public.student_profiles to service_role;
grant select on public.student_profiles to authenticated;
create policy student_profiles_owner on public.student_profiles for select to authenticated
  using (private.is_owner((select auth.uid())));

comment on table public.student_profiles is 'The owner''s private AI summary of a student''s survey. Written by Red Oak Core; only the owner reads it.';
