// Learner state for the browser: one store, persisted through a LearnerRepository, read in React
// with useSyncExternalStore. Every mutation re-derives lesson completion and stamps newly earned
// achievements, so views never compute rewards themselves.
import { useSyncExternalStore } from "react";
import { buildCampaign, gradeCheck, idx, lessonComplete, newlyEarned, type CheckResult } from "./engine";
import { localRepository, type LearnerRepository, type VerificationResult } from "./integrations";
import { emptyState, type Evidence, type LearnerProfile, type LearnerState, type Review, type Submission } from "./types";

type Listener = () => void;

export function createStore(repo: LearnerRepository) {
  let state: LearnerState = emptyState();
  let loaded = false;
  const listeners = new Set<Listener>();
  const earnedListeners = new Set<(ids: string[]) => void>();

  const ensure = () => {
    if (!loaded && typeof window !== "undefined") {
      state = repo.load();
      loaded = true;
    }
  };

  const commit = (next: LearnerState) => {
    // Stamp completion for lessons that just became complete.
    const now = new Date().toISOString();
    const lessons = { ...next.lessons };
    for (const [id, lp] of Object.entries(lessons)) {
      const lesson = idx.lessons.get(id);
      if (lesson && !lp.completedAt && lessonComplete(lesson, lp)) lessons[id] = { ...lp, completedAt: now };
    }
    next = { ...next, lessons };
    const campaign = next.profile ? buildCampaign(next.profile) : null;
    const earned = newlyEarned(next, campaign);
    if (earned.length) next = { ...next, achievements: { ...next.achievements, ...Object.fromEntries(earned.map((id) => [id, now])) } };
    state = next;
    repo.save(state);
    listeners.forEach((l) => l());
    if (earned.length) earnedListeners.forEach((l) => l(earned));
  };

  const lessonEntry = (s: LearnerState, lessonId: string) =>
    s.lessons[lessonId] ?? { startedAt: new Date().toISOString(), exercises: {}, check: { attempts: 0 } };

  return {
    repo,
    get: () => {
      ensure();
      return state;
    },
    subscribe(l: Listener) {
      listeners.add(l);
      return () => {
        listeners.delete(l);
      };
    },
    onEarned(l: (ids: string[]) => void) {
      earnedListeners.add(l);
      return () => {
        earnedListeners.delete(l);
      };
    },

    saveDraft(patch: Partial<LearnerProfile>) {
      ensure();
      commit({ ...state, draft: { ...state.draft, ...patch } });
    },
    completeOnboarding(profile: LearnerProfile) {
      ensure();
      commit({ ...state, profile, draft: {} });
    },
    restartOnboarding() {
      ensure();
      commit({ ...state, draft: state.profile ?? state.draft, profile: null });
    },
    setProject(projectId: string) {
      ensure();
      if (!state.profile) return;
      commit({ ...state, profile: { ...state.profile, projectId } });
    },

    /** Opening a lesson records where to resume. It earns nothing. */
    openLesson(lessonId: string) {
      ensure();
      if (state.lastLesson === lessonId) return;
      commit({ ...state, lastLesson: lessonId });
    },
    saveExercise(lessonId: string, exerciseId: string, text: string) {
      ensure();
      const lp = lessonEntry(state, lessonId);
      const value = text.slice(0, 2000);
      commit({
        ...state,
        lastLesson: lessonId,
        lessons: {
          ...state.lessons,
          [lessonId]: { ...lp, exercises: { ...lp.exercises, [exerciseId]: { text: value, savedAt: new Date().toISOString() } } },
        },
      });
    },
    submitCheck(lessonId: string, answers: Record<string, number>): CheckResult | null {
      ensure();
      const lesson = idx.lessons.get(lessonId);
      if (!lesson) return null;
      const lp = lessonEntry(state, lessonId);
      if (lp.check.passedAt) return gradeCheck(lesson, answers);
      const result = gradeCheck(lesson, answers);
      const attempts = lp.check.attempts + 1;
      const check = result.passed
        ? { attempts, passedAt: new Date().toISOString(), firstTry: attempts === 1 }
        : { ...lp.check, attempts };
      commit({ ...state, lastLesson: lessonId, lessons: { ...state.lessons, [lessonId]: { ...lp, check } } });
      return result;
    },

    submitWork(target: string, targetKind: Submission["targetKind"], evidence: Evidence[]) {
      ensure();
      const sub: Submission = {
        target,
        targetKind,
        evidence,
        submittedAt: new Date().toISOString(),
        status: "submitted",
        reviews: [],
      };
      commit({ ...state, submissions: { ...state.submissions, [target]: sub } });
    },
    applyVerification(target: string, result: VerificationResult) {
      ensure();
      const sub = state.submissions[target];
      if (!sub) return;
      commit({
        ...state,
        submissions: { ...state.submissions, [target]: { ...sub, status: result.status, reviews: [...sub.reviews, ...result.reviews] } },
      });
    },
    addInstructorReview(target: string, review: Review) {
      ensure();
      const sub = state.submissions[target];
      if (!sub) return;
      commit({
        ...state,
        submissions: {
          ...state.submissions,
          [target]: { ...sub, status: review.verdict === "pass" ? "verified" : "changes-requested", reviews: [...sub.reviews, review] },
        },
      });
    },

    reset() {
      repo.clear();
      loaded = true;
      commit(emptyState());
    },
  };
}

export type LearnStore = ReturnType<typeof createStore>;

export const store = createStore(localRepository);

const serverSnapshot = emptyState();

export function useLearner(): LearnerState {
  return useSyncExternalStore(store.subscribe, store.get, () => serverSnapshot);
}
