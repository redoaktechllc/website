// Learning Engine rules as pure functions: campaign building, node status, recommendations,
// mastery, XP and achievements. No browser APIs, so every rule is unit-tested
// (tests/learn/engine.test.ts) and can later run on the server unchanged.
import { lessons } from "./lessons";
import { nodes } from "./nodes";
import { projects } from "./projects";
import { tracks } from "./tracks";
import {
  paceHours,
  stages,
  type Curriculum,
  type LearnerProfile,
  type LearnerState,
  type Lesson,
  type LessonProgress,
  type Milestone,
  type ProjectTemplate,
  type SkillNode,
  type Stage,
} from "./types";

/* ---------------- Curriculum index ---------------- */

export interface Index {
  curriculum: Curriculum;
  tracks: Map<string, Curriculum["tracks"][number]>;
  nodes: Map<string, SkillNode>;
  lessons: Map<string, Lesson>;
  projects: Map<string, ProjectTemplate>;
  milestones: Map<string, { milestone: Milestone; project: ProjectTemplate }>;
  /** Assignment id → the node that owns it. */
  assignments: Map<string, SkillNode>;
}

/** Builds lookups and validates references, so a typo in curriculum data fails loudly in tests. */
export function indexCurriculum(c: Curriculum): Index {
  const idx: Index = {
    curriculum: c,
    tracks: new Map(c.tracks.map((t) => [t.id, t])),
    nodes: new Map(c.nodes.map((n) => [n.id, n])),
    lessons: new Map(c.lessons.map((l) => [l.id, l])),
    projects: new Map(c.projects.map((p) => [p.id, p])),
    milestones: new Map(),
    assignments: new Map(),
  };
  const problems: string[] = [];
  for (const n of c.nodes) {
    if (!idx.tracks.has(n.track)) problems.push(`node ${n.id}: unknown track ${n.track}`);
    for (const p of [...n.prerequisites, ...n.related]) if (!idx.nodes.has(p)) problems.push(`node ${n.id}: unknown node ${p}`);
    for (const l of n.lessons) if (!idx.lessons.has(l)) problems.push(`node ${n.id}: unknown lesson ${l}`);
    if (n.assignment) idx.assignments.set(n.assignment.id, n);
  }
  for (const l of c.lessons) if (!idx.nodes.has(l.node)) problems.push(`lesson ${l.id}: unknown node ${l.node}`);
  for (const p of c.projects) {
    for (const m of p.milestones) {
      idx.milestones.set(m.id, { milestone: m, project: p });
      for (const n of m.needs) if (!idx.nodes.has(n)) problems.push(`milestone ${m.id}: unknown node ${n}`);
    }
    for (const comp of p.architecture.components)
      for (const s of comp.skills) if (!idx.nodes.has(s)) problems.push(`project ${p.id}/${comp.id}: unknown node ${s}`);
  }
  if (problems.length) throw new Error("Curriculum data errors:\n" + problems.join("\n"));
  topoOrder(c.nodes.map((n) => n.id), idx); // throws on a prerequisite cycle
  return idx;
}

export const curriculum: Curriculum = { tracks, nodes, lessons, projects };
export const idx = indexCurriculum(curriculum);

/** The ids plus everything they depend on, prerequisites first. Throws on a cycle. */
export function topoOrder(ids: string[], index: Index): string[] {
  const out: string[] = [];
  const state = new Map<string, "visiting" | "done">();
  const visit = (id: string, path: string[]) => {
    const s = state.get(id);
    if (s === "done") return;
    if (s === "visiting") throw new Error(`Prerequisite cycle: ${[...path, id].join(" → ")}`);
    state.set(id, "visiting");
    for (const p of index.nodes.get(id)?.prerequisites ?? []) visit(p, [...path, id]);
    state.set(id, "done");
    out.push(id);
  };
  for (const id of ids) visit(id, []);
  return out;
}

/* ---------------- Campaign ---------------- */

export interface CampaignStep {
  stage: Stage;
  milestone: Milestone;
  /** Nodes first introduced in this step, prerequisites first. */
  nodes: string[];
}

