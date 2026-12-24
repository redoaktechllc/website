// learning_plans, pending_plan_requests(), plan_catalog() and answer_follow_up()
// (supabase/migrations/20261223160000_learning_plans.sql). Offline in PGlite as the real roles.
import { beforeEach, describe, expect, it } from "vitest";
import { freshDb } from "./harness";

let db: Awaited<ReturnType<typeof freshDb>>;
beforeEach(async () => {
  db = await freshDb();
});

const PATH = ["how-ai-works", "prompt-engineering", "choosing-ai-tools"];
const FOLLOW_UP = [
  { key: "work_type", question: "TODO(copy) What kind of work?", kind: "single", choices: ["Office", "Field"] },
  { key: "tasks", question: "TODO(copy) Which tasks?", kind: "multi", choices: ["Email", "Reports", "Planning"] },
  { key: "notes", question: "TODO(copy) Anything else?", kind: "text" },
];

/** Core's write: an upsert with the service key. */
const writePlan = (uid: string, p: { path?: string[]; start?: string | null; rationale?: string; follow_up?: unknown; source?: string; intake_version?: number } = {}) =>
  db.as(
    "service_role",
    `insert into public.learning_plans (user_id, path, start, rationale, follow_up, source, intake_version)
     values ($1, $2, $3, $4, $5::jsonb, $6, $7)
     on conflict (user_id) do update set path = excluded.path, start = excluded.start, rationale = excluded.rationale,
       follow_up = excluded.follow_up, source = excluded.source, intake_version = excluded.intake_version`,
    [uid, p.path ?? PATH, p.start === undefined ? PATH[0] : p.start, p.rationale ?? "TODO(copy) rationale", JSON.stringify(p.follow_up ?? []), p.source ?? "model", p.intake_version ?? 1],
  );

const submit = (who: { uid: string }, answers: Record<string, unknown> = { goal: "Use AI at work" }) =>
  db.as(who, `select public.submit_intake($1)`, [JSON.stringify(answers)]);

const pending = () =>
  db.as<{ user_id: string; answers: Record<string, unknown>; intake_version: number; completed: string[] }>("service_role", `select * from public.pending_plan_requests()`);

describe("learning_plans access", () => {
  it("lets a client read only their own plan, through the granted columns", async () => {
    const a = await db.user("a@example.com");
    const b = await db.user("b@example.com");
    await writePlan(a.uid);
    await writePlan(b.uid, { path: ["choosing-ai-tools"], start: "choosing-ai-tools" });
    const rows = await db.as<{ user_id: string; path: string[] }>(a, `select user_id, path, start, rationale, follow_up, intake_version, updated_at from public.learning_plans`);
    expect(rows).toEqual([expect.objectContaining({ user_id: a.uid, path: PATH })]);
    for (const col of ["source", "created_at", "*"]) {
      expect(await db.fails(a, `select ${col} from public.learning_plans`)).toMatch(/permission denied/);
    }
  });

  it("refuses every client write, including to the client's own row", async () => {
    const a = await db.user("a@example.com");
    expect(await db.fails(a, `insert into public.learning_plans (user_id, path, source) values (auth.uid(), '{how-ai-works}', 'model')`)).toMatch(/permission denied/);
    await writePlan(a.uid);
    expect(await db.fails(a, `update public.learning_plans set rationale = 'mine' where user_id = auth.uid()`)).toMatch(/permission denied/);
    expect(await db.fails(a, `delete from public.learning_plans where user_id = auth.uid()`)).toMatch(/permission denied/);
    expect(await db.fails("anon", `select 1 from public.learning_plans`)).toMatch(/permission denied/);
  });

  it("lets the owner read every plan", async () => {
    const a = await db.user("a@example.com");
    const owner = await db.user("owner@example.com", { owner: true });
    await writePlan(a.uid);
    expect(await db.as(owner, `select user_id from public.learning_plans`)).toHaveLength(1);
  });
});

