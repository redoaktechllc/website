// The owner's client list and actions. RLS lets the owner read every row; each write is an
// owner_* database function that checks the owner itself. Nothing here grants access.
import type { SupabaseClient } from "@supabase/supabase-js";
import { toPortalError, type PortalError } from "@/lib/portal/errors";
import type { Answers } from "@/lib/portal/intake";
import type { Draft, Note, StudentLesson } from "@/lib/portal/personal";
import { topics } from "@/lib/education";

export interface Client {
  id: string;
  email: string;
  /** false: they haven't shown this email is theirs. */
  emailConfirmed: boolean;
  name: string | null;
  sessionOneHeld: boolean;
  offers: string[];
  intake: "none" | "draft" | "submitted" | "waived";
  signedOff: string[];
  /** Survey answers so far, drafts included. */
  answers: Answers;
  /** Their latest ticked checklist item. */
  lastActive: string | null;
}

/** The private summary Red Oak Core wrote from the survey (student_profiles). */
export interface StudentProfile {
  summary: string;
  talkAbout: string[];
  lessonIdeas: string[];
  /** Written from an older version of the answers. */
  outdated: boolean;
}

export interface ClientDetails {
  answers: Answers;
  /** Ticked checklist items per lesson slug. */
  ticks: Record<string, number>;
  /** The lesson they last ticked something in. */
  lastLesson: string | null;
  profile: StudentProfile | null;
  lessons: StudentLesson[];
  notes: Note[];
}

const PAGE = 1000; // the API's row limit

export async function loadClients(client: SupabaseClient): Promise<{ clients: Client[]; more: boolean } | { error: PortalError }> {
  try {
    const [profiles, orders, intakes, signoffs, activity] = await Promise.all([
      client.from("profiles").select("id, email, display_name, session_one_held_at, email_verified_at").eq("role", "client").order("created_at", { ascending: false }).limit(PAGE),
      client.from("orders").select("user_id, offer").eq("status", "paid").order("created_at", { ascending: false }).limit(PAGE),
      client.from("intake_responses").select("user_id, answers, submitted_at, intake_waived_at").order("updated_at", { ascending: false }).limit(PAGE),
      client.from("level_signoffs").select("user_id, level").order("signed_at", { ascending: false }).limit(PAGE),
      client.from("progress").select("user_id, completed_at").order("completed_at", { ascending: false }).limit(PAGE),
    ]);
    const all = [profiles, orders, intakes, signoffs, activity];
    const failed = all.find((r) => r.error);
    if (failed) return { error: toPortalError(failed.error, "admin.clients") };
    const clients = (profiles.data ?? []).map((p): Client => {
      const i = intakes.data!.find((x) => x.user_id === p.id);
      return {
        id: p.id,
        email: p.email,
        emailConfirmed: p.email_verified_at !== null,
        name: p.display_name,
        sessionOneHeld: !!p.session_one_held_at,
        offers: [...new Set(orders.data!.filter((o) => o.user_id === p.id).map((o) => o.offer as string))],
        intake: i?.submitted_at ? "submitted" : i?.intake_waived_at ? "waived" : i ? "draft" : "none",
        signedOff: signoffs.data!.filter((s) => s.user_id === p.id).map((s) => s.level as string).sort(),
        answers: (i?.answers ?? {}) as Answers,
        lastActive: activity.data!.find((a) => a.user_id === p.id)?.completed_at ?? null,
      };
    });
    return { clients, more: [profiles, orders, intakes, signoffs].some((r) => (r.data?.length ?? 0) >= PAGE) };
  } catch (err) {
    return { error: toPortalError(err, "admin.clients") };
  }
}

export async function loadClient(client: SupabaseClient, id: string): Promise<ClientDetails | { error: PortalError }> {
  try {
    const [intake, progress, written, lessons, notes] = await Promise.all([
      client.from("intake_responses").select("answers, version").eq("user_id", id).maybeSingle(),
      client.from("progress").select("lesson_slug").eq("user_id", id).order("completed_at", { ascending: false }),
      client.from("student_profiles").select("summary, talk_about, lesson_ideas, intake_version").eq("user_id", id).maybeSingle(),
      client.from("student_lessons").select("id, idea, status, title, body, exercise, checks, work, first_picks, worked_at, completed_at").eq("user_id", id).order("created_at", { ascending: false }),
      client.from("student_notes").select("id, note, created_at").eq("user_id", id).order("created_at", { ascending: false }),
    ]);
    const failed = [intake, progress, lessons, notes].find((r) => r.error);
    if (failed) return { error: toPortalError(failed.error, "admin.client") };
    const ticks: Record<string, number> = {};
    for (const p of progress.data ?? []) ticks[p.lesson_slug] = (ticks[p.lesson_slug] ?? 0) + 1;
    // Optional: the answers are still worth showing when the summary can't be read.
    const w = written.error ? null : written.data;
    return {
      answers: (intake.data?.answers ?? {}) as Answers,
      ticks,
      lastLesson: progress.data?.[0]?.lesson_slug ?? null,
      profile: w ? { summary: w.summary, talkAbout: w.talk_about, lessonIdeas: w.lesson_ideas, outdated: w.intake_version < (intake.data?.version ?? 1) } : null,
      lessons: (lessons.data ?? []) as StudentLesson[],
      notes: (notes.data ?? []) as Note[],
    };
  } catch (err) {
    return { error: toPortalError(err, "admin.client") };
  }
}

export type OwnerAction =
  | { fn: "owner_sign_off"; args: { client: string; lvl: string; signed: boolean } }
  | { fn: "owner_session_one"; args: { client: string; held: boolean } }
  | { fn: "owner_waive_intake"; args: { client: string; waived: boolean } }
  | { fn: "owner_request_lesson"; args: { client: string; idea: string } }
  | { fn: "owner_save_lesson"; args: { lesson: string; send: boolean } & Draft }
  | { fn: "owner_unsend_lesson" | "owner_delete_lesson"; args: { lesson: string } }
  | { fn: "owner_add_note"; args: { client: string; note: string } }
  | { fn: "owner_delete_note"; args: { note_id: string } };

export async function act(client: SupabaseClient, action: OwnerAction): Promise<PortalError | null> {
  try {
    const { error } = await client.rpc(action.fn, action.args);
    return error ? toPortalError(error, action.fn, "SAVE_FAILED") : null;
  } catch (err) {
    return toPortalError(err, action.fn, "SAVE_FAILED");
  }
}

export interface Demand { title: string; students: number; lesson: boolean }

/** Topics students asked for, most wanted first, and whether a lesson is published for each. */
export function topicDemand(clients: Pick<Client, "answers">[], published: string[]): Demand[] {
  const live = new Set(published);
  return topics
    .map((t) => ({ title: t.title, students: clients.filter((c) => [c.answers.topics ?? []].flat().includes(t.title)).length, lesson: live.has(t.slug) }))
    .filter((d) => d.students > 0)
    .sort((a, b) => b.students - a.students);
}