export interface Campaign {
  project: ProjectTemplate;
  steps: CampaignStep[];
  /** Every node in the campaign, in learning order. */
  nodeIds: string[];
  /** Nodes the learner can test out of (check only) given their experience. */
  assumed: string[];
  /** Published nodes in tracks the learner picked that the project doesn't need. */
  electives: string[];
  /** Estimated lesson and build time, and weeks at the learner's pace. */
  hours: number;
  weeks: number;
}

const TECH_TRACKS = new Set(["frontend", "backend", "apis-integrations", "databases", "build-deploy"]);

/** Nodes an experienced learner may test out of: they still have to pass the check. */
export function assumedNodes(profile: Pick<LearnerProfile, "experience">, ids: string[], index: Index): string[] {
  return ids.filter((id) => {
    const n = index.nodes.get(id);
    if (!n) return false;
    if (profile.experience === "regular") return n.level === "1";
    if (profile.experience === "developer") return n.level === "1" || (TECH_TRACKS.has(n.track) && n.difficulty <= 2);
    return false;
  });
}

const BUILD_HOURS_PER_MILESTONE = 1.5;

export function buildCampaign(profile: LearnerProfile, index: Index = idx): Campaign {
  const project = index.projects.get(profile.projectId) ?? index.curriculum.projects[0];
  const seen = new Set<string>();
  const steps: CampaignStep[] = project.milestones.map((m) => {
    const fresh = topoOrder(m.needs, index).filter((id) => !seen.has(id));
    fresh.forEach((id) => seen.add(id));
    return { stage: m.stage, milestone: m, nodes: fresh };
  });
  const nodeIds = steps.flatMap((s) => s.nodes);
  const assumed = assumedNodes(profile, nodeIds, index);
  const electives = index.curriculum.nodes
    .filter((n) => profile.interests.includes(n.track) && !seen.has(n.id) && n.lessons.length > 0)
    .map((n) => n.id);
  const minutes = nodeIds
    .filter((id) => !assumed.includes(id))
    .flatMap((id) => index.nodes.get(id)?.lessons ?? [])
    .reduce((sum, l) => sum + (index.lessons.get(l)?.minutes ?? 0), 0);
  const hours = Math.round((minutes / 60 + project.milestones.length * BUILD_HOURS_PER_MILESTONE) * 10) / 10;
  const weeks = Math.max(1, Math.ceil(hours / paceHours[profile.pace]));
  return { project, steps, nodeIds, assumed, electives, hours, weeks };
}

/* ---------------- Status ---------------- */

export type NodeStatus = "outline" | "locked" | "available" | "in-progress" | "review" | "done";

export const statusLabel: Record<NodeStatus, string> = {
  outline: "Coming later",
  locked: "Locked",
  available: "Available",
  "in-progress": "In progress",
  review: "Waiting for review",
  done: "Done",
};

const MIN_EXERCISE_CHARS = 20;

export function exerciseIds(lesson: Lesson): string[] {
  return lesson.blocks.flatMap((b) => (b.kind === "exercise" ? [b.id] : []));
}

export function exerciseDone(lp: LessonProgress | undefined, id: string): boolean {
  return (lp?.exercises[id]?.text.trim().length ?? 0) >= MIN_EXERCISE_CHARS;
}

/** A lesson is complete when its check is passed and every exercise has a real attempt. */
export function lessonComplete(lesson: Lesson, lp: LessonProgress | undefined): boolean {
  return Boolean(lp?.check.passedAt) && exerciseIds(lesson).every((id) => exerciseDone(lp, id));
}

export function nodeDone(id: string, state: LearnerState, index: Index = idx): boolean {
  const n = index.nodes.get(id);
  if (!n || n.lessons.length === 0) return false;
  return n.lessons.every((l) => {
    const lesson = index.lessons.get(l);
    return lesson ? lessonComplete(lesson, state.lessons[l]) : false;
  });
}

export function nodeStatus(id: string, state: LearnerState, campaign: Campaign | null, index: Index = idx): NodeStatus {
  const ms = index.milestones.get(id);
  if (ms) return milestoneStatus(ms.milestone, state, campaign, index);
  const n = index.nodes.get(id);
  if (!n || n.lessons.length === 0) return "outline";
  if (nodeDone(id, state, index)) return "done";
  if (n.lessons.some((l) => state.lessons[l])) return "in-progress";
  const assumed = campaign?.assumed.includes(id) ?? false;
  // An outline prerequisite has no content yet, so it never blocks.
  const blocked = n.prerequisites.some((p) => (index.nodes.get(p)?.lessons.length ?? 0) > 0 && !nodeDone(p, state, index));
  return blocked && !assumed ? "locked" : "available";
}

