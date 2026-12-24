// What happens after Stripe reports a checkout (server-only).
//
// Same safety rules as Explore Vieques' handleWebhook()/fulfill() (backend/payments.js):
//   1. Only a paid session counts. checkout.session.completed can arrive with
//      payment_status "unpaid" for delayed methods; then we wait for
//      checkout.session.async_payment_succeeded (or _failed).
//   2. Idempotent. Stripe delivers webhooks at least once. The order row is claimed by its
//      unique stripe_session_id, so a redelivery never records it twice.
//   3. Each email is claim → send → stamp (plan §6 "Delivery ownership and claims"):
//        claim  a conditional UPDATE sets <step>_started_at, a 5-minute lease, only while the
//               step is unstamped, the order has the right status and no fresh lease exists;
//        send   Resend, Idempotency-Key "<orders.id>:<step>", 6 s timeout per call;
//        stamp  <step>_at after Resend accepted it.
//      Independent steps run together (Promise.allSettled); one failing never undoes another.
//      Anything unfinished throws AFTER all steps were tried, so Stripe retries the webhook and
//      only the unstamped steps run again. A fresh lease held by another delivery = "busy" →
//      500, and Stripe retries later.
//
// Steps
//   paid order        welcome email (buyer) + owner alert
//   payment_failed    "your payment didn't go through" (buyer) + owner alert; no access
//   Kit tag           not set up yet (TODO(owner): Kit account and tags), skipped by policy
// Switches
//   PAYMENTS_EMAIL_ENABLED=false  nothing is sent; steps stay unstamped for a later replay
//   RESEND_API_KEY / OWNER_ALERT_EMAIL missing (while enabled)  → throw → 500, Stripe retries
//   WELCOME_COPY_APPROVED=false   buyer emails go to test-mode orders only; live ones wait

import type Stripe from "stripe";
import { findPayable, type PriceKind } from "@/lib/payable";
import { raiseAlert, stripeLink } from "./alerts";
import { db, type OrderRow } from "./db";
import { ALERT_FROM, EmailRejected, sendEmail, type Email } from "./email";
import { getOwnerAlertEmail, missingEmailConfig, paymentsEmailEnabled } from "./env";
import { ownerAlertEmail } from "./owner-alert-email";
import { logEvent } from "./problem";
import { payUrl } from "./requests";
import { SITE, onSubscriptionRefund, syncSubscription } from "./subscriptions";
import { WELCOME_COPY_APPROVED, money, paymentFailedEmail, welcomeEmail } from "./welcome-email";

const PRICE_KINDS: PriceKind[] = ["full", "founding", "installment", "deposit", "final"];
/** A claim older than this with no stamp is an abandoned attempt and may be taken over. */
export const LEASE_MS = 5 * 60 * 1000;

function customField(session: Stripe.Checkout.Session, key: string): string | null {
  const f = session.custom_fields?.find((x) => x.key === key);
  return f?.text?.value?.trim() || null;
}

const idOf = (x: string | { id: string } | null | undefined) => (typeof x === "string" ? x : x?.id) ?? null;

/** The order row for a session, or null when its metadata doesn't name something we sell. */
function orderRow(session: Stripe.Checkout.Session) {
  const meta = session.metadata ?? {};
  const offer = meta.offer;
  const priceKind = meta.price_kind as PriceKind;
  if (!findPayable(offer) || !PRICE_KINDS.includes(priceKind)) return null;
  const d = session.customer_details;
  return {
    stripe_session_id: session.id,
    stripe_payment_intent: idOf(session.payment_intent),
    stripe_subscription: idOf(session.subscription),
    stripe_customer: idOf(session.customer),
    livemode: session.livemode,
    division: meta.division === "build" ? "build" : "ai",
    payment_request_id: meta.payment_request || null,
    offer,
    price_kind: priceKind,
    amount_total: session.amount_total ?? 0,
    currency: session.currency ?? "usd",
    email: d?.email ?? null,
    name: d?.name ?? null,
    phone: d?.phone ?? null,
    gift_recipient_name: customField(session, "recipient_name"),
    gift_recipient_email: customField(session, "recipient_email"),
    gift_message: customField(session, "gift_message"),
  };
}

type NewOrder = NonNullable<ReturnType<typeof orderRow>>;

async function readOrder(sessionId: string): Promise<OrderRow> {
  const { data: order, error } = await db().from("orders").select("*").eq("stripe_session_id", sessionId).single<OrderRow>();
  if (error || !order) throw new Error(`orders read failed for ${sessionId}: ${error?.message ?? "no row"}`);
  return order;
}

