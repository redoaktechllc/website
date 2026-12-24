// Buyer emails after checkout (Delivery Standards → Onboarding; plan §6 "Emails and manual
// delivery"): the welcome after a paid checkout, and "your payment didn't go through" after an
// async failure. Branded layout: email-layout.ts.
//
// Wording approved by the owner on 2026-12-24 (vault: `07 Operations/09 Agent Inbox/2026-12-20
// claude copy - Welcome email copy deck.md`). While WELCOME_COPY_APPROVED is false, fulfill.ts
// sends these only for test-mode orders; live orders stay unstamped and go out on a replay.

import { portalClosed } from "@/lib/portal/gate";
import { findPayable, FOUNDING_RETAINER_MONTHS } from "@/lib/payable";
import { site } from "@/lib/site";
import type { OrderRow } from "./db";
import { renderBrandedEmail, type BrandedEmail } from "./email-layout";

/** The owner approved the copy (2026-12-24). Gates live-mode buyer emails. */
export const WELCOME_COPY_APPROVED: boolean = true;

export const money = (cents: number, currency: string) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: currency.toUpperCase() }).format(cents / 100);

const SUPPORT = `Questions? Reply to this email or call ${site.phoneDisplay}.`;
const SIGNOFF = "Giancarlo, Red Oak";

/** Where the account is. Empty until the portal opens. TODO(copy): owner to approve. */
const accountLines = () =>
  portalClosed() ? [] : [`Your account: create it at ${site.canonicalUrl}/portal/signup with this email address to see what you paid for and what's next. Already have one? Sign in at ${site.canonicalUrl}/portal/login.`];

/** TODO(copy): per-offer subject and "what to expect" lines, drafted from offers.ts facts. */
const PAID_NOTE: Partial<Record<OrderRow["price_kind"], string>> = {
  founding: " (founding price)",
  deposit: " (deposit)",
  final: " (final payment)",
  installment: " (payment 1 of 2)",
};

/** Automatic charges restated in writing, with how to stop them. */
function renewalLines(order: WelcomeOrder): string[] {
  if (!order.stripe_subscription) return [];
  if (order.price_kind === "installment") return ["Your second and last payment is charged automatically in a month."];
  const full = offerFor(order.offer)?.full;
  const step = order.price_kind === "founding" && full ? ` The founding price lasts ${FOUNDING_RETAINER_MONTHS} months, then it's ${money(full * 100, "usd")} a month.` : "";
  return [`Your card is charged automatically every month until you cancel.${step} To cancel, reply to this email.`];
}

const perOffer: Record<string, { subject: string; expect: string; bring?: string }> = {
  "coaching-session": {
    subject: "You're in: your AI Coaching Session",
    expect: "60 minutes, one on one, on the goal you choose. Online, on Zoom, Google Meet or the phone.",
    bring: "Bring one real task you want AI to help with. We'll work on it together.",
  },
  "weekly-coaching": {
    subject: "Welcome to Weekly AI Coaching",
    expect: "Four 60-minute sessions, one on one, every billing month, plus your own playbook of prompts and setups.",
    bring: "Bring one real task you want AI to help with. We'll start there.",
  },
  cohort: {
    subject: "You're in: AI Journey Live",
    expect: "Four weeks, one 90-minute live group call a week. We'll email you the start date once it's set. The group runs with at least 6 people; if it doesn't fill, you get a full refund.",
    bring: "Use the welcome call to tell us what you want to get out of the four weeks.",
  },
  jumpstart: {
    subject: "Welcome to your AI Jumpstart",
    expect: "Three 60-minute sessions over three weeks: setup and safety, everyday power uses, then your own project. You keep a custom AI playbook and get 14 days of email and text support.",
    bring: "Bring the phone or computer you use every day, and one thing you'd like AI to help with.",
  },
  "build-it": {
    subject: "Welcome to Build It With AI",
    expect: "Four weeks, four 90-minute sessions, with support between sessions. You build your own site, app or tool with AI, and it's live by the end.",
    bring: "Bring your idea, even if it's rough. A few notes on who it's for is plenty.",
  },
  gift: {
    subject: "Your AI Jumpstart Gift is confirmed",
    expect: "The gift is the full AI Jumpstart: three 60-minute sessions over three weeks, their own AI playbook and 14 days of email and text support.",
  },
  audit: {
    subject: "Your AI Opportunity Audit is confirmed",
    expect: "A 90-minute deep dive into your week, then a written roadmap of your top 5 AI opportunities, with hours saved, tools and cost.",
    bring: "Bring a rough picture of a normal week: the tasks that eat your time and the tools you already use.",
  },
};

