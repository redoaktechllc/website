// What /checkout/success shows, decided from the Checkout Session Stripe returns (plan §6
// "Success page"). Pure logic: the page passes in how to retrieve the session, tests pass a stub.
// Nothing here grants anything; the webhook records and delivers the order.

import type Stripe from "stripe";
import { findPayable, type Payable } from "@/lib/payable";

export type SuccessState =
  | { kind: "paid"; offer: Payable; booking: string }
  | { kind: "paid_no_event"; offer: Payable }
  | { kind: "paid_gift"; offer: Payable }
  | { kind: "paid_final"; offer: Payable }
  | { kind: "processing"; offer: Payable }
  | { kind: "unconfirmed"; offer: Payable | null };

const SESSION_ID = /^cs_(test|live)_[A-Za-z0-9]{10,200}$/;

export async function successState(
  sessionId: string | null,
  retrieve: (id: string) => Promise<Pick<Stripe.Checkout.Session, "status" | "payment_status" | "mode" | "metadata">>,
): Promise<SuccessState> {
  if (!sessionId || !SESSION_ID.test(sessionId)) return { kind: "unconfirmed", offer: null };

  let session: Awaited<ReturnType<typeof retrieve>>;
  try {
    session = await retrieve(sessionId);
  } catch {
    return { kind: "unconfirmed", offer: null };
  }

  const offer = findPayable(session.metadata?.offer) ?? null;
  if (session.metadata?.site !== "redoakllc.tech" || !offer) return { kind: "unconfirmed", offer };
  if (session.status !== "complete") return { kind: "unconfirmed", offer };

  if (session.payment_status === "unpaid") return { kind: "processing", offer };
  if (session.payment_status !== "paid" && session.payment_status !== "no_payment_required") return { kind: "unconfirmed", offer };

  // The final 50% closes finished work: there is nothing left to book.
  if (session.metadata?.price_kind === "final") return { kind: "paid_final", offer };
  if (offer.slug === "gift") return { kind: "paid_gift", offer };
  if (offer.paidBooking) return { kind: "paid", offer, booking: offer.paidBooking };
  return { kind: "paid_no_event", offer };
}
