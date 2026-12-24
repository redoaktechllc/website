// Reads what the signed-in user may see and turns it into PortalFacts for portalState().
// The database decides access (RLS, column grants, has_member_access()); this file only asks.
// Column lists are exactly the ones granted to `authenticated` in
// supabase/migrations (first 20261220120000_portal_foundation.sql): asking for any other column fails.
// The owner can read every row (RLS), so each read also filters to the caller's own id.
// learning_plans (20261223160000_learning_plans.sql) is optional: if it can't be read, the
// portal shows the default path instead of failing.

import type { SupabaseClient } from "@supabase/supabase-js";
import type { FollowUpQuestion, LearningPlan, OrderStatus, PortalFacts, SubStatus } from "@/lib/portal/state";
import { portalError, toPortalError, type PortalError } from "@/lib/portal/errors";

export const COLUMNS = {
  profiles: "id, email, display_name, role, session_one_held_at, email_verified_at, created_at",
  orders:
    "id, offer, price_kind, amount_total, currency, status, livemode, created_at, gift_recipient_name, gift_released_at, gift_invited_at, gift_certificate_sent_at",
  subscriptions: "id, status, current_period_end, cancel_at_period_end, paid_through, created_at",
  intake_responses: "submitted_at, intake_waived_at, version",
  lessons: "slug, level, title, sort_order, access, homework_count, course",
  progress: "lesson_slug",
  level_signoffs: "level, signed_at",
  learning_plans: "path, start, rationale, follow_up, intake_version",
} as const;

/** Reads whose failure leaves the portal usable (the personalized plan). */
const OPTIONAL = new Set(["plan"]);

export interface OrderRow {
  id: string;
  offer: string;
  price_kind: string;
  amount_total: number;
  currency: string;
  status: OrderStatus;
  livemode: boolean;
  created_at: string;
  gift_recipient_name: string | null;
  gift_released_at: string | null;
  gift_invited_at: string | null;
  gift_certificate_sent_at: string | null;
}

export interface SubscriptionRow {
  id: string;
  status: SubStatus;
  current_period_end: string | null;
  cancel_at_period_end: boolean;
  paid_through: string | null;
  created_at: string;
}

/** What the account page shows beyond PortalFacts. */
export interface AccountDetails {
  userId: string;
  email: string;
  /** They opened a link we emailed. Until then purchases with this email stay hidden. */
  emailConfirmed: boolean;
  displayName: string | null;
  isOwner: boolean;
  orders: OrderRow[];
  subscription: SubscriptionRow | null;
  signoffs: { level: string; signed_at: string }[];
}

export type FactsResult =
  | { kind: "ok"; facts: PortalFacts; account: AccountDetails }
  | { kind: "signed_out" }
  | { kind: "error"; error: PortalError };

type Res<T> = { data: T | null; error: unknown };

