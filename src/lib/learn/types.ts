// Red Oak Learning Engine: the typed model behind every learner view.
// Design: docs/designs/learning-engine.md. Everything here is data or pure types, so the same
// shapes can come from Supabase (portal #4) or the AI planner later without changing the views.
import type { LevelId } from "@/lib/education";

export type { LevelId };

/* ---------------- Curriculum ---------------- */

/** A track groups skill nodes by subject. Tracks sit on top of the four AI Journey levels. */
export interface Track {
  id: string;
  title: string;
  summary: string;
  /** Display order. New tracks append; nothing else changes. */
  order: number;
  /** Topic slugs from src/lib/education.ts this track draws on (the public /education page). */
  topics: string[];
}

export type NodeKind = "concept" | "technology" | "skill" | "challenge" | "milestone";
export type Difficulty = 1 | 2 | 3 | 4;

export const difficultyLabel: Record<Difficulty, string> = {
  1: "Intro",
  2: "Core",
  3: "Applied",
  4: "Advanced",
};

export type EvidenceKind = "github" | "text" | "screenshot" | "demo" | "tests";

export const evidenceLabel: Record<EvidenceKind, string> = {
  github: "GitHub repository",
  text: "Written answer",
  screenshot: "Screenshot link",
  demo: "Demo link",
  tests: "Test results",
};

/** Practical work attached to a node or milestone. Submitted for verification. */
export interface Assignment {
  id: string;
  title: string;
  brief: string;
  evidence: EvidenceKind[];
}

export interface SkillNode {
  id: string;
  kind: Exclude<NodeKind, "milestone">;
  title: string;
  track: string;
  level: LevelId;
  difficulty: Difficulty;
  summary: string;
  /** Must be done first. Hard edges in the skill graph. */
  prerequisites: string[];
  /** Soft links to related technologies. Dashed edges, no gating. */
  related: string[];
  objectives: string[];
  /** Lesson ids. Empty means the node is an outline ("Coming later"). */
  lessons: string[];
  assignment?: Assignment;
  /** Why this matters, used when the learner's project has no specific reason. */
  why: string;
  /** Optional education.ts topic slug this node teaches. */
  topic?: string;
}

/* ---------------- Lessons ---------------- */

export type LessonBlock =
  | { kind: "text"; heading?: string; body: string[] }
  | { kind: "example"; title: string; body: string[] }
  | { kind: "code"; language: string; caption: string; code: string }
  | { kind: "exercise"; id: string; prompt: string; placeholder?: string; lookFor: string[] };

export interface CheckChoice {
  text: string;
  correct?: boolean;
  /** Shown after an attempt: why this choice is right or wrong. Explains, never just "wrong". */
  why: string;
}

export interface CheckQuestion {
  id: string;
  question: string;
  choices: CheckChoice[];
}

/** Material the tutor draws on. The simulated tutor walks this ladder; the real one is grounded in it. */
export interface TutorGuide {
  /** Socratic questions that make the learner reason first. */
  prompts: string[];
  /** Progressive hints, gentlest first. */
  hints: string[];
  /** A plain explanation of the core idea (never the answer to a check question). */
  explain: string;
}

export interface Lesson {
  id: string;
  node: string;
  title: string;
  minutes: number;
  blocks: LessonBlock[];
  check: CheckQuestion[];
  tutor: TutorGuide;
}

/* ---------------- Projects ---------------- */

export type Layer = "frontend" | "backend" | "data" | "ai" | "integration" | "deploy";

export const layerLabel: Record<Layer, string> = {
  frontend: "Frontend",
  backend: "Backend",
  data: "Data",
  ai: "AI",
  integration: "APIs and integrations",
  deploy: "Testing and deployment",
};

export const layerOrder: Layer[] = ["frontend", "backend", "ai", "integration", "data", "deploy"];

export interface ArchComponent {
  id: string;
  layer: Layer;
  title: string;
  detail: string;
  /** Skill nodes this part of the build depends on. */
  skills: string[];
}

export interface ArchLink {
  from: string;
  to: string;
  label: string;
}

/** Learn → Build → Test → Integrate → Ship. */
export type Stage = "learn" | "build" | "test" | "integrate" | "ship";
export const stages: Stage[] = ["learn", "build", "test", "integrate", "ship"];
export const stageLabel: Record<Stage, string> = {
  learn: "Learn",
  build: "Build",
  test: "Test",
  integrate: "Integrate",
  ship: "Ship",
};

export interface Milestone {
  id: string;
  stage: Stage;
  title: string;
  summary: string;
  /** Skill nodes to finish before this milestone opens. */
  needs: string[];
  /** Testing or deployment requirements the evidence must show. */
  requirements: string[];
  evidence: EvidenceKind[];
}

export interface ProjectTemplate {
  id: string;
  title: string;
  summary: string;
  /** Who this project suits, for the onboarding picker. */
  suits: string;
  /** Words matched against a learner's free-text description (the simulated planner). */
  keywords: string[];
  architecture: { components: ArchComponent[]; links: ArchLink[] };
  milestones: Milestone[];
  /** Project-specific reasons a skill matters, by node id. */
  why: Record<string, string>;
}

export interface Curriculum {
  tracks: Track[];
  nodes: SkillNode[];
  lessons: Lesson[];
  projects: ProjectTemplate[];
}

/* ---------------- Learner ---------------- */

export type Experience = "new" | "some" | "regular" | "developer";
export type Pace = "light" | "steady" | "intensive";

export const paceHours: Record<Pace, number> = { light: 1.5, steady: 4, intensive: 8 };

export interface LearnerProfile {
  experience: Experience;
  role: string;
  goal: string;
  /** Track ids the learner wants to cover. */
  interests: string[];
  projectId: string;
  /** The learner's own description of what they want to build. */
  projectNote: string;
  pace: Pace;
  help: string[];
  createdAt: string;
}

export interface LessonProgress {
  startedAt: string;
  exercises: Record<string, { text: string; savedAt: string }>;
  check: { attempts: number; passedAt?: string; firstTry?: boolean };
  completedAt?: string;
}

export type SubmissionStatus = "submitted" | "in-review" | "verified" | "changes-requested";

export type ReviewSource = "automated" | "ai" | "instructor";

export interface Review {
  source: ReviewSource;
  verdict: "pass" | "note" | "changes";
  note: string;
  at: string;
  /** True for every review until a real provider is connected. */
  simulated: boolean;
}

export interface Evidence {
  kind: EvidenceKind;
  value: string;
}

export interface Submission {
  /** Assignment id or milestone id. */
  target: string;
  targetKind: "assignment" | "milestone";
  evidence: Evidence[];
  submittedAt: string;
  status: SubmissionStatus;
  reviews: Review[];
}

export interface LearnerState {
  version: 1;
  profile: LearnerProfile | null;
  /** Onboarding answers saved on every step, so a learner can resume. */
  draft: Partial<LearnerProfile>;
  lessons: Record<string, LessonProgress>;
  submissions: Record<string, Submission>;
  /** Achievement id → when it was first earned. */
  achievements: Record<string, string>;
  lastLesson?: string;
}

export const emptyState = (): LearnerState => ({
  version: 1,
  profile: null,
  draft: {},
  lessons: {},
  submissions: {},
  achievements: {},
});
