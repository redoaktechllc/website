// Lessons made for one student, from the student's side. They come through my_lessons(), which
// leaves out the right answers; the database marks the check. The teacher writes and sends them
// from Studio in Red Oak Core.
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
