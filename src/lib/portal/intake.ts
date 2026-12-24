// The intake: its questions, and saving, submitting and answering follow-ups.
// Answers go to intake_responses. Red Oak Core reads submitted ones to draft a lesson order.
// TODO(copy): every question, choice and hint is a draft until the owner approves the portal
// deck. Then set app_config.intake_required_keys to the required keys below.

import type { SupabaseClient } from "@supabase/supabase-js";
import { portalError, toPortalError, type PortalError } from "@/lib/portal/errors";
import type { FollowUpQuestion } from "@/lib/portal/state";

export const ANSWER_MAX = 500; // private.valid_answers()

export interface IntakeQuestion extends FollowUpQuestion {
  required: boolean;
  hint?: string;
}
export type Answers = Record<string, string | string[]>;

export const QUESTIONS: IntakeQuestion[] = [
  { key: "goal", kind: "text", required: true, question: "What do you want to be able to do with AI?", hint: "One or two sentences is plenty." },
  { key: "role", kind: "text", required: true, question: "What do you do for work?" },
  { key: "ai_use", kind: "single", required: true, question: "How often do you use AI today?", choices: ["Never", "I've tried it", "Most weeks", "Most days"] },
  { key: "tools", kind: "multi", required: false, question: "Which AI tools have you used?", choices: ["ChatGPT", "Claude", "Gemini", "Copilot", "Another one"] },
  { key: "confidence", kind: "single", required: true, question: "How confident do you feel using it?", choices: ["Not at all", "A little", "Fairly", "Very"] },
  { key: "coding", kind: "single", required: false, question: "Have you written code before?", choices: ["Never", "A little", "Yes, regularly"] },
  { key: "time", kind: "single", required: true, question: "How much time can you give this each week?", choices: ["Under an hour", "1 to 2 hours", "3 to 5 hours", "More than 5 hours"] },
  { key: "notes", kind: "text", required: false, question: "Anything else that would help us teach you?", hint: "Leave out passwords and private details about other people." },
];

export const answered = (a: Answers, key: string) => {
  const v = a[key];
  return Array.isArray(v) ? v.length > 0 : !!v?.trim();
};

/** Where to resume: the first required question without an answer, or the review at the end.
 *  An optional question before a later answer was seen and skipped. */
export function resumeAt(a: Answers, questions = QUESTIONS): number {
  const last = questions.reduce((n, q, i) => (answered(a, q.key) ? i : n), -1);
  const gap = questions.findIndex((q, i) => !answered(a, q.key) && (q.required || i > last));
  return gap === -1 ? questions.length : gap;
}

/** Only real answers to these questions, trimmed. Anything else saved earlier is dropped. */
export function cleanAnswers(a: Answers, questions: FollowUpQuestion[] = QUESTIONS): Answers {
  const out: Answers = {};
  for (const q of questions) {
    const v = a[q.key];
    if (q.kind === "multi") {
      const picked = Array.isArray(v) ? v.filter((c) => q.choices?.includes(c)) : [];
      if (picked.length) out[q.key] = picked;
    } else if (typeof v === "string" && v.trim() && (q.kind === "text" || q.choices?.includes(v))) {
      out[q.key] = q.kind === "text" ? v.trim().slice(0, ANSWER_MAX) : v;
    }
  }
  return out;
}

export async function loadDraft(client: SupabaseClient, userId: string): Promise<{ answers: Answers } | { error: PortalError }> {
  try {
    const { data, error } = await client.from("intake_responses").select("answers").eq("user_id", userId).maybeSingle();
    if (error) return { error: toPortalError(error, "intake.read") };
    return { answers: cleanAnswers(((data as { answers?: Answers } | null)?.answers ?? {}) as Answers) };
  } catch (err) {
    return { error: toPortalError(err, "intake.read") };
  }
}

/** Autosave. An update first: an upsert would also write user_id, which clients may not change. */
export async function saveDraft(client: SupabaseClient, userId: string, answers: Answers): Promise<PortalError | null> {
  try {
    const updated = await client.from("intake_responses").update({ answers }).eq("user_id", userId).select("user_id");
    if (updated.error) return toPortalError(updated.error, "intake.save", "SAVE_FAILED");
    if (updated.data?.length) return null;
    const { error } = await client.from("intake_responses").insert({ user_id: userId, answers });
    return error ? toPortalError(error, "intake.save", "SAVE_FAILED") : null;
  } catch (err) {
    return toPortalError(err, "intake.save", "SAVE_FAILED");
  }
}

export async function submitIntake(client: SupabaseClient, answers: Answers): Promise<PortalError | null> {
  return call(client, "submit_intake", answers);
}

export async function answerFollowUp(client: SupabaseClient, answers: Answers): Promise<PortalError | null> {
  return call(client, "answer_follow_up", answers);
}

async function call(client: SupabaseClient, fn: string, answers: Answers): Promise<PortalError | null> {
  try {
    const { data, error } = await client.rpc(fn, { answers });
    if (error) return toPortalError(error, fn, "SAVE_FAILED");
    return data == null ? portalError("SAVE_FAILED", fn) : null;
  } catch (err) {
    return toPortalError(err, fn, "SAVE_FAILED");
  }
}
