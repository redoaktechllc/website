// The owner's client list and actions. RLS lets the owner read every row; each write is an
// owner_* database function that checks the owner itself. Nothing here grants access.
import type { SupabaseClient } from "@supabase/supabase-js";
import { toPortalError, type PortalError } from "@/lib/portal/errors";
import type { Answers } from "@/lib/portal/intake";

export interface Client {
  id: string;
  email: string;
  name: string | null;
  sessionOneHeld: boolean;
  offers: string[];
  intake: "none" | "draft" | "submitted" | "waived";
  signedOff: string[];
}

export interface ClientDetails {
  answers: Answers;
  /** Ticked checklist items per lesson slug. */
  ticks: Record<string, number>;
}

const PAGE = 1000; // the API's row limit

export async function loadClients(client: SupabaseClient): Promise<{ clients: Client[]; more: boolean } | { error: PortalError }> {
  try {
    const [profiles, orders, intakes, signoffs] = await Promise.all([
      client.from("profiles").select("id, email, display_name, session_one_held_at").eq("role", "client").order("created_at", { ascending: false }).limit(PAGE),
      client.from("orders").select("user_id, offer").eq("status", "paid").order("created_at", { ascending: false }).limit(PAGE),
      client.from("intake_responses").select("user_id, submitted_at, intake_waived_at").order("updated_at", { ascending: false }).limit(PAGE),
      client.from("level_signoffs").select("user_id, level").order("signed_at", { ascending: false }).limit(PAGE),
    ]);
    const all = [profiles, orders, intakes, signoffs];
    const failed = all.find((r) => r.error);
    if (failed) return { error: toPortalError(failed.error, "admin.clients") };
    const clients = (profiles.data ?? []).map((p): Client => {
      const i = intakes.data!.find((x) => x.user_id === p.id);
      return {
        id: p.id,
        email: p.email,
        name: p.display_name,
        sessionOneHeld: !!p.session_one_held_at,
        offers: [...new Set(orders.data!.filter((o) => o.user_id === p.id).map((o) => o.offer as string))],
        intake: i?.submitted_at ? "submitted" : i?.intake_waived_at ? "waived" : i ? "draft" : "none",
        signedOff: signoffs.data!.filter((s) => s.user_id === p.id).map((s) => s.level as string).sort(),
      };
    });
    return { clients, more: all.some((r) => (r.data?.length ?? 0) >= PAGE) };
  } catch (err) {
    return { error: toPortalError(err, "admin.clients") };
  }
}

export async function loadClient(client: SupabaseClient, id: string): Promise<ClientDetails | { error: PortalError }> {
  try {
    const [intake, progress] = await Promise.all([
      client.from("intake_responses").select("answers").eq("user_id", id).maybeSingle(),
      client.from("progress").select("lesson_slug").eq("user_id", id),
    ]);
    if (intake.error || progress.error) return { error: toPortalError(intake.error ?? progress.error, "admin.client") };
    const ticks: Record<string, number> = {};
    for (const p of progress.data ?? []) ticks[p.lesson_slug] = (ticks[p.lesson_slug] ?? 0) + 1;
    return { answers: (intake.data?.answers ?? {}) as Answers, ticks };
  } catch (err) {
    return { error: toPortalError(err, "admin.client") };
  }
}

export type OwnerAction =
  | { fn: "owner_sign_off"; args: { client: string; lvl: string; signed: boolean } }
  | { fn: "owner_session_one"; args: { client: string; held: boolean } }
  | { fn: "owner_waive_intake"; args: { client: string; waived: boolean } };

export async function act(client: SupabaseClient, action: OwnerAction): Promise<PortalError | null> {
  try {
    const { error } = await client.rpc(action.fn, action.args);
    return error ? toPortalError(error, action.fn, "SAVE_FAILED") : null;
  } catch (err) {
    return toPortalError(err, action.fn, "SAVE_FAILED");
  }
}