export function milestoneStatus(m: Milestone, state: LearnerState, _campaign: Campaign | null, index: Index = idx): NodeStatus {
  const sub = state.submissions[m.id];
  if (sub?.status === "verified") return "done";
  if (sub?.status === "submitted" || sub?.status === "in-review") return "review";
  if (sub?.status === "changes-requested") return "in-progress";
  const project = index.milestones.get(m.id)?.project;
  const order = project?.milestones ?? [];
  const prev = order[order.indexOf(m) - 1];
  const prevOpen = !prev || Boolean(state.submissions[prev.id]);
  const needsDone = m.needs.every((n) => nodeDone(n, state, index) || (index.nodes.get(n)?.lessons.length ?? 0) === 0);
  return prevOpen && needsDone ? "available" : "locked";
}

/* ---------------- Recommendation ---------------- */

export type NextStep =
  | { kind: "lesson"; lessonId: string; nodeId: string; testOut: boolean }
  | { kind: "milestone"; milestoneId: string }
  | { kind: "waiting"; milestoneId: string }
  | { kind: "complete" };

function firstIncompleteLesson(nodeId: string, state: LearnerState, index: Index): string | undefined {
  return index.nodes.get(nodeId)?.lessons.find((l) => {
    const lesson = index.lessons.get(l);
    return lesson && !lessonComplete(lesson, state.lessons[l]);
  });
}

export function recommendNext(campaign: Campaign, state: LearnerState, index: Index = idx): NextStep {
  // Resume where the learner left off, if that lesson is still open and belongs to the campaign.
  const last = state.lastLesson ? index.lessons.get(state.lastLesson) : undefined;
  if (last && campaign.nodeIds.includes(last.node) && !lessonComplete(last, state.lessons[last.id])) {
    return { kind: "lesson", lessonId: last.id, nodeId: last.node, testOut: campaign.assumed.includes(last.node) };
  }
  let waiting: string | undefined;
  for (const step of campaign.steps) {
    for (const id of step.nodes) {
      const s = nodeStatus(id, state, campaign, index);
      if (s === "available" || s === "in-progress") {
        const lessonId = firstIncompleteLesson(id, state, index);
        if (lessonId) return { kind: "lesson", lessonId, nodeId: id, testOut: campaign.assumed.includes(id) };
      }
    }
    const ms = milestoneStatus(step.milestone, state, campaign, index);
    if (ms === "available" || ms === "in-progress") return { kind: "milestone", milestoneId: step.milestone.id };
    if (ms === "review") waiting ??= step.milestone.id;
    if (ms === "locked") break;
  }
  if (waiting) return { kind: "waiting", milestoneId: waiting };
  return { kind: "complete" };
}

/* ---------------- Progress ---------------- */

export interface StepProgress {
  stage: Stage;
  done: number;
  total: number;
  milestone: NodeStatus;
}

export function campaignProgress(campaign: Campaign, state: LearnerState, index: Index = idx) {
  const perStep: StepProgress[] = campaign.steps.map((s) => {
    const counted = s.nodes.filter((id) => {
      const n = index.nodes.get(id);
      // Outlines and untested assumed nodes don't count toward the total.
      if (!n || n.lessons.length === 0) return false;
      return !campaign.assumed.includes(id) || nodeDone(id, state, index);
    });
    const done = counted.filter((id) => nodeDone(id, state, index)).length;
    const milestone = milestoneStatus(s.milestone, state, campaign, index);
    return { stage: s.stage, done: done + (milestone === "done" ? 1 : 0), total: counted.length + 1, milestone };
  });
  const done = perStep.reduce((a, s) => a + s.done, 0);
  const total = perStep.reduce((a, s) => a + s.total, 0);
  const current = perStep.find((s) => s.milestone !== "done")?.stage ?? stages[stages.length - 1];
  return { perStep, done, total, ratio: total ? done / total : 0, current };
}

/* ---------------- Mastery ---------------- */

export type MasteryTier = "none" | "learning" | "practiced" | "mastered";

