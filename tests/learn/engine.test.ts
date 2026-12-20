import { describe, expect, it } from "vitest";
import {
  buildCampaign,
  campaignProgress,
  curriculum,
  evaluateAchievements,
  gradeCheck,
  idx,
  indexCurriculum,
  lessonComplete,
  mastery,
  matchProject,
  milestoneStatus,
  newlyEarned,
  nodeStatus,
  recommendNext,
  tier,
  topoOrder,
  totalXp,
  XP,
} from "@/lib/learn/engine";
import { simulatedTutor, simulatedVerifier, keywordPlanner } from "@/lib/learn/integrations";
import { topics } from "@/lib/education";
import { emptyState, type LearnerProfile, type LearnerState } from "@/lib/learn/types";

const profile = (over: Partial<LearnerProfile> = {}): LearnerProfile => ({
  experience: "some",
  role: "Business owner",
  goal: "Answer customer questions automatically",
  interests: [],
  projectId: "faq-assistant",
  projectNote: "",
  pace: "steady",
  help: [],
  createdAt: "2026-12-20T00:00:00.000Z",
  ...over,
});

/** Completes a lesson the honest way: exercises written, check passed. */
function complete(state: LearnerState, lessonId: string, firstTry = true): LearnerState {
  const lesson = idx.lessons.get(lessonId)!;
  const exercises = Object.fromEntries(
    lesson.blocks.flatMap((b) => (b.kind === "exercise" ? [[b.id, { text: "A real attempt with enough words in it.", savedAt: "2026-12-20T01:00:00.000Z" }]] : [])),
  );
  return {
    ...state,
    lessons: {
      ...state.lessons,
      [lessonId]: {
        startedAt: "2026-12-20T00:30:00.000Z",
        exercises,
        check: { attempts: firstTry ? 1 : 2, passedAt: "2026-12-20T01:00:00.000Z", firstTry },
      },
    },
  };
}

describe("curriculum data", () => {
  it("indexes without dangling references or prerequisite cycles", () => {
    expect(() => indexCurriculum(curriculum)).not.toThrow();
  });

  it("has the ten initial tracks, each with at least one node", () => {
    expect(curriculum.tracks).toHaveLength(10);
    for (const t of curriculum.tracks) expect(curriculum.nodes.some((n) => n.track === t.id)).toBe(true);
  });

  it("links tracks and nodes to real /education topics", () => {
    const slugs = new Set(topics.map((t) => t.slug));
    for (const t of curriculum.tracks) for (const s of t.topics) expect(slugs.has(s), `${t.id} → ${s}`).toBe(true);
    for (const n of curriculum.nodes) if (n.topic) expect(slugs.has(n.topic), `${n.id} → ${n.topic}`).toBe(true);
  });

  it("gives every lesson a check whose questions have exactly one correct choice", () => {
    for (const l of curriculum.lessons) {
      expect(l.check.length, l.id).toBeGreaterThan(0);
      for (const q of l.check) expect(q.choices.filter((c) => c.correct), `${l.id}/${q.id}`).toHaveLength(1);
    }
  });

  it("never asks a milestone to need an outline node it can't teach", () => {
    for (const p of curriculum.projects)
      for (const m of p.milestones) for (const n of m.needs) expect(idx.nodes.get(n)!.lessons.length, `${m.id} → ${n}`).toBeGreaterThan(0);
  });

  it("rejects a prerequisite cycle", () => {
    const bad = {
      ...curriculum,
      nodes: curriculum.nodes.map((n) => (n.id === "how-llms-work" ? { ...n, prerequisites: ["hallucinations"] } : n)),
    };
    expect(() => indexCurriculum(bad)).toThrow(/cycle/);
  });
});

describe("topoOrder", () => {
  it("puts prerequisites before the nodes that need them", () => {
    const order = topoOrder(["calling-llm-api"], idx);
    expect(order.at(-1)).toBe("calling-llm-api");
    expect(order.indexOf("what-is-an-api")).toBeLessThan(order.indexOf("secrets-keys"));
    expect(order.indexOf("how-llms-work")).toBeLessThan(order.indexOf("prompt-structure"));
  });
});

