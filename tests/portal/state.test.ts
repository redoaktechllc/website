// portalState(): plan labels, banners, the one primary action and roadmap statuses
// (plan §7 "Home and access states" and "Roadmap", D24 free tier).
import { describe, expect, it } from "vitest";
import { portalState, type PortalFacts } from "@/lib/portal/state";

const L1 = [
  { slug: "how-ai-works", level: "1", title: "How AI works, and when to trust it", sortOrder: 1, access: "free" as const, homeworkCount: 3 },
  { slug: "choosing-ai-tools", level: "1", title: "Choosing your AI tools", sortOrder: 2, access: "member" as const, homeworkCount: 2 },
  { slug: "ai-safety-privacy", level: "1", title: "AI safety, privacy and spotting fakes", sortOrder: 3, access: "member" as const, homeworkCount: 2 },
  { slug: "prompt-engineering", level: "1", title: "Prompt engineering that works", sortOrder: 4, access: "member" as const, homeworkCount: 2 },
];
const allDone = { "how-ai-works": 3, "choosing-ai-tools": 2, "ai-safety-privacy": 2, "prompt-engineering": 2 };

const facts = (over: Partial<PortalFacts> = {}): PortalFacts => ({
  now: new Date("2027-01-15T12:00:00Z"),
  membersOpen: true,
  memberAccess: false,
  profile: { role: "client", displayName: null, sessionOneHeldAt: null },
  orders: [],
  subscription: null,
  intake: null,
  lessons: L1,
  ticks: {},
  signedOff: [],
  ...over,
});
const member = (over: Partial<PortalFacts> = {}) =>
  facts({
    memberAccess: true,
    orders: [{ offer: "jumpstart", status: "paid" }],
    intake: { submittedAt: "2027-01-01T00:00:00Z", waivedAt: null },
    profile: { role: "client", displayName: "Ana", sessionOneHeldAt: "2027-01-02T00:00:00Z" },
    ...over,
  });

describe("plan and primary action", () => {
  it.each<[string, Partial<PortalFacts>, string, string]>([
    ["free account", {}, "free", "continue"],
    ["free account, free lessons done", { ticks: { "how-ai-works": 3 } }, "free", "book_clarity_call"],
    ["single session buyer", { orders: [{ offer: "coaching-session", status: "paid" }] }, "single-session", "book_session"],
    ["gift buyer", { orders: [{ offer: "gift", status: "paid" }] }, "gift-buyer", "continue"],
    ["audit buyer", { orders: [{ offer: "audit", status: "paid" }] }, "audit", "continue"],
    ["refunded jumpstart is not a program", { orders: [{ offer: "jumpstart", status: "refunded" }] }, "free", "continue"],
    ["released gift recipient", { memberAccess: true }, "gifted", "start_intake"],
  ])("%s", (_name, over, plan, action) => {
    const s = portalState(facts(over));
    expect([s.plan, s.primary.kind]).toEqual([plan, action]);
  });

  it("orders the member actions: intake, session one, continue, level review", () => {
    expect(portalState(member({ intake: null })).primary.kind).toBe("start_intake");
    expect(portalState(member({ profile: { role: "client", displayName: null, sessionOneHeldAt: null } })).primary.kind).toBe("book_session_one");
    expect(portalState(member()).primary).toEqual({ kind: "continue", slug: "how-ai-works", title: "How AI works, and when to trust it" });
    expect(portalState(member({ ticks: allDone })).primary).toEqual({ kind: "book_level_review", level: "1" });
    expect(portalState(member({ ticks: allDone, signedOff: ["1"] })).primary.kind).toBe("book_session");
  });

  it("puts a failed card first", () => {
    const s = portalState(member({
      orders: [],
      intake: null,
      subscription: { status: "past_due", paidThrough: "2027-01-12T00:00:00Z", currentPeriodEnd: "2027-01-12T00:00:00Z", cancelAtPeriodEnd: false },
    }));
    expect(s.plan).toBe("weekly");
    expect(s.banner).toEqual({ kind: "past_due", graceUntil: "2027-01-19T00:00:00.000Z" });
    expect(s.primary.kind).toBe("update_card");
  });

  it("shows the owner everything without intake", () => {
    const s = portalState(facts({ memberAccess: true, profile: { role: "owner", displayName: "Giancarlo", sessionOneHeldAt: null } }));
    expect([s.plan, s.learning, s.intakeRequired, s.banner]).toEqual(["owner", "member", false, null]);
  });
});

