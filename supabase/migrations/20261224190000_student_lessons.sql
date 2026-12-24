-- Lessons made for one student, the owner's private call notes, and survey answers that can change.
--
--   1. The owner asks for a lesson on /portal/admin (owner_request_lesson): status 'requested'.
--   2. Core polls pending_student_lessons() with the service key, drafts it on the owner's own
--      machine, and sets 'draft', or 'failed' when the draft was unusable.
--   3. The owner edits it and sends it (owner_save_lesson): status 'sent'. Only then can the
--      student see it, through my_lessons(), which leaves the right answers out.
--   4. The student writes their exercise and answers the check (answer_my_lesson). The database
--      marks it. Done = every question right and the exercise written.
--
-- pending_student_lessons() returns no name or email. Core never reads student_notes.
-- Everything is deleted with the account. Tests: tests/db/student-lessons.test.ts.
-- Additive only.

-- ─── Survey answers can be changed after sending ───────────────────────────────────────
-- Raises intake_not_submitted, intake_invalid or intake_missing:<key>. Follow-up answers
-- ("fu_…") stay. A new version makes Core write a new profile and plan.
create or replace function public.update_intake(answers jsonb) returns timestamptz
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); i public.intake_responses; req text[]; k text; merged jsonb;
begin
  if uid is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  if answers is null or not private.valid_answers(answers) then raise exception 'intake_invalid' using errcode = '22023'; end if;
  select * into i from public.intake_responses r where r.user_id = uid for update;
  if not found or i.submitted_at is null then raise exception 'intake_not_submitted' using errcode = '22023'; end if;
  select c.intake_required_keys into req from public.app_config c where c.id;
  foreach k in array req loop
    if not (answers ? k)
       or (jsonb_typeof(answers -> k) = 'string' and btrim(answers ->> k) = '')
       or answers -> k = '[]'::jsonb then
      raise exception 'intake_missing:%', k using errcode = '22023';
    end if;
  end loop;
  select coalesce(jsonb_object_agg(e.key, e.value) filter (where e.key not like 'fu\_%'), '{}') into merged from jsonb_each(answers) e;
  merged := merged || (select coalesce(jsonb_object_agg(e.key, e.value), '{}') from jsonb_each(i.answers) e where e.key like 'fu\_%');
  if not private.valid_answers(merged) then raise exception 'intake_invalid' using errcode = '22023'; end if;
  if merged <> i.answers then
    update public.intake_responses r set answers = merged, version = r.version + 1, updated_at = now() where r.user_id = uid;
  end if;
  return i.submitted_at;
end;
$$;

-- ─── The owner's private call notes ────────────────────────────────────────────────────
create table public.student_notes (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.profiles (id) on delete cascade,
  note       text not null check (char_length(btrim(note)) between 1 and 4000),
  created_at timestamptz not null default now()
);
create index student_notes_user_idx on public.student_notes (user_id, created_at desc);

