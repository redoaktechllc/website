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
//   - Build It With AI's 2 × $1,050 plan exists only at full price. It is not sold online
//     yet (TODO: task 3.2, needs a 2-payment subscription), so "installment" is refused.

import { isFoundingActive, offers, type Offer } from "./offers";

export type PriceKind = "full" | "founding" | "installment";

export interface CheckoutPlan {
  offer: Offer;
  priceKind: PriceKind;
  /** What Stripe charges, in cents. */
  amountCents: number;
  /** Stable Stripe Product id for this offer, so the Stripe dashboard reports sales per offer. */
  productId: string;
  /** Gift purchases collect the recipient on Stripe's page. */
  isGift: boolean;
}

export type CheckoutResult = { ok: true; plan: CheckoutPlan } | { ok: false; reason: string };

/** Stripe Product id for an offer, e.g. "redoak_ai_power_session". Never change one once live. */
export const productIdFor = (slug: string) => `redoak_ai_${slug.replace(/[^a-z0-9]+/gi, "_").toLowerCase()}`;

/** Offers that can be bought on the site right now. */
export const buyableOffers = () => offers.filter((o) => o.start === "buy" && !o.per && o.full !== null);

export function planCheckout(slug: unknown, kind: unknown = "", now: Date = new Date()): CheckoutResult {
  if (typeof slug !== "string" || !slug) return { ok: false, reason: "missing offer" };
  const offer = buyableOffers().find((o) => o.slug === slug);
  if (!offer) return { ok: false, reason: `offer not sold online: ${slug}` };
  if (kind === "installment") return { ok: false, reason: "installments are not sold online yet" };
  if (kind !== "" && kind !== undefined && kind !== null && kind !== "full" && kind !== "founding") {
    return { ok: false, reason: `unknown price kind: ${String(kind)}` };
  }

  // The server decides founding vs full. A "founding" request after the cutoff gets full price.
  const founding = isFoundingActive(now) && offer.founding !== undefined;
  const dollars = founding ? offer.founding! : offer.full!;

  return {
    ok: true,
    plan: {
      offer,
      priceKind: founding ? "founding" : "full",
      amountCents: Math.round(dollars * 100),
      productId: productIdFor(offer.slug),
      isGift: offer.slug === "gift",
    },
  };
}
