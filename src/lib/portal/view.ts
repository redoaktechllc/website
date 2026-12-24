// Words and links for what portalState() decided. Rendering only: no access decisions here.
// TODO(copy): every visible string below is placeholder wording until the owner approves the
// portal copy deck in 09 Agent Inbox.

import { offer, offers } from "@/lib/offers";
import { findPayable } from "@/lib/payable";
import { site } from "@/lib/site";
import type { Action, Banner, LessonStatus, LevelStatus, Plan } from "@/lib/portal/state";

export interface Links {
  /** PUBLIC_STRIPE_CUSTOMER_PORTAL_URL; empty while the owner hasn't set it. */
  billingUrl: string;
}

const name = (slug: string) => offer(slug).name;

export function planLabel(plan: Plan, lifetimeOffer?: string): string {
  switch (plan) {
    case "owner": return "Owner";
    case "weekly": return name("weekly-coaching");
    case "lifetime": return name(lifetimeOffer === "build-it" ? "build-it" : "jumpstart");
    case "gifted": return `${name("jumpstart")} (gift)`;
    case "single-session": return name("coaching-session");
    case "gift-buyer": return name("gift");
    case "audit": return name("audit");
    case "free": return "Free account";
  }
}

export const lessonHref = (level: string, slug: string) => `/portal/level/${level}/${slug}`;

export interface ActionView {
  label: string;
  /** null when the destination isn't configured yet (shown disabled with a note). */
  href: string | null;
  external: boolean;
}

export function actionView(a: Action, links: Links, lessonLevel?: string): ActionView {
  switch (a.kind) {
    case "update_card":
      return { label: "Update card", href: links.billingUrl || null, external: true };
    case "start_intake":
      return { label: "Start intake", href: "/portal/welcome", external: false };
    case "book_session_one":
      return { label: "Book session one", href: site.calLink, external: true };
    case "book_session":
      return { label: "Book a session", href: site.calLink, external: true };
    case "book_level_review":
      return { label: `Book a session to go over Level ${a.level}`, href: site.calLink, external: true };
    case "continue":
      return { label: `Continue: ${a.title}`, href: lessonHref(lessonLevel ?? "1", a.slug), external: false };
    case "book_clarity_call":
      return { label: site.cta.label, href: site.cta.href, external: false };
  }
}

export function nextStepText(a: Action): string {
  switch (a.kind) {
    case "update_card": return "update your card";
    case "start_intake": return "a short intake";
    case "book_session_one": return "book session one";
    case "book_session": return "book a session";
    case "book_level_review": return `go over Level ${a.level} with Giancarlo`;
    case "continue": return a.title;
    case "book_clarity_call": return "a free Clarity Call";
  }
}

export const fmtDate = (iso: string) =>
  new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });

export const fmtMoney = (cents: number, currency: string) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: currency.toUpperCase(), minimumFractionDigits: cents % 100 ? 2 : 0 }).format(cents / 100);

export function bannerText(b: Banner): { title: string; body: string } {
  switch (b.kind) {
    case "closed":
      return { title: "Member access opens soon", body: "Your purchase is saved to this account. We'll email you when the member lessons open." };
    case "past_due":
      return { title: "Your last payment didn't go through", body: `Update your card by ${fmtDate(b.graceUntil)} to keep your lessons and sessions.` };
    case "cancel_scheduled":
      return { title: `Access until ${fmtDate(b.accessUntil)}`, body: "Your coaching is set to end. Resume anytime from Manage billing." };
    case "ended":
      return { title: "Your coaching has ended", body: "Renew to pick up your lessons and sessions where you left off." };
  }
}

export const LESSON_STATUS: Record<LessonStatus, string> = {
  coming_later: "Coming later",
  locked: "Locked",
  available: "Available",
  in_progress: "In progress",
  done: "Done",
};

export const LEVEL_STATUS: Record<LevelStatus, string> = {
  not_started: "Not started",
  in_progress: "In progress",
  waiting_signoff: "Waiting for Giancarlo",
  signed_off: "Signed off",
};

export const ORDER_STATUS = { paid: "Paid", refunded: "Refunded", payment_failed: "Payment failed" } as const;

/** Plans that include coaching sessions, where the balance lives with Giancarlo (manual). */
export const hasSessions = (p: Plan) => p === "weekly" || p === "lifetime" || p === "gifted" || p === "single-session";

export const offerName = (slug: string) => {
  return findPayable(slug)?.name ?? slug;
};

/** Which lifetime program the user bought (labels the plan). */
export const lifetimeOffer = (orders: { offer: string; status: string }[]) =>
  orders.find((o) => o.status === "paid" && (o.offer === "jumpstart" || o.offer === "build-it"))?.offer;

export interface Purchase {
  slug: string;
  name: string;
  boughtAt: string;
  includes: string[];
  /** Where a paid buyer books, when the offer has an event. */
  booking: string | null;
  bookingFor: string;
}

/** What the client has paid for, newest first, one entry per offer. Refunds and failures don't count. */
export function purchases(orders: { offer: string; status: string; created_at: string }[]): Purchase[] {
  const seen = new Set<string>();
  return orders
    .filter((o) => o.status === "paid" && !seen.has(o.offer) && !!seen.add(o.offer))
    .map((o) => {
      const sold = offers.find((x) => x.slug === o.offer);
      return {
        slug: o.offer,
        name: offerName(o.offer),
        boughtAt: o.created_at,
        includes: sold?.includes ?? [],
        booking: sold?.paidBooking || null,
        bookingFor: sold?.paidBookingFor ?? "session",
      };
    });
}