create or replace function public.owner_add_note(client uuid, note text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare made uuid;
begin
  perform private.require_owner();
  insert into public.student_notes (user_id, note) values (client, btrim(owner_add_note.note)) returning id into made;
  return made;
end;
$$;

create or replace function public.owner_delete_note(note_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_owner();
  delete from public.student_notes n where n.id = note_id;
end;
$$;

-- ─── Lessons made for one student ──────────────────────────────────────────────────────
-- A check question: {question, choices (2 to 4, all different), answer (index of the right one), why}.
create or replace function private.valid_checks(c jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(c) <> 'array' then false else
    jsonb_array_length(c) <= 4 and not exists (
      select 1 from jsonb_array_elements(c) q
      where not case
        when jsonb_typeof(q) <> 'object' then false
        when jsonb_typeof(q -> 'choices') is distinct from 'array' then false
        when jsonb_typeof(q -> 'answer') is distinct from 'number' then false
        when jsonb_typeof(q -> 'question') is distinct from 'string' or jsonb_typeof(q -> 'why') is distinct from 'string' then false
        else not exists (select 1 from jsonb_object_keys(q) k where k not in ('question', 'choices', 'answer', 'why'))
          and char_length(btrim(q ->> 'question')) between 1 and 300
          and char_length(btrim(q ->> 'why')) between 1 and 400
          and jsonb_array_length(q -> 'choices') between 2 and 4
          and not exists (select 1 from jsonb_array_elements(q -> 'choices') x
                          where jsonb_typeof(x) <> 'string' or char_length(btrim(x #>> '{}')) not between 1 and 200)
          and (select count(distinct btrim(x)) from jsonb_array_elements_text(q -> 'choices') x) = jsonb_array_length(q -> 'choices')
          and (q ->> 'answer') ~ '^[0-3]$'
          and (q ->> 'answer')::numeric < jsonb_array_length(q -> 'choices')
      end) end;
$$;

create table public.student_lessons (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references public.profiles (id) on delete cascade,
  idea         text not null check (char_length(btrim(idea)) between 1 and 240),
  status       text not null default 'requested' check (status in ('requested', 'draft', 'failed', 'sent')),
  title        text not null default '' check (char_length(title) <= 120),
  body         text not null default '' check (char_length(body) <= 12000),
  exercise     text not null default '' check (char_length(exercise) <= 2000),
  checks       jsonb not null default '[]' check (private.valid_checks(checks)),
  created_at   timestamptz not null default now(),
  sent_at      timestamptz,
  -- The student's side.
  work         text not null default '' check (char_length(work) <= 6000),
  picks        jsonb,            -- their latest choice per question
  first_picks  jsonb,            -- their first full try: what to go over on a call
  worked_at    timestamptz,
  completed_at timestamptz,
  constraint student_lessons_ready check (status not in ('draft', 'sent') or (btrim(title) <> '' and btrim(body) <> '' and btrim(exercise) <> ''))
);
create index student_lessons_user_idx on public.student_lessons (user_id, created_at desc);
create index student_lessons_waiting_idx on public.student_lessons (created_at) where status = 'requested';

create or replace function public.owner_request_lesson(client uuid, idea text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare made uuid;
begin
  perform private.require_owner();
  insert into public.student_lessons (user_id, idea) values (client, btrim(owner_request_lesson.idea)) returning id into made;
  return made;
end;
$$;

-- Save the text, and send it when `send` is true. A lesson the student can already see can't change.
create or replace function public.owner_save_lesson(lesson uuid, title text, body text, exercise text, checks jsonb, send boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_owner();
  update public.student_lessons l
     set title = btrim(owner_save_lesson.title), body = btrim(owner_save_lesson.body), exercise = btrim(owner_save_lesson.exercise),
         checks = owner_save_lesson.checks, status = case when send then 'sent' else 'draft' end, sent_at = case when send then now() end
   where l.id = lesson and l.status <> 'sent';
  if not found then raise exception 'lesson_not_editable' using errcode = '22023'; end if;
end;
$$;

-- Take a sent lesson back to a draft. Refused once the student has worked on it.
create or replace function public.owner_unsend_lesson(lesson uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_owner();
  update public.student_lessons l set status = 'draft', sent_at = null
   where l.id = lesson and l.status = 'sent' and l.worked_at is null;
  if not found then raise exception 'lesson_in_use' using errcode = '22023'; end if;
end;
$$;

create or replace function public.owner_delete_lesson(lesson uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_owner();
  delete from public.student_lessons l where l.id = lesson and l.worked_at is null;
  if not found then raise exception 'lesson_in_use' using errcode = '22023'; end if;
end;
$$;

-- The caller's sent lessons, without the right answers.
create or replace function public.my_lessons()
returns table (id uuid, title text, body text, exercise text, checks jsonb, work text, picks jsonb, sent_at timestamptz, worked_at timestamptz, completed_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select l.id, l.title, l.body, l.exercise,
         (select coalesce(jsonb_agg(jsonb_build_object('question', q -> 'question', 'choices', q -> 'choices') order by n), '[]')
            from jsonb_array_elements(l.checks) with ordinality t(q, n)),
         l.work, l.picks, l.sent_at, l.worked_at, l.completed_at
  from public.student_lessons l
  where l.user_id = auth.uid() and l.status = 'sent'
  order by l.sent_at, l.id;
$$;

-- Save the exercise and, when `picks` holds one choice per question, mark the check.
-- `picks` null saves the exercise only. Returns {completed, marks: [{right, why}]}.
create or replace function public.answer_my_lesson(lesson uuid, work text, picks jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare l public.student_lessons; uid uuid := auth.uid(); marks jsonb; passed boolean; done timestamptz; total integer;
begin
  if uid is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  select * into l from public.student_lessons s where s.id = lesson and s.user_id = uid and s.status = 'sent' for update;
  if not found then raise exception 'lesson_not_found' using errcode = '22023'; end if;
  total := jsonb_array_length(l.checks);
  if picks is not null then
    if jsonb_typeof(picks) <> 'array' or jsonb_array_length(picks) <> total
       or exists (select 1 from jsonb_array_elements(picks) p where jsonb_typeof(p) <> 'number' or (p #>> '{}') !~ '^[0-3]$') then
      raise exception 'picks_invalid' using errcode = '22023';
    end if;
    select coalesce(jsonb_agg(jsonb_build_object('right', q -> 'answer' = picks -> (n - 1)::integer, 'why', q -> 'why') order by n), '[]'),
           coalesce(bool_and(q -> 'answer' = picks -> (n - 1)::integer), true)
      into marks, passed
      from jsonb_array_elements(l.checks) with ordinality t(q, n);
  end if;
  done := coalesce(l.completed_at, case when passed and btrim(coalesce(answer_my_lesson.work, '')) <> '' then now() end);
  update public.student_lessons s
     set work = btrim(coalesce(answer_my_lesson.work, '')), picks = coalesce(answer_my_lesson.picks, s.picks),
         first_picks = coalesce(s.first_picks, answer_my_lesson.picks), worked_at = now(), completed_at = done
   where s.id = l.id;
  return jsonb_build_object('completed', done is not null, 'marks', coalesce(marks, '[]'));
end;
$$;

-- ─── For Core (service_role only) ──────────────────────────────────────────────────────
create or replace function public.pending_student_lessons(max_rows integer default 10)
returns table (id uuid, idea text, answers jsonb)
language sql stable security invoker set search_path = '' as $$
  select l.id, l.idea, coalesce(i.answers, '{}')
  from public.student_lessons l
  left join public.intake_responses i on i.user_id = l.user_id
  where l.status = 'requested'
  order by l.created_at, l.id
  limit greatest(0, least(max_rows, 50));
$$;

-- ═══ Grants and policies ═══════════════════════════════════════════════════════════════
revoke execute on function private.valid_checks(jsonb) from public, anon, authenticated;
grant execute on function private.valid_checks(jsonb) to service_role;

revoke execute on function public.pending_student_lessons(integer), public.update_intake(jsonb),
  public.owner_add_note(uuid, text), public.owner_delete_note(uuid), public.owner_request_lesson(uuid, text),
  public.owner_save_lesson(uuid, text, text, text, jsonb, boolean), public.owner_unsend_lesson(uuid),
  public.owner_delete_lesson(uuid), public.my_lessons(), public.answer_my_lesson(uuid, text, jsonb)
  from public, anon, authenticated;
grant execute on function public.pending_student_lessons(integer) to service_role;
grant execute on function public.update_intake(jsonb),
  public.owner_add_note(uuid, text), public.owner_delete_note(uuid), public.owner_request_lesson(uuid, text),
  public.owner_save_lesson(uuid, text, text, text, jsonb, boolean), public.owner_unsend_lesson(uuid),
  public.owner_delete_lesson(uuid), public.my_lessons(), public.answer_my_lesson(uuid, text, jsonb)
  to authenticated;

alter table public.student_notes enable row level security;
alter table public.student_lessons enable row level security;
revoke all on public.student_notes, public.student_lessons from public, anon, authenticated;
-- Core only reads requests and fills them in. It has no way to the notes.
revoke all on public.student_notes from service_role;
revoke all on public.student_lessons from service_role;
grant select on public.student_lessons to service_role;
grant update (status, title, body, exercise, checks) on public.student_lessons to service_role;

grant select on public.student_notes, public.student_lessons to authenticated;
create policy student_notes_owner on public.student_notes for select to authenticated
  using (private.is_owner((select auth.uid())));
create policy student_lessons_owner on public.student_lessons for select to authenticated
  using (private.is_owner((select auth.uid())));

comment on table public.student_notes is 'The owner''s private call notes. Only the owner reads or writes them.';
comment on table public.student_lessons is 'Lessons for one student: drafted by Red Oak Core, edited and sent by the owner. Students use my_lessons().';