/** Record a paid order once. The database also applies a refund that got here first. */
async function recordPaid(row: NewOrder): Promise<OrderRow> {
  const { error } = await db().rpc("record_paid_order", { o: row });
  if (error) throw new Error(`orders insert failed for ${row.stripe_session_id}: ${error.message}`);
  return readOrder(row.stripe_session_id);
}

/** Record a failed payment once (ON CONFLICT DO NOTHING on stripe_session_id). */
async function recordFailed(row: NewOrder): Promise<OrderRow> {
  const { error } = await db().from("orders").upsert({ ...row, status: "payment_failed" }, { onConflict: "stripe_session_id", ignoreDuplicates: true });
  if (error) throw new Error(`orders insert failed for ${row.stripe_session_id}: ${error.message}`);
  return readOrder(row.stripe_session_id);
}

/** A paid session we can't match to something we sell: keep it and tell the owner. */
async function keepException(session: Stripe.Checkout.Session): Promise<void> {
  const { offer, price_kind, division, payment_request } = session.metadata ?? {};
  const { error } = await db()
    .from("payment_exceptions")
    .upsert(
      { stripe_session_id: session.id, reason: "bad_metadata", metadata: { offer, price_kind, division, payment_request }, livemode: session.livemode },
      { onConflict: "stripe_session_id", ignoreDuplicates: true },
    );
  if (error) throw new Error(`payment exception insert failed: ${error.message}`);
  logEvent("error", { code: "WEBHOOK_BAD_METADATA", step: "record", session_id: session.id, fix: "Resolve it: docs/runbooks/payments.md" });
  await raiseAlert(`payment_exception:${session.id}`, "payment_exception", session.livemode, {
    Amount: money(session.amount_total ?? 0, session.currency ?? "usd"),
    Buyer: session.customer_details?.name,
    Email: session.customer_details?.email,
    Offer: offer,
    Session: session.id,
    Stripe: stripeLink(session.livemode, idOf(session.payment_intent) ? `payments/${idOf(session.payment_intent)}` : "payments"),
  });
}

/** The pay link's request keeps its first order. A second one means the client paid twice. */
async function checkPaidTwice(order: OrderRow): Promise<void> {
  if (!order.payment_request_id || order.status !== "paid") return;
  const { data, error } = await db().from("payment_requests").select("order_id").eq("id", order.payment_request_id).maybeSingle<{ order_id: string | null }>();
  if (error) throw new Error(`payment request read failed: ${error.message}`);
  if (!data?.order_id || data.order_id === order.id) return;
  await raiseAlert(`duplicate_payment:${order.id}`, "duplicate_payment", order.livemode, {
    Client: order.email,
    Item: findPayable(order.offer)?.name,
    Amount: money(order.amount_total, order.currency),
    Order: order.id,
  });
}

/** Missing email settings are an error while email is on: Stripe must retry, not lose the send. */
function requireEmailConfig() {
  const gone = missingEmailConfig();
  if (gone.length) {
    logEvent("error", { code: "PAYMENTS_EMAIL_NOT_CONFIGURED", step: "delivery", retryable: true, fix: `Set ${gone.join(", ")}` });
    throw new Error(`Missing environment variable(s): ${gone.join(", ")}`);
  }
}

/** Handle a paid (or possibly paid) Checkout Session. Throws to make Stripe retry. */
export async function onCheckoutSession(session: Stripe.Checkout.Session, eventType: string): Promise<void> {
  if (session.metadata?.site !== SITE) {
    console.log(`webhook: ${session.id} is not a ${SITE} checkout; ignored`);
    return;
  }
  const paid = session.payment_status === "paid" || session.payment_status === "no_payment_required";
  if (!paid) {
    console.log(`webhook: ${eventType} for ${session.id} is ${session.payment_status}; waiting for async_payment_succeeded`);
    return;
  }
  const row = orderRow(session);
  if (!row) return keepException(session);
  const order = await recordPaid(row);
  if (row.stripe_subscription) await syncSubscription(row.stripe_subscription);
  if (order.status !== "paid") {
    logEvent("log", { code: "DELIVERY_SKIPPED_NOT_PAID", step: "delivery", session_id: session.id, offer: order.offer });
    return;
  }
  await checkPaidTwice(order);
  requireEmailConfig();
  await runSteps(order, [welcomeStep, ownerAlertStep]);
}