export const tierLabel: Record<MasteryTier, string> = {
  none: "Not started",
  learning: "Learning",
  practiced: "Practiced",
  mastered: "Mastered",
};

export function lessonScore(lesson: Lesson, lp: LessonProgress | undefined): number {
  if (!lp) return 0;
  const ex = exerciseIds(lesson);
  const exRatio = ex.length ? ex.filter((id) => exerciseDone(lp, id)).length / ex.length : 1;
  const check = lp.check.passedAt ? (lp.check.firstTry ? 1 : 0.6) : 0;
  return ex.length ? 0.6 * check + 0.4 * exRatio : check;
}

/** 0–1. Earned by passed checks, written exercises and verified work, never by opening a lesson. */
export function mastery(id: string, state: LearnerState, index: Index = idx): number {
  const n = index.nodes.get(id);
  if (!n || n.lessons.length === 0) return 0;
  const scores = n.lessons.map((l) => {
    const lesson = index.lessons.get(l);
    return lesson ? lessonScore(lesson, state.lessons[l]) : 0;
  });
  const lessonPart = scores.reduce((a, b) => a + b, 0) / scores.length;
  if (!n.assignment) return lessonPart;
  const sub = state.submissions[n.assignment.id];
  const work = sub?.status === "verified" ? 1 : sub ? 0.5 : 0;
  return 0.75 * lessonPart + 0.25 * work;
}

export function tier(score: number): MasteryTier {
  if (score >= 0.9) return "mastered";
  if (score >= 0.6) return "practiced";
  if (score > 0) return "learning";
  return "none";
}

/* ---------------- XP ---------------- */

/** XP rewards demonstrated work only. Reading or opening content earns nothing. */
export const XP = {
  checkFirstTry: 40,
  checkPassed: 25,
  exercise: 10,
  submitted: 25,
  assignmentVerified: 75,
  milestoneVerified: 150,
} as const;

export interface XpEntry {
  label: string;
  xp: number;
  at: string;
}

export function xpLedger(state: LearnerState, index: Index = idx): XpEntry[] {
  const out: XpEntry[] = [];
  for (const [lessonId, lp] of Object.entries(state.lessons)) {
    const lesson = index.lessons.get(lessonId);
    if (!lesson) continue;
    if (lp.check.passedAt) {
      out.push({
        label: `${lp.check.firstTry ? "Passed first try" : "Passed check"}: ${lesson.title}`,
        xp: lp.check.firstTry ? XP.checkFirstTry : XP.checkPassed,
        at: lp.check.passedAt,
      });
    }
    for (const id of exerciseIds(lesson)) {
      if (exerciseDone(lp, id)) out.push({ label: `Exercise: ${lesson.title}`, xp: XP.exercise, at: lp.exercises[id].savedAt });
    }
  }
  for (const sub of Object.values(state.submissions)) {
    const title =
      sub.targetKind === "milestone"
        ? index.milestones.get(sub.target)?.milestone.title
        : index.assignments.get(sub.target)?.assignment?.title;
    if (!title) continue;
    out.push({ label: `Submitted: ${title}`, xp: XP.submitted, at: sub.submittedAt });
    if (sub.status === "verified") {
      const at = sub.reviews.at(-1)?.at ?? sub.submittedAt;
      out.push({
        label: `Verified: ${title}`,
        xp: sub.targetKind === "milestone" ? XP.milestoneVerified : XP.assignmentVerified,
        at,
      });
    }
  }
  return out.sort((a, b) => b.at.localeCompare(a.at));
}

export const totalXp = (state: LearnerState, index: Index = idx) => xpLedger(state, index).reduce((a, e) => a + e.xp, 0);

/* ---------------- Achievements ---------------- */

export interface AchievementDef {
  id: string;
  title: string;
  /** What you did to earn it, in plain words. */
  criteria: string;
  progress: (state: LearnerState, campaign: Campaign | null, index: Index) => { current: number; target: number };
}

const passedChecks = (s: LearnerState) => Object.values(s.lessons).filter((l) => l.check.passedAt);
const verifiedSubs = (s: LearnerState) => Object.values(s.submissions).filter((x) => x.status === "verified");
const stageMilestoneDone = (stage: Stage) => (s: LearnerState, c: Campaign | null) => {
  const m = c?.steps.find((x) => x.stage === stage)?.milestone;
  return { current: m && s.submissions[m.id]?.status === "verified" ? 1 : 0, target: 1 };
};

