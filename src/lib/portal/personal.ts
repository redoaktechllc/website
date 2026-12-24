// Lessons made for one student (student_lessons), from both sides.
// Students read them through my_lessons(), which leaves out the right answers; the database marks
// the check. The owner reads the table and writes through owner_* functions.
import type { SupabaseClient } from "@supabase/supabase-js";
import { portalError, toPortalError, type PortalError } from "@/lib/portal/errors";

export const LIMITS = { idea: 240, title: 120, body: 12000, exercise: 2000, question: 300, choice: 200, why: 400, work: 6000, note: 4000, checks: 4 } as const;
export const personalHref = (id: string) => `/portal/lesson?id=${encodeURIComponent(id)}`;

export interface MyLesson {
  id: string;
  title: string;
  body: string;
  exercise: string;
  checks: { question: string; choices: string[] }[];
  work: string;
  picks: number[] | null;
  worked_at: string | null;
  completed_at: string | null;
}
export interface Mark { right: boolean; why: string }

export async function loadMyLessons(client: SupabaseClient): Promise<{ lessons: MyLesson[] } | { error: PortalError }> {
  try {
    const { data, error } = await client.rpc("my_lessons");
    return error ? { error: toPortalError(error, "my_lessons") } : { lessons: (data ?? []) as MyLesson[] };
  } catch (err) {
    return { error: toPortalError(err, "my_lessons") };
  }
}

/** Saves the exercise; with one pick per question it also marks the check. */
export async function answerLesson(client: SupabaseClient, lesson: string, work: string, picks: number[] | null): Promise<{ completed: boolean; marks: Mark[] } | { error: PortalError }> {
  try {
    const { data, error } = await client.rpc("answer_my_lesson", { lesson, work, picks });
    if (error) return { error: toPortalError(error, "answer_my_lesson", "SAVE_FAILED") };
    return data ? (data as { completed: boolean; marks: Mark[] }) : { error: portalError("SAVE_FAILED", "answer_my_lesson") };
  } catch (err) {
    return { error: toPortalError(err, "answer_my_lesson", "SAVE_FAILED") };
  }
}

export const lessonStatus = (l: Pick<MyLesson, "worked_at" | "completed_at">) => (l.completed_at ? "Done" : l.worked_at ? "Started" : "New");

// ─── The owner's side ───────────────────────────────────────────────────────────────────

export interface Check { question: string; choices: string[]; answer: number; why: string }
export interface StudentLesson {
  id: string;
  idea: string;
  status: "requested" | "draft" | "failed" | "sent";
  title: string;
  body: string;
  exercise: string;
  checks: Check[];
  work: string;
  first_picks: number[] | null;
  worked_at: string | null;
  completed_at: string | null;
}
export interface Note { id: string; note: string; created_at: string }

/** Questions they got wrong on their first try, for the next call. */
export function missed(l: Pick<StudentLesson, "checks" | "first_picks">): { question: string; picked: string; right: string }[] {
  return l.first_picks
    ? l.checks.flatMap((c, i) => (l.first_picks![i] === c.answer ? [] : [{ question: c.question, picked: c.choices[l.first_picks![i]] ?? "", right: c.choices[c.answer] }]))
    : [];
}

export interface Draft { title: string; body: string; exercise: string; checks: Check[] }

/** What still stops a lesson from being saved, in plain words, or null. */
export function draftProblem(d: Draft): string | null {
  if (!d.title.trim() || !d.body.trim() || !d.exercise.trim()) return "Add a title, the lesson and an exercise.";
  for (const [i, c] of d.checks.entries()) {
    const choices = c.choices.map((x) => x.trim());
    if (!c.question.trim() || !c.why.trim() || choices.some((x) => !x)) return `Fill in every box of question ${i + 1}, or remove it.`;
    if (new Set(choices).size !== choices.length) return `Question ${i + 1} has two choices that are the same.`;
  }
  return null;
}

export const cleanDraft = (d: Draft): Draft => ({
  title: d.title.trim(), body: d.body.trim(), exercise: d.exercise.trim(),
  checks: d.checks.map((c) => ({ question: c.question.trim(), choices: c.choices.map((x) => x.trim()), answer: c.answer, why: c.why.trim() })),
});
