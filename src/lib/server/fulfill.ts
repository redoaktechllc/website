// What happens after Stripe says a checkout is paid (server-only).
//
// Same safety rules as Explore Vieques' handleWebhook()/fulfill() (backend/payments.js):
//   1. Only a paid session counts. checkout.session.completed can arrive with
//      payment_status "unpaid" for delayed methods; then we wait for
//      checkout.session.async_payment_succeeded.
//   2. Idempotent. Stripe delivers webhooks at least once. The order row is claimed by its
//      unique stripe_session_id, so a redelivery never records it twice.
//   3. Each after-payment step stamps its own column when it succeeds. If one fails we throw
//      AFTER trying the others, Stripe retries the webhook, and only the unfinished steps run.
//
// After-payment steps (07 Operations/Payments & Revenue Architecture → "After a payment"):
// welcome email (Resend), Kit tag, owner alert. A step whose service isn't set up reports
// "not configured" and is skipped (left unstamped, so it runs once configured and replayed).
// The order row itself is the client record.

import type Stripe from "stripe";
import { db, type OrderRow } from "./db";
import { sendEmail } from "./email";
import { missing } from "./env";
import { WELCOME_COPY_APPROVED, welcomeEmail } from "./welcome-email";

const SITE = "redoakllc.tech";

function customField(session: Stripe.Checkout.Session, key: string): string | null {
  const f = session.custom_fields?.find((x) => x.key === key);
  return f?.text?.value?.trim() || null;
}

const idOf = (x: string | { id: string } | null | undefined) => (typeof x === "string" ? x : x?.id) ?? null;

/** Handle a paid (or possibly paid) Checkout Session. Throws to make Stripe retry. */
export async function onCheckoutSession(session: Stripe.Checkout.Session, eventType: string): Promise<void> {
  const meta = session.metadata ?? {};
  if (meta.site !== SITE) {
    console.log(`webhook: ${session.id} is not a ${SITE} checkout; ignored`);
    return;
  }

  const paid = session.payment_status === "paid" || session.payment_status === "no_payment_required";
  if (!paid) {
    console.log(`webhook: ${eventType} for ${session.id} is ${session.payment_status}; waiting for async_payment_succeeded`);
    return;
  }

  const offer = meta.offer;
  const priceKind = meta.price_kind;
  if (!offer || !["full", "founding", "installment"].includes(priceKind ?? "")) {
    // Paid, but we can't tell what for. Don't retry forever; log loudly for manual follow-up.
    console.error(`webhook: paid session ${session.id} has bad metadata`, meta);
    return;
  }

  const d = session.customer_details;
  const row = {
    stripe_session_id: session.id,
    stripe_payment_intent: idOf(session.payment_intent),
    stripe_subscription: idOf(session.subscription),
    stripe_customer: idOf(session.customer),
    livemode: session.livemode,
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

  // Claim the session. ignoreDuplicates = INSERT … ON CONFLICT (stripe_session_id) DO NOTHING.
  const claim = await db().from("orders").upsert(row, { onConflict: "stripe_session_id", ignoreDuplicates: true });
  if (claim.error) throw new Error(`orders insert failed for ${session.id}: ${claim.error.message}`);

  const { data: order, error } = await db().from("orders").select("*").eq("stripe_session_id", session.id).single<OrderRow>();
  if (error || !order) throw new Error(`orders read failed for ${session.id}: ${error?.message ?? "no row"}`);

  await runAfterPaymentSteps(order);
}

interface Step {
  column: "welcome_email_at" | "kit_tagged_at" | "owner_alerted_at";
  name: string;
  /** False until the service exists (TODO(owner): Kit, owner alert channel). */
  configured: (order: OrderRow) => boolean;
  run: (order: OrderRow) => Promise<void>;
}

const steps: Step[] = [
  {
    column: "welcome_email_at",
    name: "welcome email",
    // Needs RESEND_API_KEY. Live-mode orders also wait for approved copy (welcome-email.ts),
    // so placeholder text never reaches a real buyer; they stay unstamped for a replay.
    configured: (order) => missing(["RESEND_API_KEY"]).length === 0 && (!order.livemode || WELCOME_COPY_APPROVED),
    run: async (order) => {
      if (!order.email) throw new Error("no buyer email on the order");
      const id = await sendEmail({ to: order.email, ...welcomeEmail(order), idempotencyKey: `welcome/${order.stripe_session_id}` });
      console.log(`after-payment: welcome email ${id} sent for ${order.stripe_session_id}`);
    },
  },
  {
    column: "kit_tagged_at",
    name: "Kit tag",
    configured: () => false, // TODO: needs the Kit account and a tag per offer
    run: async () => {},
  },
  {
    column: "owner_alerted_at",
    name: "owner alert",
    configured: () => false, // TODO: needs the owner alert channel (Hermes → phone)
    run: async () => {},
  },
];

async function runAfterPaymentSteps(order: OrderRow) {
  const failures: string[] = [];
  for (const step of steps) {
    if (order[step.column]) continue; // done on an earlier delivery
    if (!step.configured(order)) {
      console.log(`after-payment: ${step.name} not configured yet; order ${order.stripe_session_id} left unstamped`);
      continue;
    }
    try {
      await step.run(order);
      const { error } = await db()
        .from("orders")
        .update({ [step.column]: new Date().toISOString() })
        .eq("id", order.id);
      if (error) throw new Error(error.message);
    } catch (e) {
      console.error(`after-payment: ${step.name} failed for ${order.stripe_session_id}:`, e);
      failures.push(step.name);
    }
  }
  if (failures.length) throw new Error(`after-payment steps failed: ${failures.join(", ")}`);
}

/** A fully refunded charge marks its order refunded. Partial refunds are left as paid. */
export async function onChargeRefunded(charge: Stripe.Charge): Promise<void> {
  const pi = idOf(charge.payment_intent);
  if (!pi || !charge.refunded) return;
  const { error } = await db().from("orders").update({ status: "refunded" }).eq("stripe_payment_intent", pi);
  if (error) throw new Error(`orders refund update failed for ${pi}: ${error.message}`);
}
