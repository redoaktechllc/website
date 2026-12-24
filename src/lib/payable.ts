// Everything a client can pay Red Oak for, on the site or by a private pay link after a call.
// Prices come from offers.ts (rule 1: one price file). No secrets here.
//
// How each thing is paid (vault: Offer Ladder & Pricing → Payment rules):
//   full         one payment
//   monthly      billed every month until cancelled
//   installment  Build It With AI only, full price only: 2 monthly payments, then it stops
//   deposit      50% to start (Sprints, team training, websites, custom builds)
//   final        the other 50% on delivery; always made from a paid deposit

import { build, isFoundingActive, offers, TEAMS_FULL_DAY, usd, WORKSHOP_SEAT } from "./offers.ts";

export type Part = "full" | "monthly" | "installment" | "deposit" | "final";
export type Division = "ai" | "build";
export type PriceKind = "full" | "founding" | "installment" | "deposit" | "final";

export interface Payable {
  slug: string;
  name: string;
  pitch: string;
  href: string;
  division: Division;
  /** Dollars. */
  full: number;
  founding?: number;
  /** The price is a starting point: the owner may quote more, never less. */
  quoted?: boolean;
  /** Allowed ways to pay; the first is the default. `final` is never picked directly. */
  parts: Exclude<Part, "final">[];
  /** Where a paid buyer books; "" or missing = Giancarlo emails to schedule. */
  paidBooking?: string;
  /** What the buyer books there, when it isn't session one. */
  paidBookingFor?: string;
}

/** Build It With AI's payment plan: 2 × $1,050. */
export const INSTALLMENT = { slug: "build-it", dollars: 1050, count: 2 };
/** The AI Partner founding price lasts this many months, then the full price applies. */
export const FOUNDING_RETAINER_MONTHS = 3;
/** An Audit is credited in full toward a Sprint booked within this many days. */
export const AUDIT_CREDIT_DAYS = 30;

const HALF_AND_HALF = new Set(["sprint-starter", "sprint-pro", "teams"]);

const partsFor = (slug: string, monthly: boolean): Payable["parts"] =>
  monthly ? ["monthly"] : HALF_AND_HALF.has(slug) ? ["deposit", "full"] : slug === INSTALLMENT.slug ? ["full", "installment"] : ["full"];

export const payables: Payable[] = [
  ...offers.flatMap((o): Payable[] =>
    o.full === null
      ? []
      : [
          {
            slug: o.slug,
            name: o.name,
            pitch: o.pitch,
            href: o.href,
            division: "ai",
            full: o.full,
            founding: o.founding,
            quoted: o.from,
            parts: partsFor(o.slug, !!o.per),
            paidBooking: o.paidBooking,
            paidBookingFor: o.paidBookingFor,
          },
        ],
  ),
  {
    slug: "teams-full-day",
    name: "Team AI Training: Full Day",
    pitch: "A full day for up to 15 people, live or remote, built around your team's real tasks.",
    href: "/ai/teams",
    division: "ai",
    full: TEAMS_FULL_DAY,
    quoted: true,
    parts: ["deposit", "full"],
  },
  {
    slug: "workshop",
    name: "Live AI Workshop Seat",
    pitch: "A 90-minute online group class on one topic.",
    href: "/ai",
    division: "ai",
    full: WORKSHOP_SEAT,
    parts: ["full"],
  },
  ...build.websites.flatMap((w): Payable[] => {
    const slug = w.name.toLowerCase();
    return [
      { slug: `website-${slug}`, name: `${w.name} Website`, pitch: `${w.includes[0]}.`, href: "/build", division: "build", full: w.setup, parts: ["deposit", "full"] },
      {
        slug: `care-${slug}`,
        name: `Website Care: ${w.name}`,
        pitch: "Hosting, domain, small edits, monthly checks and support.",
        href: "/build",
        division: "build",
        full: w.monthly,
        parts: ["monthly"],
      },
    ];
  }),
  { slug: "custom-build", name: "Custom Build", pitch: build.custom.text, href: "/build", division: "build", full: build.custom.from, quoted: true, parts: ["deposit", "full"] },
];

export const findPayable = (slug: unknown): Payable | undefined => payables.find((p) => p.slug === slug);

