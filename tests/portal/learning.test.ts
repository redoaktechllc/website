// The intake's rules, courses on the roadmap, and lesson navigation.
import { describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { cleanAnswers, QUESTIONS, resumeAt, saveDraft } from "@/lib/portal/intake";
import { loadLesson, neighbours } from "@/lib/portal/lesson";
import { portalState, type PortalFacts } from "@/lib/portal/state";

const required = Object.fromEntries(QUESTIONS.filter((q) => q.required).map((q) => [q.key, q.choices?.[0] ?? "x"]));

describe("intake", () => {
  it("has at most ten questions in the shape the database accepts", () => {
    expect(QUESTIONS.length).toBeLessThanOrEqual(10);
    for (const q of QUESTIONS) expect(q.key).toMatch(/^[a-z][a-z0-9_]{0,39}$/);
  });

  it("resumes at the first gap, without asking a skipped question again", () => {
    expect(resumeAt({})).toBe(0);
    expect(resumeAt({ goal: "x" })).toBe(1);
    expect(resumeAt({ goal: "x", project: "y", topics: [], role: " " })).toBe(2);
    expect(resumeAt(required)).toBe(QUESTIONS.length - 1); // the optional last question
    expect(resumeAt({ ...required, notes: "x" })).toBe(QUESTIONS.length);
  });

  it("keeps only real answers", () => {
    expect(cleanAnswers({ goal: "  a ", role: " ", ai_use: "Made up", tools: ["Claude", "Nope"], other: "x", notes: "y".repeat(600) })).toEqual({ goal: "a", tools: ["Claude"], notes: "y".repeat(500) });
  });

  it("updates the caller's draft and inserts only when there is none", async () => {
    for (const existing of [true, false]) {
      const calls: string[] = [];
      const b = {
        update: () => (calls.push("update"), b),
        insert: async (row: unknown) => (calls.push(JSON.stringify(row)), { error: null }),
        eq: () => b,
        select: async () => ({ data: existing ? [{ user_id: "u" }] : [], error: null }),
      };
      expect(await saveDraft({ from: () => b } as unknown as SupabaseClient, "u", { goal: "x" })).toBeNull();
      expect(calls).toEqual(existing ? ["update"] : ["update", '{"user_id":"u","answers":{"goal":"x"}}']);
    }
  });
});

const row = (slug: string, sortOrder: number, over = {}) => ({ slug, level: "1", title: slug, sortOrder, access: "free" as const, homeworkCount: 1, ...over });
const facts = (over: Partial<PortalFacts> = {}): PortalFacts => ({
  now: new Date("2027-01-15T12:00:00Z"), membersOpen: true, memberAccess: false, profile: { role: "client", displayName: null, sessionOneHeldAt: null },
  orders: [], subscription: null, intake: null, ticks: {}, signedOff: [],
  lessons: [row("how-ai-works", 1), row("forms", 2, { course: "PHP" }), row("intro", 1, { course: "PHP" }), row("paid", 3, { course: "PHP", access: "member" })],
  ...over,
});

describe("courses", () => {
  it("sit beside the levels, in order, without changing a level's count", () => {
    const s = portalState(facts({ ticks: { intro: 1 } }));
    expect(s.roadmap[0].total).toBe(1);
    expect(s.courses).toMatchObject([{ title: "PHP", done: 1, total: 3 }]);
    expect(s.courses[0].lessons.map((l) => [l.slug, l.status])).toEqual([["intro", "done"], ["forms", "available"], ["paid", "locked"]]);
    expect(s.order).toEqual(["how-ai-works", "intro", "forms", "paid"]);
  });

  it("can hold the current lesson, with its level for the address", () => {
    const s = portalState(facts({ ticks: { "how-ai-works": 1 } }));
    expect([s.currentLesson, s.currentLevel]).toEqual(["intro", "1"]);
    expect(portalState(facts({ plan: { path: ["forms"], start: "forms", rationale: null, followUp: [], intakeVersion: 1 } })).currentLesson).toBe("forms");
  });

  it("link to neighbours the client can open", () => {
    const s = portalState(facts());
    expect([neighbours(s, "forms").previous?.slug, neighbours(s, "forms").next]).toEqual(["intro", null]);
    expect(neighbours(s, "unknown")).toEqual({ previous: null, next: null });
  });
});

describe("loadLesson", () => {
  const client = (rows: unknown[], ticks: string[] = []) => {
    const b = { select: () => b, eq: () => b, then: (r: (v: unknown) => unknown) => Promise.resolve({ data: ticks.map((item) => ({ item })), error: null }).then(r) };
    return { rpc: async () => ({ data: rows, error: null }), from: () => b } as unknown as SupabaseClient;
  };
  it("reports no access as no lesson", async () => {
    expect(await loadLesson(client([]), "u", "x")).toEqual({ lesson: null });
  });
  it("drops unsafe video addresses and ticks for items that no longer exist", async () => {
    const r = await loadLesson(client([{ level: "1", title: "T", body: "B", video_url: "javascript:x", transcript: "", homework: [{ id: "read", label: "Read" }, { bad: 1 }] }], ["read", "gone"]), "u", "x");
    expect(r).toMatchObject({ lesson: { videoUrl: null, transcript: null, homework: [{ id: "read", label: "Read" }], done: ["read"] } });
  });
});
