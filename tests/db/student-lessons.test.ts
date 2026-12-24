// Lessons made for one student, call notes and changed surveys (20261224190000_student_lessons.sql).
import { beforeEach, describe, expect, it } from "vitest";
import { freshDb } from "./harness";

type Uid = { uid: string };
let db: Awaited<ReturnType<typeof freshDb>>;
let a: Uid, b: Uid, owner: Uid;
beforeEach(async () => {
  db = await freshDb();
  a = await db.user("a@example.com");
  b = await db.user("b@example.com");
  owner = await db.user("owner@example.com", { owner: true });
});
const CHECKS = [
  { question: "One?", choices: ["x", "y"], answer: 1, why: "Because y." },
  { question: "Two?", choices: ["x", "y", "z"], answer: 0, why: "Because x." },
];
const request = async () => (await db.as<{ id: string }>(owner, `select public.owner_request_lesson($1, 'Reply faster') as id`, [a.uid]))[0].id;
const save = (id: string, send: boolean, checks: unknown = CHECKS) =>
  [`select public.owner_save_lesson($1, 'Title', 'Body', 'Try it', $2, $3)`, [id, JSON.stringify(checks), send]] as [string, unknown[]];
const answer = async (id: string, work: string, picks: unknown, who = a) =>
  (await db.as<{ r: { completed: boolean; marks: { right: boolean; why: string }[] } }>(who, `select public.answer_my_lesson($1, $2, $3) as r`, [id, work, picks === null ? null : JSON.stringify(picks)]))[0].r;
const mine = (who: Uid) => db.as<Record<string, unknown>>(who, `select * from public.my_lessons()`);

describe("student lessons", () => {
  it("go from a request, through Core and the owner, to that student only", async () => {
    await db.as(a, `insert into public.intake_responses (user_id, answers) values ($1, '{"goal":"x"}')`, [a.uid]);
    const id = await request();
    expect(await db.as("service_role", `select * from public.pending_student_lessons()`)).toEqual([{ id, idea: "Reply faster", answers: { goal: "x" } }]);
    await db.as("service_role", `update public.student_lessons set status = 'draft', title = 'T', body = 'B', exercise = 'E', checks = $2 where id = $1 and status = 'requested'`, [id, JSON.stringify(CHECKS)]);
    expect(await db.as("service_role", `select * from public.pending_student_lessons()`)).toEqual([]);
    expect(await mine(a)).toEqual([]);
    await db.as(owner, ...save(id, true));
    const [row] = await mine(a);
    expect(row).toMatchObject({ id, title: "Title", checks: [{ question: "One?", choices: ["x", "y"] }, { question: "Two?", choices: ["x", "y", "z"] }] });
    expect(JSON.stringify(row)).not.toMatch(/answer|why|Because/);
    expect(await mine(b)).toEqual([]);
    expect(await db.as(a, `select * from public.student_lessons`)).toEqual([]);
    expect(await db.fails(owner, ...save(id, false))).toMatch(/lesson_not_editable/);
  });

  it("are done when every answer is right and the exercise is written", async () => {
    const id = await request();
    await db.as(owner, ...save(id, true));
    expect(await answer(id, "", [1, 0])).toMatchObject({ completed: false, marks: [{ right: true }, { right: true }] });
    expect(await answer(id, "My work", null)).toEqual({ completed: false, marks: [] });
    expect(await answer(id, "My work", [0, 0])).toEqual({ completed: false, marks: [{ right: false, why: "Because y." }, { right: true, why: "Because x." }] });
    expect((await answer(id, "My work", [1, 0])).completed).toBe(true);
    expect((await answer(id, "Better work", null)).completed).toBe(true);
    const [row] = await db.as<Record<string, unknown>>(owner, `select work, picks, first_picks from public.student_lessons`);
    expect(row).toEqual({ work: "Better work", picks: [1, 0], first_picks: [1, 0] });
    for (const bad of [[1], [1, 9], ["1", 0], {}]) await expect(answer(id, "x", bad)).rejects.toThrow(/picks_invalid/);
    await expect(answer(id, "x", [1, 0], b)).rejects.toThrow(/lesson_not_found/);
  });

  it("can be taken back or deleted until the student starts", async () => {
    const id = await request();
    await db.as(owner, ...save(id, true));
    await db.as(owner, `select public.owner_unsend_lesson($1)`, [id]);
    expect(await mine(a)).toEqual([]);
    await expect(answer(id, "x", null)).rejects.toThrow(/lesson_not_found/);
    await db.as(owner, ...save(id, true));
    await answer(id, "x", null);
    for (const fn of ["owner_unsend_lesson", "owner_delete_lesson"]) expect(await db.fails(owner, `select public.${fn}($1)`, [id])).toMatch(/lesson_in_use/);
    const other = await request();
    await db.as(owner, `select public.owner_delete_lesson($1)`, [other]);
    expect((await db.as(owner, `select id from public.student_lessons`)).length).toBe(1);
  });

  it("refuse malformed checks and empty lessons", async () => {
    const id = await request();
    const q = CHECKS[0];
    for (const bad of [{}, [1], [{ ...q, answer: 2 }], [{ ...q, answer: 0.5 }], [{ ...q, answer: null }], [{ ...q, choices: ["x"] }], [{ ...q, choices: ["x", "x"] }], [{ ...q, choices: null }],
      [{ ...q, why: "" }], [{ ...q, extra: 1 }], [{ question: "x" }], Array(5).fill(q)])
      expect(await db.fails(owner, ...save(id, false, bad)), JSON.stringify(bad)).toMatch(/check constraint/);
    expect(await db.fails(owner, `select public.owner_save_lesson($1, ' ', 'b', 'e', '[]', true)`, [id])).toMatch(/student_lessons_ready/);
  });
});

