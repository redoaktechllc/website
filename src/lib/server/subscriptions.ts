// Monthly billing after the first checkout: renewals, failed cards, cancellations, installments.
//
// Stripe can deliver events late or out of order, so each handler re-reads the subscription or
// invoice from Stripe and stores that, instead of trusting the event's copy. Access runs on
// `paid_through`, which only a PAID invoice moves forward (supabase/migrations/20261223120000).

import type Stripe from "stripe";
import { findPayable, INSTALLMENT } from "@/lib/payable";
import { raiseAlert, stripeLink } from "./alerts";
import { db } from "./db";
import { stripe } from "./stripe";
import { money } from "./welcome-email";

export const SITE = "redoakllc.tech";
/** Memberships end at once when a month is fully refunded. For retainers the owner decides. */
const END_ON_REFUND = new Set(["weekly-coaching", "circle"]);

const idOf = (x: string | { id: string } | null | undefined) => (typeof x === "string" ? x : x?.id) ?? null;
const iso = (seconds: number | null | undefined) => (seconds ? new Date(seconds * 1000).toISOString() : null);
const nameOf = (slug: string) => findPayable(slug)?.name ?? slug;

async function rpc(name: string, args: Record<string, unknown>) {
  const { error } = await db().rpc(name, args);
  if (error) throw new Error(`${name} failed: ${error.message}`);
}

const isOurs = (sub: Stripe.Subscription) => sub.metadata?.site === SITE && !!sub.metadata.offer;

/** Read the subscription from Stripe and store it. Null when it isn't a Red Oak site subscription. */
export async function syncSubscription(id: string): Promise<{ sub: Stripe.Subscription; email: string | null } | null> {
  const readAt = new Date().toISOString();
  const sub = await stripe().subscriptions.retrieve(id, { expand: ["customer"] });
  if (!isOurs(sub)) return null;
  const customer = typeof sub.customer === "object" && !("deleted" in sub.customer && sub.customer.deleted) ? (sub.customer as Stripe.Customer) : null;
  const email = customer?.email ?? null;
  await rpc("sync_subscription", {
    s: {
      stripe_subscription_id: sub.id,
      stripe_customer_id: idOf(sub.customer),
      email,
      offer: sub.metadata.offer,
      division: sub.metadata.division === "build" ? "build" : "ai",
      livemode: sub.livemode,
      status: sub.status,
      current_period_end: iso(sub.items.data[0]?.current_period_end),
      cancel_at_period_end: sub.cancel_at_period_end || sub.cancel_at !== null,
      updated_from_event_created: readAt,
    },
  });
  return { sub, email };
}

/** customer.subscription.created / updated / deleted */
export async function onSubscriptionChange(event: Stripe.Subscription): Promise<void> {
  const found = await syncSubscription(event.id);
  if (!found) return;
  const { sub, email } = found;
  const detail = { Client: email, Plan: nameOf(sub.metadata.offer), Stripe: stripeLink(sub.livemode, `subscriptions/${sub.id}`) };
  if (sub.status === "canceled") {
    await raiseAlert(`subscription_ended:${sub.id}`, "subscription_ended", sub.livemode, {
      ...detail,
      Why: sub.metadata.price_kind === "installment" ? "Payment plan" : (sub.cancellation_details?.reason ?? null),
    });
  } else if ((sub.cancel_at_period_end || sub.cancel_at !== null) && sub.metadata.price_kind !== "installment") {
    // An installment plan always ends itself; that isn't a client cancelling.
    const ends = iso(sub.cancel_at ?? sub.items.data[0]?.current_period_end);
    await raiseAlert(`subscription_canceling:${sub.id}:${ends}`, "subscription_canceling", sub.livemode, { ...detail, "Access until": ends?.slice(0, 10) });
  }
}

const subscriptionOf = (inv: Stripe.Invoice) => idOf(inv.parent?.subscription_details?.subscription);

