// POST /api/stripe-webhook: Stripe's signed "payment happened" notices.
//
// This is the ONLY place an order is recorded. The signature is checked against the raw
// body (request.text(), never parsed first), so a forged POST is rejected with 400.
// Answers 2xx when handled; 5xx makes Stripe retry, which is safe because handling is
// idempotent (src/lib/server/fulfill.ts).
//
// Subscribe the endpoint to: checkout.session.completed,
// checkout.session.async_payment_succeeded, checkout.session.async_payment_failed,
// charge.refunded.

import type { APIRoute } from "astro";
import type Stripe from "stripe";
import { requireSecrets } from "@/lib/server/env";
import { stripe } from "@/lib/server/stripe";
import { onChargeRefunded, onCheckoutSession } from "@/lib/server/fulfill";

export const prerender = false;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

export const POST: APIRoute = async ({ request }) => {
  const signature = request.headers.get("stripe-signature");
  if (!signature) return json({ error: "missing signature" }, 400);

  let secret: string;
  try {
    secret = requireSecrets(["STRIPE_WEBHOOK_SECRET"]).STRIPE_WEBHOOK_SECRET;
  } catch (e) {
    console.error("webhook:", (e as Error).message);
    return json({ error: "not configured" }, 500); // Stripe retries once it's set
  }

  const body = await request.text();
  let event: Stripe.Event;
  try {
    event = await stripe().webhooks.constructEventAsync(body, signature, secret);
  } catch (e) {
    console.error("webhook signature failed:", (e as Error).message);
    return json({ error: "bad signature" }, 400);
  }

  try {
    switch (event.type) {
      case "checkout.session.completed":
      case "checkout.session.async_payment_succeeded":
        await onCheckoutSession(event.data.object, event.type);
        break;
      case "checkout.session.async_payment_failed":
        console.warn(`webhook: payment failed for ${event.data.object.id} (${event.data.object.metadata?.offer ?? "?"})`);
        break;
      case "charge.refunded":
        await onChargeRefunded(event.data.object);
        break;
      default:
        break; // not subscribed on purpose; acknowledge so Stripe stops sending it
    }
    return json({ received: true });
  } catch (e) {
    console.error(`webhook ${event.type} ${event.id} failed:`, e);
    return json({ error: "handler failed" }, 500);
  }
};