const offerFor = findPayable;

type WelcomeOrder = Pick<OrderRow, "offer" | "name" | "amount_total" | "currency"> & Partial<Pick<OrderRow, "price_kind" | "stripe_subscription">>;

/** The welcome email's content (also used to render previews). */
export function welcomeContent(order: WelcomeOrder): { subject: string; email: BrandedEmail } {
  const offer = offerFor(order.offer);
  const offerName = offer?.name ?? "your Red Oak program";
  const copy = perOffer[order.offer] ?? { subject: `You're in: ${offerName}`, expect: "" };
  const first = order.name?.trim().split(/\s+/)[0] || "there";
  const paid = money(order.amount_total, order.currency);
  const isGift = order.offer === "gift";

  if (order.price_kind === "final") {
    return {
      subject: `Final payment received: ${offerName}`,
      email: {
        preheader: "Your final payment went through.",
        heading: "All paid. Thank you.",
        intro: [`Hi ${first},`, `Your final payment for ${offerName} went through.`],
        summary: [["Project", offerName], ["Paid", `${paid} (final payment)`], ["Receipt", "Sent separately by Stripe"]],
        action: { text: "Nothing else to do. Reply if anything needs a tweak." },
        outro: [SUPPORT],
        signoff: SIGNOFF,
        footnote: `You're receiving this because you bought from ${site.domain}.`,
      },
    };
  }

  const action: BrandedEmail["action"] = isGift
    ? { text: "Giancarlo will email your printable gift certificate within 1 business day." }
    : offer?.paidBooking
      ? { label: `Book your ${offer.paidBookingFor ?? "first session"}`, href: offer.paidBooking, hint: "Pick a time that suits you. Need to move it later? Give us 24 hours' notice." }
      : { text: `Giancarlo will email you within 1 business day to schedule ${order.offer === "audit" ? "your Audit" : offer?.division === "build" || offer?.slug.startsWith("sprint-") ? "your kickoff" : "your first session"}.` };

  return {
    subject: copy.subject,
    email: {
      preheader: isGift ? "Your gift is paid for. Here's what happens next." : "Your payment went through. Here's your next step.",
      heading: isGift ? "Thank you for the gift." : "You're in.",
      intro: [`Hi ${first},`, isGift ? `Thanks for giving the ${offerName}. Your payment went through.` : `Thanks for choosing ${offerName}. Your payment went through.`, ...(copy.expect ? [copy.expect] : [])],
      summary: [
        [isGift ? "Gift" : "Program", offerName],
        ["Paid", `${paid}${(order.price_kind && PAID_NOTE[order.price_kind]) ?? ""}`],
        ["Receipt", "Sent separately by Stripe"],
      ],
      action,
      outro: [
        ...(isGift ? ["We won't contact them until you're ready. Reply to tell Giancarlo when you'd like the gift delivered."] : []),
        ...(copy.bring ? [copy.bring] : []),
        ...renewalLines(order),
        ...accountLines(),
        SUPPORT,
      ],
      signoff: SIGNOFF,
      footnote: `You're receiving this because you bought from ${site.domain}.`,
    },
  };
}

export function welcomeEmail(order: WelcomeOrder) {
  const { subject, email } = welcomeContent(order);
  return { subject, ...renderBrandedEmail(email) };
}

/** "Your payment didn't go through" after checkout.session.async_payment_failed. */
export function paymentFailedEmail(order: Pick<OrderRow, "offer" | "name" | "email">, retryUrl?: string) {
  const offer = offerFor(order.offer);
  const offerName = offer?.name ?? "your Red Oak program";
  const first = order.name?.trim().split(/\s+/)[0] || "there";
  // The retry link carries the buyer's own email in the fragment (never sent to a server), so
  // checkout opens with it filled in (plan §6 "Email prefill").
  const retry = retryUrl ?? `${site.canonicalUrl}${offer?.href ?? "/ai"}${order.email ? `#email=${encodeURIComponent(order.email)}` : ""}`;
  return {
    subject: "Your payment didn't go through",
    ...renderBrandedEmail({
      preheader: `Your payment for ${offerName} didn't go through. Nothing was charged.`,
      heading: "Your payment didn't go through.",
      intro: [`Hi ${first},`, `Your bank didn't complete the payment for ${offerName}, so nothing was charged and nothing is booked yet.`],
      action: { label: "Try again", href: retry, hint: "It takes a minute. A different card or payment method usually works." },
      outro: [SUPPORT],
      signoff: SIGNOFF,
      footnote: `You're receiving this because you started a checkout on ${site.domain}.`,
    }),
  };
}