/** invoice.paid: record the money, extend access, and stop a finished installment plan. */
export async function onInvoicePaid(invoiceId: string): Promise<void> {
  const inv = await stripe().invoices.retrieve(invoiceId, { expand: ["payments"] });
  const subId = subscriptionOf(inv);
  if (!subId || inv.status !== "paid") return;
  const found = await syncSubscription(subId);
  if (!found) return;
  const { sub, email } = found;

  const paidPart = inv.payments?.data.find((p) => p.status === "paid");
  const ends = Math.max(...inv.lines.data.map((l) => l.period.end));
  await rpc("record_subscription_payment", {
    p: {
      stripe_invoice_id: inv.id,
      stripe_subscription_id: sub.id,
      stripe_payment_intent: idOf(paidPart?.payment.payment_intent),
      livemode: inv.livemode,
      division: sub.metadata.division === "build" ? "build" : "ai",
      offer: sub.metadata.offer,
      billing_reason: inv.billing_reason,
      email: inv.customer_email ?? email,
      amount_paid: inv.amount_paid,
      currency: inv.currency,
      paid_at: iso(inv.status_transitions.paid_at ?? inv.created),
    },
    through: iso(ends),
  });

  if (sub.metadata.price_kind === "installment" && sub.status !== "canceled" && !sub.cancel_at_period_end) {
    const paid = await stripe().invoices.list({ subscription: sub.id, status: "paid", limit: 10 });
    if (paid.data.length >= INSTALLMENT.count) {
      await stripe().subscriptions.update(sub.id, { cancel_at_period_end: true });
      await syncSubscription(sub.id);
    }
  }
}

/** invoice.payment_failed / invoice.payment_action_required: tell the owner once per invoice. */
export async function onInvoiceProblem(invoiceId: string, kind: "invoice_failed" | "invoice_action_required"): Promise<void> {
  const inv = await stripe().invoices.retrieve(invoiceId);
  const subId = subscriptionOf(inv);
  // The first invoice fails inside Checkout, in front of the buyer, who just tries again.
  if (!subId || inv.billing_reason === "subscription_create" || inv.status === "paid") return;
  const found = await syncSubscription(subId);
  if (!found) return;
  await raiseAlert(`${kind}:${inv.id}`, kind, inv.livemode, {
    Client: inv.customer_email ?? found.email,
    Plan: nameOf(found.sub.metadata.offer),
    Amount: money(inv.amount_due, inv.currency),
    "Next try": iso(inv.next_payment_attempt)?.slice(0, 10) ?? "none, Stripe has stopped trying",
    Stripe: stripeLink(inv.livemode, `invoices/${inv.id}`),
  });
}

/** A refund of a monthly payment. Returns false when the charge has nothing to do with a Red Oak plan. */
export async function onSubscriptionRefund(charge: Stripe.Charge, paymentIntent: string): Promise<boolean> {
  const list = await stripe().invoicePayments.list({ payment: { type: "payment_intent", payment_intent: paymentIntent }, limit: 1 });
  const invoiceId = idOf(list.data[0]?.invoice);
  if (!invoiceId) return false;
  await onInvoicePaid(invoiceId); // in case the refund beat the invoice event
  const { data: row, error } = await db()
    .from("subscription_payments")
    .select("*")
    .eq("stripe_invoice_id", invoiceId)
    .maybeSingle<{ stripe_subscription_id: string; offer: string }>();
  if (error) throw new Error(`subscription payment read failed: ${error.message}`);
  if (!row) return false;
  await rpc("refund_subscription_payment", { invoice: invoiceId, cents: charge.amount_refunded, is_full: charge.refunded });

  const found = await syncSubscription(row.stripe_subscription_id);
  if (!found || found.sub.status === "canceled") return true;
  if (charge.refunded && END_ON_REFUND.has(row.offer)) {
    await stripe().subscriptions.cancel(row.stripe_subscription_id);
    await syncSubscription(row.stripe_subscription_id);
  } else {
    await raiseAlert(`refund_active:${charge.id}:${charge.amount_refunded}`, "refund_subscription_active", charge.livemode, {
      Client: found.email,
      Plan: nameOf(row.offer),
      Refunded: money(charge.amount_refunded, charge.currency),
      Stripe: stripeLink(charge.livemode, `subscriptions/${row.stripe_subscription_id}`),
    });
  }
  return true;
}