/** checkout.session.async_payment_failed: record it, tell the buyer once and the owner. No access. */
export async function onCheckoutFailed(session: Stripe.Checkout.Session): Promise<void> {
  if (session.metadata?.site !== SITE) return;
  const row = orderRow(session);
  if (!row) return; // nothing was charged
  const order = await recordFailed(row);
  if (order.status !== "payment_failed") return; // already recorded as paid: never contradict it
  const retry = order.payment_request_id ? await reopenPayLink(order.payment_request_id) : undefined;
  requireEmailConfig();
  await runSteps(order, [paymentFailedStep(retry), ownerAlertStep]);
}

/** After a failed bank payment the client may use the same pay link again. Returns its address. */
async function reopenPayLink(id: string): Promise<string | undefined> {
  const { data, error } = await db().from("payment_requests").update({ stripe_session_id: null }).eq("id", id).eq("status", "open").select("token").maybeSingle<{ token: string }>();
  if (error) throw new Error(`pay link reopen failed: ${error.message}`);
  return data ? payUrl(data.token) : undefined;
}

// ─── Delivery steps ─────────────────────────────────────────────────────────────────────

type StampColumn = "welcome_email_at" | "owner_alerted_at" | "payment_failed_email_at";
type LeaseColumn = "welcome_email_started_at" | "owner_alert_started_at" | "payment_failed_email_started_at";

interface Step {
  name: "welcome" | "owner_alert" | "payment_failed";
  stamp: StampColumn;
  lease: LeaseColumn;
  /** Order statuses this step may run for. */
  statuses: OrderRow["status"][];
  /** A reason to leave it unstamped on purpose (logged as skipped_by_policy), or null. */
  skip: (order: OrderRow) => string | null;
  email: (order: OrderRow) => Omit<Email, "idempotencyKey">;
}

const buyerCopyHeld = (order: OrderRow) =>
  order.livemode && !WELCOME_COPY_APPROVED ? "live order and the buyer email copy isn't approved yet" : null;

const welcomeStep: Step = {
  name: "welcome",
  stamp: "welcome_email_at",
  lease: "welcome_email_started_at",
  statuses: ["paid"],
  skip: (o) => buyerCopyHeld(o) ?? (o.email ? null : "no buyer email on the order"),
  email: (o) => ({ to: o.email!, ...welcomeEmail(o) }),
};

const paymentFailedStep = (retryUrl?: string): Step => ({
  name: "payment_failed",
  stamp: "payment_failed_email_at",
  lease: "payment_failed_email_started_at",
  statuses: ["payment_failed"],
  skip: (o) => buyerCopyHeld(o) ?? (o.email ? null : "no buyer email on the order"),
  email: (o) => ({ to: o.email!, ...paymentFailedEmail(o, retryUrl) }),
});

const ownerAlertStep: Step = {
  name: "owner_alert",
  stamp: "owner_alerted_at",
  lease: "owner_alert_started_at",
  statuses: ["paid", "payment_failed"],
  skip: () => null,
  email: (o) => ({ to: getOwnerAlertEmail()!, from: ALERT_FROM, ...ownerAlertEmail(o) }),
};

class Busy extends Error {}

