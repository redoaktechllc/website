// Courses, prerequisites and the owner's client actions (20261224120000_portal_learning.sql).
import { beforeEach, describe, expect, it } from "vitest";
import { freshDb } from "./harness";

let db: Awaited<ReturnType<typeof freshDb>>;
beforeEach(async () => {
  db = await freshDb();
});

const send = (slug: string, order: number, prerequisites: string[] = [], published = true) =>
  db.as(
    "service_role",
    `insert into public.lessons (slug, course, level, title, sort_order, body, homework, prerequisites, published)
     values ($1, 'Synthetic course', '1', $1, $2, 'Body', '[{"id":"read","label":"Read"}]', $3, $4)`,
    [slug, order, prerequisites, published],
  );

describe("courses", () => {
  it("sit beside the AI Journey and carry their own published prerequisites", async () => {
    await send("intro-php", 1);
    await send("forms", 2, ["intro-php", "hidden"]);
    await send("hidden", 3, ["intro-php"], false);
    const rows = await db.as<{ slug: string; prerequisites: string[] }>("service_role", `select * from public.plan_catalog()`);
    expect(rows.map((r) => r.slug)).toEqual(["how-ai-works", "choosing-ai-tools", "ai-safety-privacy", "prompt-engineering", "intro-php", "forms"]);
    expect(rows.map((r) => r.prerequisites)).toEqual([[], ["how-ai-works"], ["choosing-ai-tools"], ["ai-safety-privacy"], [], ["intro-php"]]);
  });

  it("show their outline to a client, never the text of a member lesson", async () => {
    await send("intro-php", 1);
    await send("hidden", 2, [], false);
    const a = await db.user("a@example.com");
    expect(await db.as(a, `select slug from public.lessons where course is not null`)).toEqual([{ slug: "intro-php" }]);
    expect(await db.fails(a, `select body from public.lessons`)).toMatch(/permission denied/);
    expect(await db.as(a, `select * from public.get_lesson('intro-php')`)).toEqual([]);
    expect(await db.fails(a, `update public.lessons set course = 'x'`)).toMatch(/permission denied/);
  });

  it("keep AI Journey order unique", async () => {
    expect(await db.fails("service_role", `insert into public.lessons (slug, level, title, sort_order) values ('dup', '1', 'x', 1)`)).toMatch(/lessons_journey_order/);
  });
});

describe("owner actions", () => {
  const calls = [`select public.owner_sign_off($1, '1', true)`, `select public.owner_session_one($1, true)`, `select public.owner_waive_intake($1, true)`];

  it("refuse everyone but the owner", async () => {
    const a = await db.user("a@example.com");
    for (const sql of calls) {
      expect(await db.fails(a, sql, [a.uid])).toMatch(/not_owner/);
      expect(await db.fails("anon", sql, [a.uid])).toMatch(/permission denied/);
    }
  });

  it("sign off, mark session one and waive the intake, and undo each", async () => {
    const a = await db.user("a@example.com");
    const owner = await db.user("owner@example.com", { owner: true });
    for (const sql of calls) await db.as(owner, sql, [a.uid]);
    const state = () =>
      db.as<Record<string, unknown>>(
        "postgres",
        `select (select count(*)::int from public.level_signoffs where user_id = $1 and signed_by = $2) as signed,
                (select session_one_held_at is not null from public.profiles where id = $1) as held,
                (select intake_waived_at is not null from public.intake_responses where user_id = $1) as waived`,
        [a.uid, owner.uid],
      );
    expect(await state()).toEqual([{ signed: 1, held: true, waived: true }]);
    for (const sql of calls) await db.as(owner, sql.replace("true", "false"), [a.uid]);
    expect(await state()).toEqual([{ signed: 0, held: false, waived: false }]);
    expect(await db.fails(owner, `select public.owner_sign_off($1, '9', true)`, [a.uid])).toMatch(/check constraint/);
  });

  it("never touch an intake the client already submitted", async () => {
    const a = await db.user("a@example.com");
    const owner = await db.user("owner@example.com", { owner: true });
    await db.as(a, `select public.submit_intake('{"goal":"x"}')`);
    await db.as(owner, calls[2], [a.uid]);
    expect(await db.as("postgres", `select intake_waived_at, answers from public.intake_responses`)).toEqual([{ intake_waived_at: null, answers: { goal: "x" } }]);
  });
});
