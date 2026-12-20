// What the portal home shows (plan §7 "Home and access states", D24 free tier).
// Pure: React islands render the result; tests/portal/state.test.ts pins every case.
//
// Entitlement is NOT decided here. `memberAccess` is the answer of the database's
// has_member_access(); this function only turns facts into a plan label, a banner,
// one primary action and roadmap statuses.

import { levels, topics } from "@/lib/education";

export type OrderStatus = "paid" | "refunded" | "payment_failed";
export type SubStatus =
  | "active" | "trialing" | "past_due" | "canceled" | "unpaid" | "incomplete" | "incomplete_expired" | "paused";

export interface PortalFacts {
  now: Date;
  /** app_config.members_open (portal_config()). */
  membersOpen: boolean;
  /** has_member_access() for the signed-in user. */
  memberAccess: boolean;
  profile: { role: "client" | "owner"; displayName: string | null; sessionOneHeldAt: string | null };
  /** The user's own orders (RLS-filtered). */
  orders: { offer: string; status: OrderStatus }[];
  /** The user's weekly-coaching subscription, if any. */
  subscription: { status: SubStatus; paidThrough: string | null; currentPeriodEnd: string | null; cancelAtPeriodEnd: boolean } | null;
  intake: { submittedAt: string | null; waivedAt: string | null } | null;
  /** Published lesson outline rows (lessons table). */
  lessons: { slug: string; level: string; title: string; sortOrder: number; access: "free" | "member"; homeworkCount: number }[];
  /** Ticked homework: count per lesson slug. */
  ticks: Record<string, number>;
  /** Levels Giancarlo has signed off. */
  signedOff: string[];
}

export type Plan = "owner" | "weekly" | "lifetime" | "gifted" | "single-session" | "gift-buyer" | "audit" | "free";

export type Banner =
  | { kind: "closed" }
  | { kind: "past_due"; graceUntil: string }
  | { kind: "cancel_scheduled"; accessUntil: string }
  | { kind: "ended" };

export type Action =
  | { kind: "update_card" }
  | { kind: "start_intake" }
  | { kind: "book_session_one" }
  | { kind: "book_session" }
  | { kind: "book_level_review"; level: string }
  | { kind: "continue"; slug: string; title: string }
  | { kind: "book_clarity_call" };

export type LessonStatus = "coming_later" | "locked" | "available" | "in_progress" | "done";
export type LevelStatus = "not_started" | "in_progress" | "waiting_signoff" | "signed_off";

export interface RoadmapLesson { slug: string; title: string; status: LessonStatus; done: number; total: number; current: boolean }
export interface RoadmapLevel { id: string; name: string; status: LevelStatus; done: number; total: number; lessons: RoadmapLesson[] }

export interface PortalState {
  plan: Plan;
  /** Member lessons open (paid access and intake finished or waived). */
  learning: "member" | "free";
  /** Paid plan whose learning waits for the intake. */
  intakeRequired: boolean;
  banner: Banner | null;
  primary: Action;
  currentLesson: string | null;
  roadmap: RoadmapLevel[];
}

const DAY = 86_400_000;
const LIFETIME = new Set(["jumpstart", "build-it"]);
const ROADMAP_LEVELS = ["1", "2", "3", "4"];

function planOf(f: PortalFacts): Plan {
  if (f.profile.role === "owner") return "owner";
  const paid = (offer: string) => f.orders.some((o) => o.offer === offer && o.status === "paid");
  if (f.subscription && f.subscription.status !== "incomplete" && f.subscription.status !== "incomplete_expired") return "weekly";
  if ([...LIFETIME].some(paid)) return "lifetime";
  // A released gift reaches the recipient through has_member_access(), not their own orders.
  if (f.memberAccess) return "gifted";
  if (paid("coaching-session")) return "single-session";
  if (paid("gift")) return "gift-buyer";
  if (paid("audit")) return "audit";
  return "free";
}