describe("banners", () => {
  it("says member access opens soon to paid clients while closed", () => {
    const s = portalState(facts({ membersOpen: false, orders: [{ offer: "jumpstart", status: "paid" }] }));
    expect(s.banner).toEqual({ kind: "closed" });
    expect(s.learning).toBe("free");
    expect(s.primary.kind).toBe("continue"); // the free lessons still work
  });

  it("shows scheduled cancellation with its end date", () => {
    const s = portalState(member({
      orders: [],
      subscription: { status: "active", paidThrough: "2027-02-01T00:00:00Z", currentPeriodEnd: "2027-02-01T00:00:00Z", cancelAtPeriodEnd: true },
    }));
    expect(s.banner).toEqual({ kind: "cancel_scheduled", accessUntil: "2027-02-01T00:00:00Z" });
  });

  it("shows an ended subscription without lifetime access as ended, with free learning", () => {
    const s = portalState(facts({
      subscription: { status: "canceled", paidThrough: "2027-01-01T00:00:00Z", currentPeriodEnd: null, cancelAtPeriodEnd: false },
    }));
    expect([s.plan, s.banner?.kind, s.learning]).toEqual(["weekly", "ended", "free"]);
  });
});

describe("roadmap", () => {
  it("locks member lessons for free accounts and marks the current lesson", () => {
    const s = portalState(facts({ ticks: { "how-ai-works": 1 } }));
    const l1 = s.roadmap[0];
    expect(l1.lessons.map((l) => [l.slug, l.status, l.current])).toEqual([
      ["how-ai-works", "in_progress", true],
      ["choosing-ai-tools", "locked", false],
      ["ai-safety-privacy", "locked", false],
      ["prompt-engineering", "locked", false],
    ]);
    expect(s.currentLesson).toBe("how-ai-works");
  });

  it("keeps member lessons locked until the intake is done", () => {
    const s = portalState(member({ intake: { submittedAt: null, waivedAt: null } }));
    expect(s.learning).toBe("free");
    expect(s.roadmap[0].lessons[1].status).toBe("locked");
    expect(portalState(member({ intake: { submittedAt: null, waivedAt: "2027-01-03T00:00:00Z" } })).learning).toBe("member");
  });

  it("shows levels without lessons as coming later and counts progress", () => {
    const s = portalState(member({ ticks: { "how-ai-works": 3, "choosing-ai-tools": 1 } }));
    expect(s.roadmap.map((l) => l.id)).toEqual(["1", "2", "3", "4"]);
    expect(s.roadmap[1].lessons.every((l) => l.status === "coming_later")).toBe(true);
    expect([s.roadmap[0].status, s.roadmap[0].done, s.roadmap[0].total]).toEqual(["in_progress", 1, 4]);
    expect(s.currentLesson).toBe("choosing-ai-tools");
  });

  it("waits for Giancarlo when a level is done, then shows the sign-off", () => {
    expect(portalState(member({ ticks: allDone })).roadmap[0].status).toBe("waiting_signoff");
    expect(portalState(member({ ticks: allDone, signedOff: ["1"] })).roadmap[0].status).toBe("signed_off");
  });

  it("never counts more ticks than homework items", () => {
    const s = portalState(member({ ticks: { "how-ai-works": 9 } }));
    expect(s.roadmap[0].lessons[0]).toMatchObject({ done: 3, total: 3, status: "done" });
  });
});

