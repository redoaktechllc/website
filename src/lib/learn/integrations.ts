// Typed seams for the services the Learning Engine will use. Each interface has a `connected` flag
// that the UI shows: when it is false, the view labels the result "Simulated".
//
// | Interface            | Prototype implementation        | Future implementation                       |
// |----------------------|---------------------------------|---------------------------------------------|
// | LearnerRepository    | localRepository (localStorage)  | Supabase: profiles, intake_responses,       |
// |                      |   WORKING, this browser only    |   progress, level_signoffs (portal #4)      |
// | CampaignPlanner      | keywordPlanner      SIMULATED   | Red Oak Core / AI planner drafts a project  |
// | TutorClient          | simulatedTutor      SIMULATED   | AI tutor grounded in the lesson's TutorGuide|
// | VerificationProvider | simulatedVerifier   SIMULATED   | GitHub checks, test runner, AI assessment,  |
// |                      |                                 |   instructor review in /portal/admin        |
// | CoachingSchedule     | notConnectedSchedule            | Cal.com bookings for the signed-in client   |
//
// Nothing here calls a network service. See docs/designs/learning-engine.md → "Integrations".
import { matchProject, type Index } from "./engine";
import {
  emptyState,
  evidenceLabel,
  type LearnerProfile,
  type LearnerState,
  type Lesson,
  type Review,
  type SkillNode,
  type Submission,
  type SubmissionStatus,
} from "./types";

/* ---------------- Learner data ---------------- */

export interface LearnerRepository {
  readonly connected: boolean;
  readonly label: string;
  load(): LearnerState;
  save(state: LearnerState): void;
  clear(): void;
}

const STORAGE_KEY = "redoak.learn.v1";

export const localRepository: LearnerRepository = {
  connected: false,
  label: "Saved in this browser only",
  load() {
    try {
      const raw = globalThis.localStorage?.getItem(STORAGE_KEY);
      if (!raw) return emptyState();
      const parsed = JSON.parse(raw) as LearnerState;
      return parsed?.version === 1 ? { ...emptyState(), ...parsed } : emptyState();
    } catch {
      return emptyState();
    }
  },
  save(state) {
    try {
      globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      /* storage full or blocked: the session keeps working in memory */
    }
  },
  clear() {
    try {
      globalThis.localStorage?.removeItem(STORAGE_KEY);
    } catch {
      /* ignore */
    }
  },
};

/* ---------------- Campaign planner ---------------- */

export interface PlanResult {
  projectId: string;
  /** One line explaining the choice, shown to the learner. */
  reason: string;
  simulated: boolean;
}

export interface CampaignPlanner {
  readonly connected: boolean;
  plan(profile: Omit<LearnerProfile, "projectId" | "createdAt">, index: Index): Promise<PlanResult>;
}

/** Picks the closest template by keywords. The AI planner will draft a custom project instead. */
export const keywordPlanner: CampaignPlanner = {
  connected: false,
  async plan(profile, index) {
    const text = `${profile.projectNote} ${profile.goal}`;
    const { projectId, score } = matchProject(text, index);
    const fallback = profile.experience === "new" ? "personal-workspace" : projectId;
    const id = score > 0 ? projectId : fallback;
    const title = index.projects.get(id)?.title ?? id;
    return {
      projectId: id,
      reason:
        score > 0
          ? `Your description matched "${title}" most closely.`
          : `Nothing in your description matched a template, so we started you on "${title}".`,
      simulated: true,
    };
  },
};

/* ---------------- AI tutor ---------------- */

export interface TutorRequest {
  lesson: Lesson;
  node: SkillNode;
  question: string;
  /** How many times the learner has asked in this lesson, starting at 0. */
  turn: number;
  projectTitle?: string;
}

export type TutorMode = "question" | "hint" | "explain" | "boundary";

export interface TutorReply {
  text: string;
  mode: TutorMode;
  simulated: boolean;
}

export interface TutorClient {
  readonly connected: boolean;
  ask(req: TutorRequest): Promise<TutorReply>;
}