describe("learning_plans validation", () => {
  it("accepts only real lesson slugs, no repeats, and a start inside the path", async () => {
    const a = await db.user("a@example.com");
    expect(await db.fails("service_role", `insert into public.learning_plans (user_id, path, source) values ($1, '{how-ai-works,made-up}', 'model')`, [a.uid])).toMatch(/plan_unknown_lesson:made-up/);
    expect(await db.fails("service_role", `insert into public.learning_plans (user_id, path, source) values ($1, '{how-ai-works,how-ai-works}', 'model')`, [a.uid])).toMatch(/plan_duplicate_lesson/);
    expect(await db.fails("service_role", `insert into public.learning_plans (user_id, path, start, source) values ($1, '{how-ai-works}', 'prompt-engineering', 'model')`, [a.uid])).toMatch(/plan_start_not_in_path/);
    expect(await db.fails("service_role", `insert into public.learning_plans (user_id, path, source) values ($1, '{how-ai-works}', 'robot')`, [a.uid])).toMatch(/check constraint/);
    expect(await db.fails("service_role", `insert into public.learning_plans (user_id, path, rationale, source) values ($1, '{how-ai-works}', $2, 'model')`, [a.uid, "x".repeat(401)])).toMatch(/check constraint/);
    // An update is checked too.
    await writePlan(a.uid);
    expect(await db.fails("service_role", `update public.learning_plans set path = '{nope}' where user_id = $1`, [a.uid])).toMatch(/plan_unknown_lesson:nope/);
  });

  it("checks the follow-up questions' shape", async () => {
    const a = await db.user("a@example.com");
    await writePlan(a.uid, { follow_up: FOLLOW_UP });
    const bad: unknown[] = [
      [...FOLLOW_UP, { key: "four", question: "q", kind: "text" }], // more than 3
      [{ key: "Bad Key", question: "q", kind: "text" }],
      [{ key: "k", question: "q", kind: "single", choices: ["only one"] }],
      [{ key: "k", question: "q", kind: "text", choices: ["a", "b"] }],
      [{ key: "k", question: "q", kind: "rating" }],
      [{ key: "k", question: "q", kind: "text", extra: 1 }],
      [{ key: "k", question: "q", kind: "text" }, { key: "k", question: "q2", kind: "text" }],
    ];
    for (const f of bad) {
      expect(await db.fails("service_role", `update public.learning_plans set follow_up = $2::jsonb where user_id = $1`, [a.uid, JSON.stringify(f)])).toMatch(/plan_invalid_follow_up/);
    }
  });
});

describe("pending_plan_requests()", () => {
  it("lists submitted intakes without a plan, with answers and completed lessons but no contact data", async () => {
    const a = await db.user("a@example.com");
    await db.user("draft@example.com").then((d) => db.as(d, `insert into public.intake_responses (user_id, answers) values (auth.uid(), '{"goal":"draft"}')`));
    await submit(a);
    for (const item of ["watch", "try", "check"]) {
      await db.as(a, `insert into public.progress (user_id, lesson_slug, item) values (auth.uid(), 'how-ai-works', $1)`, [item]);
    }
    const rows = await pending();
    expect(rows).toEqual([{ user_id: a.uid, answers: { goal: "Use AI at work" }, intake_version: 1, completed: ["how-ai-works"] }]);
    const cols = await db.as<{ name: string }>("postgres",
      `select unnest(proargnames) as name from pg_proc where proname = 'pending_plan_requests'`);
    expect(cols.map((c) => c.name).join(",")).not.toMatch(/email|name/);
  });

  it("excludes users whose plan covers their current intake version, and re-lists after follow-up answers", async () => {
    const a = await db.user("a@example.com");
    await submit(a);
    await writePlan(a.uid, { intake_version: 1, follow_up: FOLLOW_UP });
    expect(await pending()).toHaveLength(0);

    const v = await db.as<{ v: number }>(a, `select public.answer_follow_up($1) as v`, [JSON.stringify({ work_type: "Office", tasks: ["Email"] })]);
    expect(v).toEqual([{ v: 2 }]);
    const rows = await pending();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ intake_version: 2, answers: { goal: "Use AI at work", fu_work_type: "Office", fu_tasks: ["Email"] } });

    await writePlan(a.uid, { intake_version: 2 });
    expect(await pending()).toHaveLength(0);
  });

  it("never re-requests a plan the owner wrote, and skips waived intakes with no answers", async () => {
    const a = await db.user("a@example.com");
    await submit(a);
    await writePlan(a.uid, { source: "owner", intake_version: 0 });
    const w = await db.user("waived@example.com");
    await db.as("service_role", `insert into public.intake_responses (user_id, intake_waived_at) values ($1, now())`, [w.uid]);
    expect(await pending()).toHaveLength(0);
  });

  it("is for the service role only", async () => {
    const a = await db.user("a@example.com");
    for (const fn of ["pending_plan_requests()", "plan_catalog()"]) {
      expect(await db.fails(a, `select * from public.${fn}`)).toMatch(/permission denied/);
      expect(await db.fails("anon", `select * from public.${fn}`)).toMatch(/permission denied/);
    }
  });
});