export async function loadFacts(client: SupabaseClient | null, now = new Date()): Promise<FactsResult> {
  if (!client) return { kind: "error", error: portalError("PORTAL_NOT_CONFIGURED", "client") };

  // getSession() reads local storage; getUser() asks Auth, so a revoked session is caught here.
  let userId: string;
  try {
    const { data: sess } = await client.auth.getSession();
    if (!sess.session) return { kind: "signed_out" };
    const { data, error } = await client.auth.getUser();
    if (error) {
      const e = toPortalError(error, "auth.getUser", "SESSION_LOOKUP_FAILED");
      // A 401/403 from Auth means the stored session is no longer valid: sign in again.
      if (e.code === "PERMISSION_DENIED") return { kind: "signed_out" };
      return { kind: "error", error: e };
    }
    if (!data.user) return { kind: "signed_out" };
    userId = data.user.id;
  } catch (err) {
    return { kind: "error", error: toPortalError(err, "auth.getUser", "SESSION_LOOKUP_FAILED") };
  }

  const reads = {
    config: client.rpc("portal_config"),
    access: client.rpc("has_member_access"),
    owner: client.rpc("is_owner"),
    profile: client.from("profiles").select(COLUMNS.profiles).eq("id", userId).maybeSingle(),
    orders: client.from("orders").select(COLUMNS.orders).eq("user_id", userId).order("created_at", { ascending: false }),
    subscriptions: client.from("subscriptions").select(COLUMNS.subscriptions).eq("user_id", userId).order("created_at", { ascending: false }).limit(1),
    intake: client.from("intake_responses").select(COLUMNS.intake_responses).eq("user_id", userId).maybeSingle(),
    lessons: client.from("lessons").select(COLUMNS.lessons).eq("published", true).order("level").order("sort_order"),
    progress: client.from("progress").select(COLUMNS.progress).eq("user_id", userId),
    signoffs: client.from("level_signoffs").select(COLUMNS.level_signoffs).eq("user_id", userId),
    plan: client.from("learning_plans").select(COLUMNS.learning_plans).eq("user_id", userId).maybeSingle(),
  };

  const keys = Object.keys(reads) as (keyof typeof reads)[];
  let results: Res<unknown>[];
  try {
    results = (await Promise.all(keys.map((k) => reads[k]))) as Res<unknown>[];
  } catch (err) {
    return { kind: "error", error: toPortalError(err, "read") };
  }
  const r = Object.fromEntries(keys.map((k, i) => [k, results[i]])) as Record<keyof typeof reads, Res<unknown>>;

  for (const k of keys) {
    if (r[k].error) {
      const e = toPortalError(r[k].error, k);
      if (OPTIONAL.has(k)) {
        r[k] = { data: null, error: null };
        continue;
      }
      if (e.code === "PERMISSION_DENIED" && k === "profile") return { kind: "signed_out" };
      return { kind: "error", error: e };
    }
  }

  const config = first(r.config.data as { members_open: boolean; intake_required_keys: string[] }[] | null);
  const profile = r.profile.data as { id: string; email: string; display_name: string | null; role: "client" | "owner"; session_one_held_at: string | null; email_verified_at: string | null } | null;
  if (!profile) return { kind: "error", error: portalError("PROFILE_MISSING", "profile") };

  const orders = (r.orders.data as OrderRow[] | null) ?? [];
  const subscription = first(r.subscriptions.data as SubscriptionRow[] | null);
  const intake = r.intake.data as { submitted_at: string | null; intake_waived_at: string | null; version?: number } | null;
  const lessons = (r.lessons.data as { slug: string; level: string; title: string; sort_order: number; access: "free" | "member"; homework_count: number; course?: string | null }[] | null) ?? [];
  const progress = (r.progress.data as { lesson_slug: string }[] | null) ?? [];
  const signoffs = (r.signoffs.data as { level: string; signed_at: string }[] | null) ?? [];

  const ticks: Record<string, number> = {};
  for (const p of progress) ticks[p.lesson_slug] = (ticks[p.lesson_slug] ?? 0) + 1;

  const facts: PortalFacts = {
    now,
    membersOpen: !!config?.members_open,
    memberAccess: r.access.data === true,
    profile: { role: profile.role, displayName: profile.display_name, sessionOneHeldAt: profile.session_one_held_at },
    orders: orders.map((o) => ({ offer: o.offer, status: o.status })),
    subscription: subscription
      ? {
          status: subscription.status,
          paidThrough: subscription.paid_through,
          currentPeriodEnd: subscription.current_period_end,
          cancelAtPeriodEnd: subscription.cancel_at_period_end,
        }
      : null,
    intake: intake ? { submittedAt: intake.submitted_at, waivedAt: intake.intake_waived_at, version: intake.version ?? 1 } : null,
    lessons: lessons.map((l) => ({ slug: l.slug, level: l.level, title: l.title, sortOrder: l.sort_order, access: l.access, homeworkCount: l.homework_count, course: l.course ?? null })),
    ticks,
    signedOff: signoffs.map((s) => s.level),
    plan: parsePlan(r.plan.data),
  };

  return {
    kind: "ok",
    facts,
    account: {
      userId,
      email: profile.email,
      emailConfirmed: profile.email_verified_at !== null,
      displayName: profile.display_name,
      isOwner: r.owner.data === true,
      orders,
      subscription,
      signoffs,
    },
  };
}

/** A learning_plans row as PortalFacts.plan. Drops anything malformed instead of throwing. */
export function parsePlan(row: unknown): LearningPlan | null {
  if (!row || typeof row !== "object") return null;
  const p = row as { path?: unknown; start?: unknown; rationale?: unknown; follow_up?: unknown; intake_version?: unknown };
  if (!Array.isArray(p.path)) return null;
  const str = (v: unknown) => (typeof v === "string" ? v : null);
  const followUp: FollowUpQuestion[] = [];
  for (const q of Array.isArray(p.follow_up) ? p.follow_up.slice(0, 3) : []) {
    if (!q || typeof q !== "object") continue;
    const { key, question, kind, choices } = q as Record<string, unknown>;
    if (typeof key !== "string" || typeof question !== "string") continue;
    if (kind === "text") followUp.push({ key, question, kind });
    else if ((kind === "single" || kind === "multi") && Array.isArray(choices) && choices.every((c) => typeof c === "string"))
      followUp.push({ key, question, kind, choices: choices as string[] });
  }
  return {
    path: p.path.filter((s): s is string => typeof s === "string"),
    start: str(p.start),
    rationale: str(p.rationale),
    followUp,
    intakeVersion: typeof p.intake_version === "number" ? p.intake_version : null,
  };
}

function first<T>(rows: T[] | T | null): T | null {
  if (rows == null) return null;
  return Array.isArray(rows) ? (rows[0] ?? null) : rows;
}

export const DISPLAY_NAME_MAX = 80;

/** Trimmed name, or null to clear it; an error message when it is too long. */
export function cleanDisplayName(raw: string): { value: string | null } | { error: string } {
  const v = raw.trim().replace(/\s+/g, " ");
  if (v.length > DISPLAY_NAME_MAX) return { error: `Use ${DISPLAY_NAME_MAX} characters or fewer.` };
  return { value: v.length ? v : null };
}

/** The one profile column a client may change (grant update (display_name)). */
export async function saveDisplayName(client: SupabaseClient, userId: string, name: string | null): Promise<PortalError | null> {
  try {
    const { error } = await client.from("profiles").update({ display_name: name }).eq("id", userId);
    return error ? toPortalError(error, "profiles.update", "SAVE_FAILED") : null;
  } catch (err) {
    return toPortalError(err, "profiles.update", "SAVE_FAILED");
  }
}
