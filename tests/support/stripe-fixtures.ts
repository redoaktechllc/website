// Signed Stripe webhook fixtures, built locally with Stripe's own test-header helper.
// No network: signature checks run offline in the Stripe SDK.
import Stripe from "stripe";

export const WEBHOOK_SECRET = "whsec_test_fixture_secret";
const signer = new Stripe("sk_test_fixture_key_not_real");

let seq = 0;

export function checkoutSession(overrides: Record<string, unknown> = {}) {
  seq++;
  return {
    id: `cs_test_${seq}`,
    object: "checkout.session",
    livemode: false,
    payment_status: "paid",
    amount_total: 49700,
    currency: "usd",
    payment_intent: `pi_test_${seq}`,
    subscription: null,
    customer: `cus_test_${seq}`,
    customer_details: { email: "buyer@example.com", name: "Test Buyer", phone: null },
    custom_fields: [],
    metadata: { site: "redoakllc.tech", offer: "jumpstart", price_kind: "founding" },
    ...overrides,
  };
}

export function refundedCharge(paymentIntent: string, overrides: Record<string, unknown> = {}) {
  return { id: `ch_test_${++seq}`, object: "charge", livemode: false, payment_intent: paymentIntent, amount: 49700, amount_refunded: 49700, currency: "usd", refunded: true, metadata: { site: "redoakllc.tech", offer: "jumpstart" }, ...overrides };
}

export function event(type: string, object: unknown) {
  return { id: `evt_test_${++seq}`, object: "event", type, livemode: false, created: 1_800_000_000, data: { object } };
}

/** A Request exactly as Stripe would send it to /api/stripe-webhook. */
export function signedRequest(evt: unknown, opts: { secret?: string; signature?: string | null } = {}) {
  const payload = JSON.stringify(evt);
  const signature =
    opts.signature === undefined
      ? signer.webhooks.generateTestHeaderString({ payload, secret: opts.secret ?? WEBHOOK_SECRET })
      : opts.signature;
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (signature !== null) headers["stripe-signature"] = signature;
  return new Request("http://localhost:4321/api/stripe-webhook", { method: "POST", headers, body: payload });
}