describe("personalized plan (learning_plans from Red Oak Core)", () => {
  const plan = (over: Partial<NonNullable<PortalFacts["plan"]>> = {}): NonNullable<PortalFacts["plan"]> => ({
    path: ["prompt-engineering", "how-ai-works", "choosing-ai-tools"],
    start: "prompt-engineering",
    rationale: "  TODO(copy) because you write a lot  ",
    followUp: [],
    intakeVersion: 1,
    ...over,
  });

  it.each<[string, Partial<NonNullable<PortalFacts["plan"]>> | null, string[], string | null]>([
    ["no plan: curriculum order, Level 1 first", null,
      ["how-ai-works", "choosing-ai-tools", "ai-safety-privacy", "prompt-engineering"], "how-ai-works"],
    ["plan path first, then the rest", {},
      ["prompt-engineering", "how-ai-works", "choosing-ai-tools", "ai-safety-privacy"], "prompt-engineering"],
    ["start outside the path order still wins", { start: "choosing-ai-tools" },
      ["prompt-engineering", "how-ai-works", "choosing-ai-tools", "ai-safety-privacy"], "choosing-ai-tools"],
    ["no start: first open lesson on the path", { start: null, path: ["ai-safety-privacy"] },
      ["ai-safety-privacy", "how-ai-works", "choosing-ai-tools", "prompt-engineering"], "ai-safety-privacy"],
    ["unknown and repeated slugs are ignored", { start: null, path: ["level-9-thing", "prompt-engineering", "prompt-engineering"] },
      ["prompt-engineering", "how-ai-works", "choosing-ai-tools", "ai-safety-privacy"], "prompt-engineering"],
  ])("%s", (_name, p, order, current) => {
    const s = portalState(member(p ? { plan: plan(p) } : {}));
    expect(s.order).toEqual(order);
    expect(s.roadmap[0].lessons.map((l) => l.slug)).toEqual(order); // all Level 1 here
    expect(s.currentLesson).toBe(current);
    expect(s.roadmap[0].lessons.filter((l) => l.current).map((l) => l.slug)).toEqual(current ? [current] : []);
  });

  it("skips a finished or locked start and continues along the path", () => {
    const done = portalState(member({ plan: plan(), ticks: { "prompt-engineering": 2 } }));
    expect(done.currentLesson).toBe("how-ai-works");
    // A free account can't open member lessons: the plan's free lesson becomes current.
    const free = portalState(facts({ plan: plan() }));
    expect(free.currentLesson).toBe("how-ai-works");
    expect(free.primary).toEqual({ kind: "continue", slug: "how-ai-works", title: "How AI works, and when to trust it" });
  });

  it("drives the Continue action from the plan", () => {
    expect(portalState(member({ plan: plan() })).primary).toEqual({ kind: "continue", slug: "prompt-engineering", title: "Prompt engineering that works" });
  });

  it("shows the trimmed rationale, or none", () => {
    expect(portalState(member({ plan: plan() })).rationale).toBe("TODO(copy) because you write a lot");
    expect(portalState(member({ plan: plan({ rationale: "  " }) })).rationale).toBeNull();
    expect(portalState(member()).rationale).toBeNull();
  });

  it("offers follow-up questions only until they are answered", () => {
    const q = [{ key: "tasks", question: "TODO(copy)", kind: "text" as const }];
    const intake = (version: number) => ({ submittedAt: "2027-01-01T00:00:00Z", waivedAt: null, version });
    expect(portalState(member({ plan: plan({ followUp: q, intakeVersion: 1 }), intake: intake(1) })).followUp).toEqual(q);
    // Answered: the intake moved to version 2, the plan still covers version 1.
    expect(portalState(member({ plan: plan({ followUp: q, intakeVersion: 1 }), intake: intake(2) })).followUp).toEqual([]);
    // Waived without a submitted intake: nothing to follow up on.
    expect(portalState(member({ plan: plan({ followUp: q }), intake: { submittedAt: null, waivedAt: "2027-01-01T00:00:00Z" } })).followUp).toEqual([]);
  });
});