describe("only the owner", () => {
  it("runs owner functions; students and visitors are refused", async () => {
    const id = await request();
    const calls: [string, unknown[]][] = [
      [`select public.owner_request_lesson($1, 'x')`, [a.uid]], save(id, true), [`select public.owner_unsend_lesson($1)`, [id]],
      [`select public.owner_delete_lesson($1)`, [id]], [`select public.owner_add_note($1, 'x')`, [a.uid]], [`select public.owner_delete_note($1)`, [id]],
    ];
    for (const [sql, params] of calls) {
      expect(await db.fails(a, sql, params)).toMatch(/not_owner/);
      expect(await db.fails("anon", sql, params)).toMatch(/permission denied/);
    }
    for (const sql of [`select * from public.my_lessons()`, `select public.update_intake('{}')`, `select * from public.pending_student_lessons()`]) expect(await db.fails("anon", sql)).toMatch(/permission denied/);
    expect(await db.fails(a, `select * from public.pending_student_lessons()`)).toMatch(/permission denied/);
  });

  it("reads call notes; the student and Core never can", async () => {
    await db.as(owner, `select public.owner_add_note($1, '  Wants the FAQ first ')`, [a.uid]);
    const read = `select note from public.student_notes`;
    expect(await db.as(owner, read)).toEqual([{ note: "Wants the FAQ first" }]);
    expect(await db.as(a, read)).toEqual([]);
    expect(await db.fails("service_role", read)).toMatch(/permission denied/);
    expect(await db.fails(a, `insert into public.student_notes (user_id, note) values ($1, 'x')`, [a.uid])).toMatch(/permission denied/);
    await db.as(owner, `select public.owner_delete_note(id) from public.student_notes`);
    expect(await db.as(owner, read)).toEqual([]);
  });
});

describe("update_intake", () => {
  const read = async () => (await db.as<{ answers: unknown; version: number }>("postgres", `select answers, version from public.intake_responses where user_id = $1`, [a.uid]))[0];
  it("changes a sent survey, keeps follow-ups, and asks for a new profile", async () => {
    await db.config({ intake_required_keys: ["goal"] });
    expect(await db.fails(a, `select public.update_intake('{"goal":"x"}')`)).toMatch(/intake_not_submitted/);
    await db.as(a, `select public.submit_intake('{"goal":"x"}')`);
    await db.as("postgres", `update public.intake_responses set answers = answers || '{"fu_a":"kept"}'`);
    await db.as(a, `select public.update_intake('{"goal":"y","fu_a":"forged","fu_b":"forged"}')`);
    expect(await read()).toEqual({ answers: { goal: "y", fu_a: "kept" }, version: 2 });
    await db.as(a, `select public.update_intake('{"goal":"y"}')`);
    expect((await read()).version).toBe(2);
    expect(await db.fails(a, `select public.update_intake('{"goal":" "}')`)).toMatch(/intake_missing:goal/);
    expect(await db.fails(a, `select public.update_intake(null)`)).toMatch(/intake_invalid/);
    expect((await db.as("service_role", `select * from public.pending_student_profiles()`)).length).toBe(1);
  });
});
