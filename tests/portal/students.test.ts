// The survey is open to every account, and the teacher's page stays off this site.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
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

describe("the public site", () => {
  it("has no teacher page and no code for the teacher's actions", () => {
    const files = readdirSync("src", { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => join(f.parentPath, f.name));
    expect(files.length).toBeGreaterThan(100);
    expect(files.filter((f) => /pages\/(.*\/)?(admin|teacher|students)(\.|\/)/.test(f) && !f.startsWith("src/pages/api/"))).toEqual([]);
    expect(files.filter((f) => /\.(astro|tsx?|jsx?)$/.test(f) && !f.startsWith("src/lib/server/") && /["'`](owner_\w+|student_(profiles|lessons|notes))["'`]/.test(readFileSync(f, "utf8")))).toEqual([]);
  });
});
