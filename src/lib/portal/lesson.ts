// One lesson: its text through get_lesson() (which decides access) and the caller's checklist.
import type { SupabaseClient } from "@supabase/supabase-js";
import { toPortalError, type PortalError } from "@/lib/portal/errors";
import type { PortalState, RoadmapLesson } from "@/lib/portal/state";

export interface LessonContent {
  slug: string;
  level: string;
  title: string;
  body: string;
  videoUrl: string | null;
  transcript: string | null;
  homework: { id: string; label: string }[];
  done: string[];
}

/** null: the database says this account can't open it, or it doesn't exist. */
export async function loadLesson(client: SupabaseClient, userId: string, slug: string): Promise<{ lesson: LessonContent | null } | { error: PortalError }> {
  try {
    const [content, ticks] = await Promise.all([
      client.rpc("get_lesson", { lesson: slug }),
      client.from("progress").select("item").eq("user_id", userId).eq("lesson_slug", slug),
    ]);
    if (content.error) return { error: toPortalError(content.error, "get_lesson") };
    if (ticks.error) return { error: toPortalError(ticks.error, "progress") };
    const row = (Array.isArray(content.data) ? content.data[0] : content.data) as Record<string, unknown> | null | undefined;
    if (!row) return { lesson: null };
    const homework = (Array.isArray(row.homework) ? row.homework : []).filter(
      (h): h is { id: string; label: string } => typeof h?.id === "string" && typeof h?.label === "string",
    );
    const text = (v: unknown) => (typeof v === "string" && v.trim() ? v : null);
    const video = text(row.video_url);
    return {
      lesson: {
        slug,
        level: String(row.level),
        title: String(row.title),
        body: text(row.body) ?? "",
        videoUrl: video?.startsWith("https://") || video?.startsWith("/") ? video : null,
        transcript: text(row.transcript),
        homework,
        done: (ticks.data as { item: string }[]).map((t) => t.item).filter((id) => homework.some((h) => h.id === id)),
      },
    };
  } catch (err) {
    return { error: toPortalError(err, "get_lesson") };
  }
}

export async function setDone(client: SupabaseClient, userId: string, slug: string, item: string, done: boolean): Promise<PortalError | null> {
  try {
    const { error } = done
      ? await client.from("progress").insert({ user_id: userId, lesson_slug: slug, item })
      : await client.from("progress").delete().eq("user_id", userId).eq("lesson_slug", slug).eq("item", item);
    // 23505: already ticked in another tab, which is what the client wanted.
    return error && error.code !== "23505" ? toPortalError(error, "progress", "SAVE_FAILED") : null;
  } catch (err) {
    return toPortalError(err, "progress", "SAVE_FAILED");
  }
}

/** The lessons before and after this one in the client's own order, skipping any they can't open. */
export function neighbours(state: PortalState, slug: string): { previous: RoadmapLesson | null; next: RoadmapLesson | null } {
  const all = new Map([...state.roadmap, ...state.courses].flatMap((g) => g.lessons).map((l) => [l.slug, l]));
  const order = state.order.map((s) => all.get(s)!).filter((l) => l.slug === slug || l.status !== "locked");
  const at = order.findIndex((l) => l.slug === slug);
  return { previous: at > 0 ? order[at - 1] : null, next: at >= 0 ? (order[at + 1] ?? null) : null };
}