describe("buildCampaign", () => {
  it("orders steps Learn → Build → Test → Integrate → Ship and never repeats a node", () => {
    const c = buildCampaign(profile());
    expect(c.steps.map((s) => s.stage)).toEqual(["learn", "build", "test", "integrate", "ship"]);
    expect(new Set(c.nodeIds).size).toBe(c.nodeIds.length);
  });

  it("adapts to the selected project", () => {
    const faq = buildCampaign(profile());
    const auto = buildCampaign(profile({ projectId: "weekly-automation" }));
    expect(faq.nodeIds).toContain("calling-llm-api");
    expect(auto.nodeIds).not.toContain("calling-llm-api");
    expect(auto.nodeIds).toContain("automations");
  });

  it("lets experienced learners test out of basics, but beginners get none", () => {
    expect(buildCampaign(profile({ experience: "new" })).assumed).toEqual([]);
    const dev = buildCampaign(profile({ experience: "developer" }));
    expect(dev.assumed).toContain("how-llms-work");
    expect(dev.assumed).toContain("git-github");
    expect(dev.assumed).not.toContain("calling-llm-api");
  });

  it("estimates fewer weeks at a faster pace", () => {
    expect(buildCampaign(profile({ pace: "intensive" })).weeks).toBeLessThan(buildCampaign(profile({ pace: "light" })).weeks);
  });

  it("adds electives from chosen tracks the project doesn't cover", () => {
    const c = buildCampaign(profile({ projectId: "personal-workspace", interests: ["databases"] }));
    expect(c.electives).toContain("data-modeling");
  });
});

describe("status and recommendation", () => {
  const c = buildCampaign(profile());

  it("starts with the first lesson available and later ones locked", () => {
    const s = emptyState();
    expect(nodeStatus("how-llms-work", s, c)).toBe("available");
    expect(nodeStatus("hallucinations", s, c)).toBe("locked");
    expect(nodeStatus("choosing-tools", s, c)).toBe("outline");
    expect(recommendNext(c, s)).toMatchObject({ kind: "lesson", lessonId: "how-llms-work" });
  });

  it("does not count opening a lesson as progress", () => {
    const s = { ...emptyState(), lastLesson: "how-llms-work" };
    expect(totalXp(s)).toBe(0);
    expect(mastery("how-llms-work", s)).toBe(0);
  });

  it("needs the exercise as well as the check to complete a lesson", () => {
    const lesson = idx.lessons.get("how-llms-work")!;
    const passedOnly = { startedAt: "x", exercises: {}, check: { attempts: 1, passedAt: "x", firstTry: true } };
    expect(lessonComplete(lesson, passedOnly)).toBe(false);
    expect(lessonComplete(lesson, complete(emptyState(), "how-llms-work").lessons["how-llms-work"])).toBe(true);
  });

  it("unlocks the next node and resumes an unfinished lesson first", () => {
    let s = complete(emptyState(), "how-llms-work");
    expect(nodeStatus("hallucinations", s, c)).toBe("available");
    s = { ...s, lastLesson: "prompt-structure", lessons: { ...s.lessons, "prompt-structure": { startedAt: "x", exercises: {}, check: { attempts: 1 } } } };
    expect(recommendNext(c, s)).toMatchObject({ kind: "lesson", lessonId: "prompt-structure" });
  });

  it("opens the milestone once its skills are done, then waits for review", () => {
    let s = emptyState();
    for (const id of c.steps[0].nodes) s = complete(s, id);
    expect(recommendNext(c, s)).toEqual({ kind: "milestone", milestoneId: "faq-learn" });
    s = { ...s, submissions: { "faq-learn": { target: "faq-learn", targetKind: "milestone", evidence: [], submittedAt: "x", status: "in-review", reviews: [] } } };
    expect(milestoneStatus(c.steps[0].milestone, s, c)).toBe("review");
    // Review doesn't block learning: the Build step opens, prerequisites first.
    expect(c.steps[1].nodes[0]).toBe("iterating-prompts");
    expect(recommendNext(c, s)).toMatchObject({ kind: "lesson", lessonId: "iterating-prompts" });
  });

  it("keeps a later milestone locked until the earlier one is submitted", () => {
    let s = emptyState();
    for (const step of c.steps.slice(0, 3)) for (const id of step.nodes) s = complete(s, id);
    expect(milestoneStatus(c.steps[2].milestone, s, c)).toBe("locked");
  });

  it("reports per-stage progress and the current stage", () => {
    const s = complete(emptyState(), "how-llms-work");
    const p = campaignProgress(c, s);
    expect(p.current).toBe("learn");
    expect(p.perStep[0]).toMatchObject({ done: 1, total: c.steps[0].nodes.length + 1 });
    expect(p.ratio).toBeGreaterThan(0);
  });
});