describe("plan_catalog()", () => {
  it("lists published lessons in order with the previous lesson as prerequisite", async () => {
    await db.as("service_role", `update public.lessons set published = false where slug = 'ai-safety-privacy'`);
    const rows = await db.as<{ slug: string; prerequisites: string[] }>("service_role", `select slug, prerequisites from public.plan_catalog()`);
    expect(rows).toEqual([
      { slug: "how-ai-works", prerequisites: [] },
      { slug: "choosing-ai-tools", prerequisites: ["how-ai-works"] },
      { slug: "prompt-engineering", prerequisites: ["choosing-ai-tools"] },
    ]);
  });
});

describe("answer_follow_up()", () => {
  it("needs a submitted intake and an open follow-up", async () => {
    const a = await db.user("a@example.com");
    expect(await db.fails(a, `select public.answer_follow_up('{"work_type":"Office"}')`)).toMatch(/intake_not_submitted/);
    await submit(a);
    expect(await db.fails(a, `select public.answer_follow_up('{"work_type":"Office"}')`)).toMatch(/follow_up_not_open/);
    await writePlan(a.uid, { follow_up: FOLLOW_UP, intake_version: 1 });
    await db.as(a, `select public.answer_follow_up('{"notes":"x"}')`);
    // Answered: closed until Core writes a plan for version 2.
    expect(await db.fails(a, `select public.answer_follow_up('{"notes":"again"}')`)).toMatch(/follow_up_not_open/);
  });

  it("accepts only the plan's keys and choices", async () => {
    const a = await db.user("a@example.com");
    await submit(a);
    await writePlan(a.uid, { follow_up: FOLLOW_UP, intake_version: 1 });
    expect(await db.fails(a, `select public.answer_follow_up('{}')`)).toMatch(/follow_up_empty/);
    expect(await db.fails(a, `select public.answer_follow_up('{"goal":"overwrite"}')`)).toMatch(/follow_up_unknown:goal/);
    expect(await db.fails(a, `select public.answer_follow_up('{"work_type":"Space"}')`)).toMatch(/follow_up_invalid:work_type/);
    expect(await db.fails(a, `select public.answer_follow_up('{"tasks":["Email","Juggling"]}')`)).toMatch(/follow_up_invalid:tasks/);
    expect(await db.fails(a, `select public.answer_follow_up('{"tasks":"Email"}')`)).toMatch(/follow_up_invalid:tasks/);
    expect(await db.fails(a, `select public.answer_follow_up($1)`, [JSON.stringify({ notes: "x".repeat(501) })])).toMatch(/intake_invalid/);
    // Nothing above changed the intake.
    expect((await db.as<{ version: number }>(a, `select version from public.intake_responses`))[0].version).toBe(1);
  });

  it("changes only the caller's intake", async () => {
    const a = await db.user("a@example.com");
    const b = await db.user("b@example.com");
    await submit(a);
    await submit(b, { goal: "b's goal" });
    await writePlan(a.uid, { follow_up: FOLLOW_UP, intake_version: 1 });
    await db.as(a, `select public.answer_follow_up('{"notes":"from a"}')`);
    const rows = await db.as<{ user_id: string; answers: Record<string, unknown>; version: number }>("service_role", `select user_id, answers, version from public.intake_responses order by version`);
    expect(rows).toEqual([
      { user_id: b.uid, answers: { goal: "b's goal" }, version: 1 },
      { user_id: a.uid, answers: { goal: "Use AI at work", fu_notes: "from a" }, version: 2 },
    ]);
    expect(await db.fails("anon", `select public.answer_follow_up('{"notes":"x"}')`)).toMatch(/permission denied/);
  });
});