function bannerOf(f: PortalFacts, plan: Plan): Banner | null {
  if (plan === "owner") return null;
  const paidPlan = plan === "weekly" || plan === "lifetime" || plan === "gifted";
  if (paidPlan && !f.membersOpen) return { kind: "closed" };
  const s = f.subscription;
  if (plan === "weekly" && s) {
    if (s.status === "past_due" && s.paidThrough) {
      const graceUntil = new Date(new Date(s.paidThrough).getTime() + 7 * DAY).toISOString();
      if (f.memberAccess) return { kind: "past_due", graceUntil };
    }
    if (s.cancelAtPeriodEnd && f.memberAccess && s.currentPeriodEnd) return { kind: "cancel_scheduled", accessUntil: s.currentPeriodEnd };
    if (!f.memberAccess) return { kind: "ended" };
  }
  return null;
}

function roadmapOf(f: PortalFacts, learning: "member" | "free"): RoadmapLevel[] {
  const bySlug = new Map(f.lessons.map((l) => [l.slug, l]));
  return ROADMAP_LEVELS.map((id) => {
    const level = levels.find((l) => l.id === id)!;
    // Topic order from education.ts is the curriculum spine; lesson rows say what is published.
    const lessons: RoadmapLesson[] = topics
      .filter((t) => t.level === id)
      .map((t) => {
        const row = bySlug.get(t.slug);
        const total = row?.homeworkCount ?? 0;
        const done = Math.min(f.ticks[t.slug] ?? 0, total);
        let status: LessonStatus;
        if (!row) status = "coming_later";
        else if (row.access === "member" && learning !== "member") status = "locked";
        else if (total > 0 && done >= total) status = "done";
        else if (done > 0) status = "in_progress";
        else status = "available";
        return { slug: t.slug, title: row?.title ?? t.title, status, done, total, current: false };
      });
    const published = lessons.filter((l) => l.status !== "coming_later");
    const done = published.filter((l) => l.status === "done").length;
    let status: LevelStatus = "not_started";
    if (f.signedOff.includes(id)) status = "signed_off";
    else if (published.length > 0 && done === published.length && published.length === lessons.length) status = "waiting_signoff";
    else if (published.some((l) => l.done > 0)) status = "in_progress";
    return { id, name: level.name, status, done, total: published.length, lessons };
  });
}

export function portalState(f: PortalFacts): PortalState {
  const plan = planOf(f);
  const banner = bannerOf(f, plan);
  const intakeDone = !!(f.intake?.submittedAt || f.intake?.waivedAt);
  const learnsAsMember = f.memberAccess && (plan === "owner" || intakeDone);
  const learning = learnsAsMember ? "member" : "free";
  const intakeRequired = f.memberAccess && plan !== "owner" && !intakeDone;
  const roadmap = roadmapOf(f, learning);

  const next = roadmap.flatMap((l) => l.lessons).find((l) => l.status === "available" || l.status === "in_progress") ?? null;
  if (next) next.current = true;

  const coached = plan === "weekly" || plan === "lifetime" || plan === "gifted";
  const level1 = roadmap[0];

  let primary: Action;
  if (banner?.kind === "past_due") primary = { kind: "update_card" };
  else if (intakeRequired && f.membersOpen) primary = { kind: "start_intake" };
  else if (plan === "single-session") primary = { kind: "book_session" };
  else if (coached && f.memberAccess && !f.profile.sessionOneHeldAt) primary = { kind: "book_session_one" };
  else if (coached && f.memberAccess && level1.status === "waiting_signoff") primary = { kind: "book_level_review", level: "1" };
  else if (next) primary = { kind: "continue", slug: next.slug, title: next.title };
  // Nothing left to open: members book a session, free accounts the free Clarity Call.
  else primary = f.memberAccess ? { kind: "book_session" } : { kind: "book_clarity_call" };

  return { plan, learning, intakeRequired, banner, primary, currentLesson: next?.slug ?? null, roadmap };
}
