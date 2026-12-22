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
import { db, type OrderRow } from "./db";
import { ALERT_FROM, sendEmail, type Email } from "./email";
import { getOwnerAlertEmail, missingEmailConfig, paymentsEmailEnabled } from "./env";
import { ownerAlertEmail } from "./owner-alert-email";
import { logEvent } from "./problem";
import { WELCOME_COPY_APPROVED, paymentFailedEmail, welcomeEmail } from "./welcome-email";

const SITE = "redoakllc.tech";
/** A claim older than this with no stamp is an abandoned attempt and may be taken over. */
export const LEASE_MS = 5 * 60 * 1000;

function customField(session: Stripe.Checkout.Session, key: string): string | null {
  const f = session.custom_fields?.find((x) => x.key === key);
  return f?.text?.value?.trim() || null;
}

const idOf = (x: string | { id: string } | null | undefined) => (typeof x === "string" ? x : x?.id) ?? null;

type Outcome = "paid" | "payment_failed";

/** The order row for a session, or null when it isn't ours or its metadata is unusable. */
function orderRow(session: Stripe.Checkout.Session, status: Outcome) {
  const meta = session.metadata ?? {};
  const offer = meta.offer;
  const priceKind = meta.price_kind;
  if (!offer || !["full", "founding", "installment"].includes(priceKind ?? "")) {
    // TODO(#3a payment_exceptions): store and alert the owner instead of only logging.
    logEvent("error", { code: "WEBHOOK_BAD_METADATA", step: "record", session_id: session.id, fix: "Resolve by hand: check the session in Stripe" });
    return null;
  }
  const d = session.customer_details;
  return {
    stripe_session_id: session.id,
    stripe_payment_intent: idOf(session.payment_intent),
    stripe_subscription: idOf(session.subscription),
    stripe_customer: idOf(session.customer),
    livemode: session.livemode,
    offer,
    price_kind: priceKind,
    amount_total: session.amount_total ?? 0,
    currency: session.currency ?? "usd",
    status,
    email: d?.email ?? null,
    name: d?.name ?? null,
    phone: d?.phone ?? null,
    gift_recipient_name: customField(session, "recipient_name"),
    gift_recipient_email: customField(session, "recipient_email"),
    gift_message: customField(session, "gift_message"),
  };
}

/** Insert once (ON CONFLICT DO NOTHING on stripe_session_id), then read the stored row. */
async function recordOrder(row: NonNullable<ReturnType<typeof orderRow>>): Promise<OrderRow> {
  const claim = await db().from("orders").upsert(row, { onConflict: "stripe_session_id", ignoreDuplicates: true });
  if (claim.error) throw new Error(`orders insert failed for ${row.stripe_session_id}: ${claim.error.message}`);
  const { data: order, error } = await db().from("orders").select("*").eq("stripe_session_id", row.stripe_session_id).single<OrderRow>();
  if (error || !order) throw new Error(`orders read failed for ${row.stripe_session_id}: ${error?.message ?? "no row"}`);
  return order;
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
  const row = orderRow(session, "paid");
  if (!row) return; // paid, but we can't tell what for: logged for manual follow-up
  const order = await recordOrder(row);
  if (order.status !== "paid") {
    logEvent("log", { code: "DELIVERY_SKIPPED_NOT_PAID", step: "delivery", session_id: session.id, offer: order.offer });
    return;
  }
  requireEmailConfig();
  await runSteps(order, [welcomeStep, ownerAlertStep]);
}

/** checkout.session.async_payment_failed: record it, tell the buyer once and the owner. No access. */
export async function onCheckoutFailed(session: Stripe.Checkout.Session): Promise<void> {
  if (session.metadata?.site !== SITE) return;
  const row = orderRow(session, "payment_failed");
  if (!row) return;
  const order = await recordOrder(row);
  if (order.status !== "payment_failed") return; // already recorded as paid: never contradict it
  requireEmailConfig();
  await runSteps(order, [paymentFailedStep, ownerAlertStep]);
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

const paymentFailedStep: Step = {
  name: "payment_failed",
  stamp: "payment_failed_email_at",
  lease: "payment_failed_email_started_at",
  statuses: ["payment_failed"],
  skip: (o) => buyerCopyHeld(o) ?? (o.email ? null : "no buyer email on the order"),
  email: (o) => ({ to: o.email!, ...paymentFailedEmail(o) }),
};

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

/** A fully refunded charge marks its order refunded. Partial refunds are left as paid. */
export async function onChargeRefunded(charge: Stripe.Charge): Promise<void> {
  const pi = idOf(charge.payment_intent);
  if (!pi || !charge.refunded) return;
  const { error } = await db().from("orders").update({ status: "refunded" }).eq("stripe_payment_intent", pi);
  if (error) throw new Error(`orders refund update failed for ${pi}: ${error.message}`);
}
