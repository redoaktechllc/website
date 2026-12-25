// Lessons made for one student, and changing a sent survey.
import { describe, expect, it } from "vitest";
import { lessonStatus } from "@/lib/portal/personal";
import { portalState, type PortalFacts } from "@/lib/portal/state";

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
