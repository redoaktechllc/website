// The survey is open to every account, and the teacher page counts what students asked for.
import { describe, expect, it } from "vitest";
import { topics } from "@/lib/education";
import { topicDemand } from "@/lib/portal/admin";
import { portalState, type PortalFacts } from "@/lib/portal/state";

const facts = (over: Partial<PortalFacts> = {}): PortalFacts => ({
  now: new Date("2027-01-15T12:00:00Z"), membersOpen: false, memberAccess: false, profile: { role: "client", displayName: null, sessionOneHeldAt: null },
  orders: [], subscription: null, intake: null, lessons: [], ticks: {}, signedOff: [], ...over,
});

describe("surveyOpen", () => {
  it("covers free, single-session and weekly accounts until the survey is sent or waived", () => {
    expect(portalState(facts()).surveyOpen).toBe(true);
    expect(portalState(facts({ orders: [{ offer: "coaching-session", status: "paid" }] })).surveyOpen).toBe(true);
    expect(portalState(facts({ intake: { submittedAt: null, waivedAt: null } })).surveyOpen).toBe(true);
    expect(portalState(facts({ intake: { submittedAt: "2027-01-01", waivedAt: null } })).surveyOpen).toBe(false);
    expect(portalState(facts({ intake: { submittedAt: null, waivedAt: "2027-01-01" } })).surveyOpen).toBe(false);
  });
  it("doesn't unlock or lock lessons for people without member access", () => {
    expect(portalState(facts()).intakeRequired).toBe(false);
  });
  it("never asks the owner", () => {
    expect(portalState(facts({ profile: { role: "owner", displayName: null, sessionOneHeldAt: null } })).surveyOpen).toBe(false);
  });
});

describe("topicDemand", () => {
  it("counts students per topic, most wanted first, and says which have a lesson", () => {
    const [a, b] = topics;
    const d = topicDemand([{ answers: { topics: [a.title, b.title] } }, { answers: { topics: [b.title, "Removed topic"] } }, { answers: {} }], [a.slug]);
    expect(d).toEqual([{ title: b.title, students: 2, lesson: false }, { title: a.title, students: 1, lesson: true }]);
  });
});