async function runStep(order: OrderRow, step: Step): Promise<void> {
  const ids = { step: step.name, session_id: order.stripe_session_id, offer: order.offer };
  if (order[step.stamp]) return; // done on an earlier delivery

  const why = step.skip(order);
  if (why) {
    logEvent("log", { code: "skipped_by_policy", ...ids, fix: why });
    return;
  }
  if (!paymentsEmailEnabled()) {
    logEvent("log", { code: "skipped_by_policy", ...ids, fix: "PAYMENTS_EMAIL_ENABLED=false; replay to send" });
    return;
  }

  // Claim: take the lease only if unstamped, right status, and no fresh lease.
  const now = new Date();
  const cutoff = new Date(now.getTime() - LEASE_MS).toISOString();
  const claim = await db()
    .from("orders")
    .update({ [step.lease]: now.toISOString() })
    .eq("id", order.id)
    .is(step.stamp, null)
    .in("status", step.statuses)
    .or(`${step.lease}.is.null,${step.lease}.lt.${cutoff}`)
    .select("id");
  if (claim.error) throw new Error(`claim failed: ${claim.error.message}`);
  if (!claim.data?.length) {
    // Someone else stamped it, the status changed (a refund), or a fresh lease is held.
    const { data: now2, error } = await db().from("orders").select("*").eq("id", order.id).single<OrderRow>();
    if (error || !now2) throw new Error(`re-read failed: ${error?.message ?? "no row"}`);
    if (now2[step.stamp] || !step.statuses.includes(now2.status)) return;
    logEvent("warn", { code: "DELIVERY_BUSY", ...ids, retryable: true, fix: "Another delivery holds the lease; Stripe retries" });
    throw new Busy(`${step.name} is being sent by another delivery`);
  }

  try {
    await sendEmail({ ...step.email(order), idempotencyKey: `${order.id}:${step.name}` });
  } catch (e) {
    // Release the lease so the retry can go straight away (the idempotency key still dedupes).
    await db().from("orders").update({ [step.lease]: null }).eq("id", order.id);
    if (e instanceof EmailRejected && step.name !== "owner_alert") {
      // The buyer's address was refused. A retry can't fix that, so tell the owner instead.
      logEvent("warn", { code: "BUYER_EMAIL_REFUSED", ...ids, fix: "The owner is alerted to call the buyer" });
      await raiseAlert(`welcome_undeliverable:${order.id}`, "welcome_undeliverable", order.livemode, {
        Buyer: order.name,
        Email: order.email,
        Phone: order.phone,
        Item: findPayable(order.offer)?.name,
        Order: order.id,
      });
      return;
    }
    logEvent("error", { code: "DELIVERY_SEND_FAILED", ...ids, retryable: true, fix: String((e as Error).message).slice(0, 120) });
    throw e;
  }

  const stamped = await db().from("orders").update({ [step.stamp]: new Date().toISOString() }).eq("id", order.id);
  if (stamped.error) {
    // Sent but not stamped. The lease stays; after it expires a retry re-sends with the same
    // idempotency key, which Resend answers without sending again (24 h window).
    logEvent("error", { code: "DELIVERY_STAMP_FAILED", ...ids, retryable: true, fix: "Retry recovers via the idempotency key" });
    throw new Error(`stamp failed: ${stamped.error.message}`);
  }
  logEvent("log", { code: "DELIVERY_SENT", ...ids });
}

async function runSteps(order: OrderRow, steps: Step[]) {
  logEvent("log", { code: "skipped_by_policy", step: "kit_tag", session_id: order.stripe_session_id, fix: "Kit not set up yet" });
  const results = await Promise.allSettled(steps.map((s) => runStep(order, s)));
  const failed = steps.filter((_, i) => results[i].status === "rejected").map((s) => s.name);
  if (failed.length) throw new Error(`after-payment steps unfinished: ${failed.join(", ")}`);
}

/**
 * charge.refunded, full or partial. A one-time payment carries our metadata on the charge; a
 * monthly one is found through its invoice. A charge that is neither (made by hand in the
 * Stripe dashboard) isn't ours to track.
 */
export async function onChargeRefunded(charge: Stripe.Charge): Promise<void> {
  const pi = idOf(charge.payment_intent);
  if (!pi || !charge.amount_refunded) return;

  if (charge.metadata?.site !== SITE) {
    if (!(await onSubscriptionRefund(charge, pi))) logEvent("log", { code: "REFUND_NOT_OURS", step: "refund" });
    return;
  }

  const { data: outcome, error } = await db().rpc("record_refund", { pi, live: charge.livemode, cents: charge.amount_refunded, is_full: charge.refunded });
  if (error) throw new Error(`refund update failed for ${pi}: ${error.message}`);
  const detail = {
    Item: findPayable(charge.metadata.offer)?.name,
    Buyer: charge.billing_details?.email,
    Refunded: money(charge.amount_refunded, charge.currency),
    Stripe: stripeLink(charge.livemode, `payments/${pi}`),
  };
  if (outcome === "pending") await raiseAlert(`pending_refund:${pi}`, "pending_refund", charge.livemode, detail);
  if (outcome === "partial") await raiseAlert(`partial_refund:${pi}:${charge.amount_refunded}`, "partial_refund", charge.livemode, detail);
}

/** charge.dispute.created / charge.dispute.closed */
export async function onDispute(d: Stripe.Dispute, closed: boolean): Promise<void> {
  const pi = idOf(d.payment_intent);
  await raiseAlert(`${closed ? "dispute_closed" : "dispute"}:${d.id}`, closed ? "dispute_closed" : "dispute", d.livemode, {
    Amount: money(d.amount, d.currency),
    Reason: d.reason.replaceAll("_", " "),
    ...(closed ? { Result: d.status } : { "Answer by": d.evidence_details?.due_by ? new Date(d.evidence_details.due_by * 1000).toISOString().slice(0, 10) : null }),
    Stripe: stripeLink(d.livemode, pi ? `payments/${pi}` : "disputes"),
  });
}