export const achievementDefs: AchievementDef[] = [
  {
    id: "first-check",
    title: "Checked understanding",
    criteria: "Pass your first knowledge check.",
    progress: (s) => ({ current: Math.min(1, passedChecks(s).length), target: 1 }),
  },
  {
    id: "clean-five",
    title: "Five clean checks",
    criteria: "Pass five knowledge checks on the first try.",
    progress: (s) => ({ current: Math.min(5, passedChecks(s).filter((l) => l.check.firstTry).length), target: 5 }),
  },
  {
    id: "explained",
    title: "In your own words",
    criteria: "Write answers to five exercises.",
    progress: (s, _c, index) => {
      let n = 0;
      for (const [id, lp] of Object.entries(s.lessons)) {
        const lesson = index.lessons.get(id);
        if (lesson) n += exerciseIds(lesson).filter((e) => exerciseDone(lp, e)).length;
      }
      return { current: Math.min(5, n), target: 5 };
    },
  },
  {
    id: "first-build",
    title: "First work submitted",
    criteria: "Submit evidence for an assignment or milestone.",
    progress: (s) => ({ current: Math.min(1, Object.keys(s.submissions).length), target: 1 }),
  },
  {
    id: "verified",
    title: "Verified work",
    criteria: "Have a submission verified.",
    progress: (s) => ({ current: Math.min(1, verifiedSubs(s).length), target: 1 }),
  },
  {
    id: "foundations",
    title: "Foundations",
    criteria: "Finish every Level 1 skill in your campaign.",
    progress: (s, c, index) => {
      const l1 = (c?.nodeIds ?? []).filter((id) => index.nodes.get(id)?.level === "1");
      return { current: l1.filter((id) => nodeDone(id, s, index)).length, target: Math.max(1, l1.length) };
    },
  },
  { id: "integrated", title: "Integrated", criteria: "Complete your project's Integrate milestone.", progress: stageMilestoneDone("integrate") },
  { id: "shipped", title: "Shipped", criteria: "Complete your project's Ship milestone.", progress: stageMilestoneDone("ship") },
];

export function evaluateAchievements(state: LearnerState, campaign: Campaign | null, index: Index = idx) {
  return achievementDefs.map((d) => {
    const p = d.progress(state, campaign, index);
    return { def: d, ...p, earned: p.current >= p.target, earnedAt: state.achievements[d.id] };
  });
}

/** Ids earned now but not yet stamped in state. */
export function newlyEarned(state: LearnerState, campaign: Campaign | null, index: Index = idx): string[] {
  return evaluateAchievements(state, campaign, index)
    .filter((a) => a.earned && !state.achievements[a.def.id])
    .map((a) => a.def.id);
}

/* ---------------- Knowledge check ---------------- */

export interface CheckResult {
  passed: boolean;
  results: { id: string; chosen: number; correct: boolean }[];
}

/** Passing needs every question right in one attempt. */
export function gradeCheck(lesson: Lesson, answers: Record<string, number>): CheckResult {
  const results = lesson.check.map((q) => {
    const chosen = answers[q.id] ?? -1;
    return { id: q.id, chosen, correct: Boolean(q.choices[chosen]?.correct) };
  });
  return { passed: results.every((r) => r.correct), results };
}

/* ---------------- Planner (simulated) ---------------- */

/** Deterministic keyword match from the learner's description to a project template. */
export function matchProject(description: string, index: Index = idx): { projectId: string; score: number } {
  const text = description.toLowerCase();
  let best = { projectId: index.curriculum.projects[0].id, score: 0 };
  for (const p of index.curriculum.projects) {
    const score = p.keywords.filter((k) => text.includes(k)).length;
    if (score > best.score) best = { projectId: p.id, score };
  }
  return best;
}

/** Why a node matters for this learner: the project's reason if it has one, otherwise the node's. */
export function whyItMatters(nodeId: string, campaign: Campaign | null, index: Index = idx): string {
  return campaign?.project.why[nodeId] ?? index.nodes.get(nodeId)?.why ?? "";
}