const wantsAnswer = /\b(answer|which (one|option)|correct (one|option|choice)|just tell me|what'?s the right)\b/i;

/**
 * Walks the lesson's TutorGuide: a question back first, then hints, then the explanation.
 * It never reveals which check choice is correct; that's the rule the real tutor must keep too.
 */
export const simulatedTutor: TutorClient = {
  connected: false,
  async ask({ lesson, question, turn, projectTitle }) {
    await new Promise((r) => setTimeout(r, 450));
    const g = lesson.tutor;
    if (wantsAnswer.test(question)) {
      return {
        mode: "boundary",
        simulated: true,
        text: `I won't pick the check answer for you, but I'll help you get there. ${g.prompts[0] ?? g.hints[0]}`,
      };
    }
    const ladder: { mode: TutorMode; text: string }[] = [
      ...g.prompts.map((text) => ({ mode: "question" as const, text })),
      ...g.hints.map((text) => ({ mode: "hint" as const, text })),
      {
        mode: "explain",
        text: projectTitle ? `${g.explain} In your project, "${projectTitle}", that's where this skill comes in.` : g.explain,
      },
    ];
    const step = ladder[Math.min(turn, ladder.length - 1)];
    return { ...step, simulated: true };
  },
};

/* ---------------- Verification ---------------- */

export interface VerificationResult {
  status: SubmissionStatus;
  reviews: Review[];
}

export interface VerificationProvider {
  readonly connected: boolean;
  /** Automated and AI-assisted review, run right after submission. */
  review(sub: Submission, requirements: string[]): Promise<VerificationResult>;
}

const urlish = /^https?:\/\/\S+\.\S+/i;
const githubRepo = /^https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/?$/i;

/** Format checks that really run, plus labelled placeholders for the reviews that need a service. */
export const simulatedVerifier: VerificationProvider = {
  connected: false,
  async review(sub, requirements) {
    await new Promise((r) => setTimeout(r, 700));
    const now = new Date().toISOString();
    const reviews: Review[] = [];
    for (const e of sub.evidence) {
      const v = e.value.trim();
      const label = evidenceLabel[e.kind];
      if (e.kind === "github") {
        reviews.push(
          githubRepo.test(v)
            ? { source: "automated", verdict: "pass", note: `${label}: the link is a well-formed repository address. GitHub isn't connected, so the repository itself wasn't opened.`, at: now, simulated: true }
            : { source: "automated", verdict: "changes", note: `${label}: expected an address like https://github.com/you/project.`, at: now, simulated: true },
        );
      } else if (e.kind === "screenshot" || e.kind === "demo") {
        reviews.push(
          urlish.test(v)
            ? { source: "automated", verdict: "pass", note: `${label}: link received. Not opened, because no review service is connected.`, at: now, simulated: true }
            : { source: "automated", verdict: "changes", note: `${label}: paste a full link starting with https://.`, at: now, simulated: true },
        );
      } else if (e.kind === "tests") {
        const lines = v.split("\n").filter((l) => /\b(pass|fail)/i.test(l));
        const fails = lines.filter((l) => /\bfail/i.test(l)).length;
        reviews.push(
          lines.length
            ? { source: "automated", verdict: fails ? "note" : "pass", note: `${label}: found ${lines.length} recorded results, ${fails} marked fail.`, at: now, simulated: true }
            : { source: "automated", verdict: "changes", note: `${label}: record each test with "pass" or "fail" so a reviewer can follow it.`, at: now, simulated: true },
        );
      } else {
        const words = v.split(/\s+/).filter(Boolean).length;
        reviews.push(
          words >= 15
            ? { source: "automated", verdict: "pass", note: `${label}: ${words} words received.`, at: now, simulated: true }
            : { source: "automated", verdict: "changes", note: `${label}: add a little more detail, at least a few sentences.`, at: now, simulated: true },
        );
      }
    }
    reviews.push({
      source: "ai",
      verdict: "note",
      note: `An AI assessment would compare your evidence with ${requirements.length === 1 ? "the requirement" : `the ${requirements.length} requirements`} and point to anything missing. Not connected yet.`,
      at: now,
      simulated: true,
    });
    const status: SubmissionStatus = reviews.some((r) => r.verdict === "changes") ? "changes-requested" : "in-review";
    return { status, reviews };
  },
};

/** The instructor step, triggered from the prototype controls until /portal/admin exists. */
export function simulatedInstructorReview(approve: boolean): Review {
  return {
    source: "instructor",
    verdict: approve ? "pass" : "changes",
    note: approve
      ? "Approved. (Simulated instructor review: in the portal, Giancarlo signs off from the admin screen.)"
      : "Please add the missing requirement and resubmit. (Simulated instructor review.)",
    at: new Date().toISOString(),
    simulated: true,
  };
}

/* ---------------- Coaching sessions ---------------- */

export interface CoachingSession {
  startsAt: string;
  title: string;
  joinUrl?: string;
}

export interface CoachingSchedule {
  readonly connected: boolean;
  readonly bookingUrl: string;
  upcoming(): Promise<CoachingSession[]>;
}

/** Cal.com isn't connected to learner accounts yet, so there is no session list to show. */
export const notConnectedSchedule: CoachingSchedule = {
  connected: false,
  bookingUrl: "/book",
  async upcoming() {
    return [];
  },
};
