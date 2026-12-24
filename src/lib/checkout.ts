// What a checkout charges, decided on the server from src/lib/offers.ts.
//
// Same rule as Explore Vieques' PLANS (backend/payments.js): the browser sends only an
// offer slug. It never sends a price, so nobody can change what they pay from the page.
// No secrets here, so this file is safe to import anywhere and easy to test.
//
// Rules (Offer Ladder & Pricing → Payment rules, Decision Log D14):
//   - Only offers with start: "buy" are sold online. Call-first offers and the AI Circle
//     waitlist are refused.
//   - Founding price while isFoundingActive(): on until 2027-01-31 or until the manual
//     foundingOpen switch is off. Otherwise full price.
//   - Build It With AI's 2 × $1,050 plan, deposits and call-first offers are paid through a
//     private pay link (src/lib/server/requests.ts), never from a public button.

import { isFoundingActive, offers, type Offer } from "./offers";
import type { Division, Part, PriceKind } from "./payable";

export type { PriceKind };

export interface CheckoutPlan {
  offer: Pick<Offer, "slug" | "name" | "pitch">;
  division: Division;
  part: Part;
  priceKind: PriceKind;
  /** What Stripe charges, in cents: once, or every month when `recurring`. */
  amountCents: number;
  recurring: boolean;
  /** Lower monthly price for the first months of a founding retainer. */
  introCents: number | null;
  /** Full price before splitting into deposit and final. */
  totalCents: number;
  /** Stable Stripe Product id for this offer, so the Stripe dashboard reports sales per offer. */
  productId: string;
  /** Gift purchases collect the recipient on Stripe's page. */
  isGift: boolean;
  /** Set when the buyer came from a private pay link (payment_requests.id). */
  requestId?: string;
}

export type CheckoutResult = { ok: true; plan: CheckoutPlan } | { ok: false; reason: string };

/** Stripe Product id for an offer, e.g. "redoak_ai_power_session". Never change one once live. */
export const productIdFor = (slug: string, division: Division = "ai") =>
  `redoak_${division}_${slug.replace(/[^a-z0-9]+/gi, "_").toLowerCase()}`;

/** Offers that can be bought on the site right now. A monthly offer works too once its `start` is "buy". */
export const buyableOffers = () => offers.filter((o) => o.start === "buy" && o.full !== null);

export function planCheckout(slug: unknown, kind: unknown = "", now: Date = new Date()): CheckoutResult {
  if (typeof slug !== "string" || !slug) return { ok: false, reason: "missing offer" };
  const offer = buyableOffers().find((o) => o.slug === slug);
  if (!offer) return { ok: false, reason: `offer not sold online: ${slug}` };
  if (kind === "installment") return { ok: false, reason: "installments are paid through a pay link" };
  if (kind !== "" && kind !== undefined && kind !== null && kind !== "full" && kind !== "founding") {
    return { ok: false, reason: `unknown price kind: ${String(kind)}` };
  }

  // The server decides founding vs full. A "founding" request after the cutoff gets full price.
  const founding = isFoundingActive(now) && offer.founding !== undefined;
  const dollars = founding ? offer.founding! : offer.full!;

  const recurring = !!offer.per;
  const cents = Math.round(dollars * 100);
  const monthly = recurring ? Math.round(offer.full! * 100) : cents;

  return {
    ok: true,
    plan: {
      offer,
      division: "ai",
      part: recurring ? "monthly" : "full",
      priceKind: founding ? "founding" : "full",
      amountCents: monthly,
      recurring,
      introCents: recurring && founding ? cents : null,
      totalCents: monthly,
      productId: productIdFor(offer.slug),
      isGift: offer.slug === "gift",
    },
  };
}