export interface Quote {
  item: Payable;
  part: Part;
  priceKind: PriceKind;
  recurring: boolean;
  /** What this payment (or each month) charges. */
  amountCents: number;
  /** A lower monthly price for the first FOUNDING_RETAINER_MONTHS months. */
  introCents: number | null;
  /** The whole price before splitting into deposit and final. */
  totalCents: number;
}

export interface QuoteInput {
  item: string;
  part?: string;
  /** Leave out to use the founding price while it's on. */
  pricing?: string;
  /** Quoted total in dollars, for `quoted` items only. */
  amount?: number;
  /** Paid Audit to credit, in cents. */
  creditCents?: number;
}

/** Price something, or throw an Error whose message tells the owner what to fix. */
export function quote(input: QuoteInput, now: Date = new Date()): Quote {
  const item = findPayable(input.item);
  if (!item) throw new Error(`Unknown item "${input.item}". Use one of: ${payables.map((p) => p.slug).join(", ")}`);
  const part = (input.part || item.parts[0]) as Payable["parts"][number];
  if (!item.parts.includes(part)) throw new Error(`${item.name} is paid as: ${item.parts.join(" or ")}`);
  if (input.pricing && input.pricing !== "full" && input.pricing !== "founding") throw new Error('pricing is "full" or "founding"');

  if (part === "installment") {
    if (input.pricing === "founding") throw new Error("The founding price is one payment only");
    const cents = INSTALLMENT.dollars * 100;
    return { item, part, priceKind: "installment", recurring: true, amountCents: cents, introCents: null, totalCents: cents * INSTALLMENT.count };
  }

  const canFound = item.founding !== undefined && isFoundingActive(now);
  if (input.pricing === "founding" && !canFound) throw new Error(`${item.name} has no founding price right now`);
  const founding = canFound && input.pricing !== "full";
  let dollars = founding ? item.founding! : item.full;
  if (input.amount !== undefined) {
    if (!item.quoted) throw new Error(`${item.name} has a fixed price (${usd(dollars)}); an amount can't be set`);
    if (!Number.isFinite(input.amount) || input.amount < dollars) throw new Error(`${item.name} starts at ${usd(dollars)}`);
    dollars = input.amount;
  }

  let total = Math.round(dollars * 100);
  if (input.creditCents) {
    if (!item.slug.startsWith("sprint-")) throw new Error("An Audit is only credited toward an Implementation Sprint");
    total -= input.creditCents;
  }

  if (part === "monthly") {
    const fullCents = item.full * 100;
    return { item, part, priceKind: founding ? "founding" : "full", recurring: true, amountCents: fullCents, introCents: founding ? total : null, totalCents: fullCents };
  }
  if (part === "deposit") {
    return { item, part, priceKind: "deposit", recurring: false, amountCents: Math.ceil(total / 2), introCents: null, totalCents: total };
  }
  return { item, part, priceKind: founding ? "founding" : "full", recurring: false, amountCents: total, introCents: null, totalCents: total };
}

export const dollars = (cents: number) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", minimumFractionDigits: cents % 100 ? 2 : 0 }).format(cents / 100);

/** The payment terms in one or two plain sentences, shown on the pay page and next to the consent box. */
export function termsFor(q: { slug: string; part: Part; amountCents: number; introCents: number | null; totalCents: number }): string {
  switch (q.part) {
    case "monthly": {
      const price = q.introCents
        ? `${dollars(q.introCents)} a month for the first ${FOUNDING_RETAINER_MONTHS} months, then ${dollars(q.amountCents)} a month`
        : `${dollars(q.amountCents)} a month`;
      const cancel = q.slug === "partner" || q.slug === "partner-pro" ? "There's a 3-month minimum; after that, cancel anytime" : "Cancel anytime";
      return `${price}, charged automatically every month until you cancel. ${cancel} by replying to any email from us, and you keep access until the end of the month you paid for.`;
    }
    case "installment":
      return `${INSTALLMENT.count} payments of ${dollars(q.amountCents)}: one today, one charged automatically in a month. Then it stops.`;
    case "deposit":
      return `This is 50% of ${dollars(q.totalCents)}. The rest is due on delivery.`;
    case "final":
      return `This is the remaining balance of ${dollars(q.totalCents)}.`;
    default:
      return "One payment.";
  }
}
