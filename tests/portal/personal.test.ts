// Lessons made for one student: what the owner is told, and what stops a bad draft being sent.
import { describe, expect, it } from "vitest";
import { cleanDraft, draftProblem, lessonStatus, missed, type Draft } from "@/lib/portal/personal";
import { portalState, type PortalFacts } from "@/lib/portal/state";

const check = { question: "Which?", choices: ["a", "b"], answer: 1, why: "Because." };
const draft = (over: Partial<Draft> = {}): Draft => ({ title: "T", body: "B", exercise: "E", checks: [check], ...over });

it("lists what was missed on the first try", () => {
  expect(missed({ checks: [check, check], first_picks: [0, 1] })).toEqual([{ question: "Which?", picked: "a", right: "b" }]);
  expect(missed({ checks: [check], first_picks: null })).toEqual([]);
});

it("names the problem in a draft before it is saved", () => {
  expect(draftProblem(draft())).toBeNull();
  expect(draftProblem(draft({ checks: [] }))).toBeNull();
  expect(draftProblem(draft({ body: " " }))).toMatch(/title, the lesson/);
  expect(draftProblem(draft({ checks: [check, { ...check, why: "" }] }))).toMatch(/question 2/);
  expect(draftProblem(draft({ checks: [{ ...check, choices: ["a", "a "] }] }))).toMatch(/the same/);
  expect(cleanDraft(draft({ title: " T " })).title).toBe("T");
});

it("says how far a student is", () => {
  expect(lessonStatus({ worked_at: null, completed_at: null })).toBe("New");
  expect(lessonStatus({ worked_at: "x", completed_at: null })).toBe("Started");
  expect(lessonStatus({ worked_at: "x", completed_at: "x" })).toBe("Done");
});

describe("surveySent", () => {
  const facts = (over: Partial<PortalFacts>): PortalFacts => ({
    now: new Date("2027-01-15T12:00:00Z"), membersOpen: false, memberAccess: false, profile: { role: "client", displayName: null, sessionOneHeldAt: null },
    orders: [], subscription: null, intake: null, lessons: [], ticks: {}, signedOff: [], ...over,
  });
  it("lets a student change a sent survey, not a waived one", () => {
    expect(portalState(facts({})).surveySent).toBe(false);
    expect(portalState(facts({ intake: { submittedAt: "2027-01-01", waivedAt: null } })).surveySent).toBe(true);
    expect(portalState(facts({ intake: { submittedAt: null, waivedAt: "2027-01-01" } })).surveySent).toBe(false);
  });
});
