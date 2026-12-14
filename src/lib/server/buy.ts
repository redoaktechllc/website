// How an offer's buy button behaves in this deployment (read at build time).
import { planCheckout } from "@/lib/checkout";
import type { Offer } from "@/lib/offers";
import { checkoutEnabled } from "./env";

/** "checkout" = our /api/checkout; "link" = Stripe Payment Link; "book" = book a call instead. */
export function buyMode(o: Offer): "checkout" | "link" | "book" {
  if (o.start !== "buy") return "book";
  if (checkoutEnabled() && planCheckout(o.slug).ok) return "checkout";
  return o.paymentLink ? "link" : "book";
}
