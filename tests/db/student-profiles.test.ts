// The owner's private student profiles (20261224180000_student_profiles.sql).
import { beforeEach, describe, expect, it } from "vitest";
import { freshDb } from "./harness";

let db: Awaited<ReturnType<typeof freshDb>>;
beforeEach(async () => {
  db = await freshDb();
});
const save = (uid: string, version = 1, talk: string[] = ["Ask about the bakery"]) =>
  db.as("service_role", `insert into public.student_profiles (user_id, intake_version, summary, talk_about) values ($1, $2, 'Runs a bakery.', $3)`, [uid, version, talk]);
const pending = () => db.as<Record<string, unknown>>("service_role", `select * from public.pending_student_profiles()`);

describe("student profiles", () => {
  it("wait for a sent survey, from any account, without a name or email", async () => {
    const a = await db.user("a@example.com");
    await db.as(a, `insert into public.intake_responses (user_id, answers) values ($1, '{"goal":"x"}')`, [a.uid]);
    expect(await pending()).toEqual([]);
    await db.as(a, `select public.submit_intake('{"goal":"x"}')`);
    expect(await pending()).toEqual([{ user_id: a.uid, answers: { goal: "x" }, intake_version: 1 }]);
    await save(a.uid);
    expect(await pending()).toEqual([]);
    await db.as("postgres", `update public.intake_responses set version = 2 where user_id = $1`, [a.uid]);
    expect((await pending()).length).toBe(1);
  });

  it("are read by the owner only, and written by nobody in a browser", async () => {
    const a = await db.user("a@example.com");
    const b = await db.user("b@example.com");
    const owner = await db.user("owner@example.com", { owner: true });
    await save(a.uid);
    const read = `select user_id from public.student_profiles`;
    expect(await db.as(owner, read)).toEqual([{ user_id: a.uid }]);
    expect(await db.as(a, read)).toEqual([]);
    expect(await db.as(b, read)).toEqual([]);
    expect(await db.fails("anon", read)).toMatch(/permission denied/);
    for (const who of [a, owner]) expect(await db.fails(who, `update public.student_profiles set summary = 'x'`)).toMatch(/permission denied/);
    expect(await db.fails(a, `select * from public.pending_student_profiles()`)).toMatch(/permission denied/);
  });

  it("refuse oversized notes", async () => {
    const a = await db.user("a@example.com");
    for (const bad of [["1", "2", "3", "4", "5"], ["x".repeat(241)], [""]]) await expect(save(a.uid, 1, bad)).rejects.toThrow(/check constraint/);
  });
});