describe("mastery and XP", () => {
  it("rewards a first-try pass more than a retry", () => {
    const first = complete(emptyState(), "how-llms-work", true);
    const retry = complete(emptyState(), "how-llms-work", false);
    expect(mastery("how-llms-work", first)).toBeCloseTo(1);
    expect(tier(mastery("how-llms-work", first))).toBe("mastered");
    expect(tier(mastery("how-llms-work", retry))).toBe("practiced");
    expect(totalXp(first)).toBe(XP.checkFirstTry + XP.exercise);
    expect(totalXp(retry)).toBe(XP.checkPassed + XP.exercise);
  });

  it("needs verified work for full mastery of a node with an assignment", () => {
    const s = complete(emptyState(), "iterating-prompts");
    expect(tier(mastery("iterating-prompts", s))).toBe("practiced");
    const verified: LearnerState = {
      ...s,
      submissions: { "prompt-rewrite": { target: "prompt-rewrite", targetKind: "assignment", evidence: [], submittedAt: "x", status: "verified", reviews: [] } },
    };
    expect(tier(mastery("iterating-prompts", verified))).toBe("mastered");
    expect(totalXp(verified) - totalXp(s)).toBe(XP.submitted + XP.assignmentVerified);
  });
});

describe("achievements", () => {
  it("earns only from demonstrated work and reports progress toward the rest", () => {
    const c = buildCampaign(profile());
    expect(newlyEarned(emptyState(), c)).toEqual([]);
    const s = complete(emptyState(), "how-llms-work");
    expect(newlyEarned(s, c)).toEqual(["first-check"]);
    const clean = evaluateAchievements(s, c).find((a) => a.def.id === "clean-five")!;
    expect(clean).toMatchObject({ current: 1, target: 5, earned: false });
  });
});

describe("gradeCheck", () => {
  const lesson = idx.lessons.get("how-llms-work")!;
  const right = Object.fromEntries(lesson.check.map((q) => [q.id, q.choices.findIndex((c) => c.correct)]));

  it("passes only when every question is right", () => {
    expect(gradeCheck(lesson, right).passed).toBe(true);
    expect(gradeCheck(lesson, { ...right, q1: (right.q1 + 1) % 3 }).passed).toBe(false);
    expect(gradeCheck(lesson, {}).passed).toBe(false);
  });
});

describe("simulated integrations", () => {
  it("matches a description to the closest project", () => {
    expect(matchProject("a chatbot for my website").projectId).toBe("faq-assistant");
    expect(matchProject("automate my weekly report email").projectId).toBe("weekly-automation");
  });

  it("starts a beginner with no match on the personal workspace", async () => {
    const r = await keywordPlanner.plan({ ...profile({ experience: "new", goal: "", projectNote: "not sure yet" }) }, idx);
    expect(r).toMatchObject({ projectId: "personal-workspace", simulated: true });
  });

  it("tutor asks before it explains and never gives the check answer", async () => {
    const lesson = idx.lessons.get("how-llms-work")!;
    const node = idx.nodes.get("how-llms-work")!;
    const first = await simulatedTutor.ask({ lesson, node, question: "I'm confused", turn: 0 });
    expect(first.mode).toBe("question");
    const boundary = await simulatedTutor.ask({ lesson, node, question: "just tell me the correct option", turn: 5 });
    expect(boundary.mode).toBe("boundary");
    for (const q of lesson.check) expect(boundary.text).not.toContain(q.choices.find((c) => c.correct)!.text);
  });

  it("verifier really checks formats and labels every review as simulated", async () => {
    const base = { target: "faq-build", targetKind: "milestone" as const, submittedAt: "x", status: "submitted" as const, reviews: [] };
    const ok = await simulatedVerifier.review({ ...base, evidence: [{ kind: "github", value: "https://github.com/me/assistant" }] }, ["r"]);
    expect(ok.status).toBe("in-review");
    expect(ok.reviews.every((r) => r.simulated)).toBe(true);
    const bad = await simulatedVerifier.review({ ...base, evidence: [{ kind: "github", value: "my repo" }] }, ["r"]);
    expect(bad.status).toBe("changes-requested");
  });
});
