// POST /api/checkout: start a Stripe-hosted Checkout for one offer.
//
// The buy button is a plain HTML form (works with no JavaScript) that posts `offer=<slug>`.
// We price it on the server from offers.ts (src/lib/checkout.ts), create the Checkout
// Session and answer 303 → Stripe's page. Nothing is granted here: the order is recorded
// only when Stripe's signed webhook says it's paid (src/pages/api/stripe-webhook.ts).

import type { APIRoute } from "astro";
import type Stripe from "stripe";
import { planCheckout, type CheckoutPlan } from "@/lib/checkout";
import { refundPolicy } from "@/lib/offers";
import { site } from "@/lib/site";
import { stripe } from "@/lib/server/stripe";
import { vercelEnv } from "@/lib/server/env";

export const prerender = false;

const PROD_HOSTS = new Set(["redoakllc.tech", "www.redoakllc.tech"]);

/** Where Stripe sends the buyer back. Production only trusts our own domains. */
function returnOrigin(url: URL): string {
  if (vercelEnv() === "production") return PROD_HOSTS.has(url.hostname) ? url.origin : site.url;
  return url.origin; // preview deployment URL, or localhost in dev
}

/**
 * Cross-site form check (replaces Astro's checkOrigin, see astro.config.mjs). Browsers send
 * Origin on every POST; a form posted from another site is refused. A missing Origin (old
 * browsers, curl) is allowed: the worst case is being sent to a Stripe checkout page.
 */
function allowedOrigin(origin: string | null): boolean {
  if (!origin) return true;
  let host: string;
  try {
    host = new URL(origin).hostname;
  } catch {
    return false;
  }
  return (
    PROD_HOSTS.has(host) ||
    host === "localhost" ||
    host === "127.0.0.1" ||
    (vercelEnv() !== "production" && /^website-[a-z0-9-]+-read-oak-website\.vercel\.app$/.test(host))
  );
}

// Product ids already known to exist in this Stripe account (per function instance).
const knownProducts = new Set<string>();

/**
 * Make sure the offer's Stripe Product exists, so every sale of an offer lands on the same
 * Product in the dashboard. The AMOUNT still comes from offers.ts on every checkout (rule 1:
 * prices live in one file); the Product only carries the name.
 */
async function ensureProduct(s: Stripe, plan: CheckoutPlan) {
  const id = plan.productId;
  if (knownProducts.has(id)) return;
  try {
    await s.products.retrieve(id);
  } catch (e) {
    if ((e as Stripe.errors.StripeError).code !== "resource_missing") throw e;
    try {
      await s.products.create({
        id,
        name: plan.offer.name,
        description: plan.offer.pitch,
        metadata: { offer: plan.offer.slug, division: "ai" },
      });
    } catch (err) {
      // Two checkouts racing to create it: the other one won, which is fine.
      if ((err as Stripe.errors.StripeError).code !== "resource_already_exists") throw err;
    }
  }
  knownProducts.add(id);
}

const giftFields: Stripe.Checkout.SessionCreateParams.CustomField[] = [
  { key: "recipient_name", label: { type: "custom", custom: "Who is the gift for? (name)" }, type: "text", text: { maximum_length: 100 } },
  { key: "recipient_email", label: { type: "custom", custom: "Their email" }, type: "text", text: { maximum_length: 254 } },
  {
    key: "gift_message",
    label: { type: "custom", custom: "Note for the certificate" },
    type: "text",
    optional: true,
    text: { maximum_length: 255 },
  },
];

export const POST: APIRoute = async ({ request, url, redirect }) => {
  const origin = request.headers.get("origin");
  if (!allowedOrigin(origin)) {
    console.warn(`checkout refused: cross-site POST from ${origin} (function url ${url.origin})`);
    return new Response("Cross-site form submissions are forbidden", { status: 403 });
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return new Response("Bad request", { status: 400 });
  }

  const result = planCheckout(form.get("offer"), form.get("kind") ?? "");
  if (!result.ok) {
    console.warn("checkout refused:", result.reason);
    return redirect("/ai", 303);
  }
  const { plan } = result;
  const back = returnOrigin(url);

  try {
    const s = stripe();
    await ensureProduct(s, plan);

    // This metadata is the only link between the payment and what was bought: the webhook
    // reads it back to record the order.
    const metadata = { site: "redoakllc.tech", division: "ai", offer: plan.offer.slug, price_kind: plan.priceKind };

    const session = await s.checkout.sessions.create({
      mode: "payment",
      line_items: [
        { quantity: 1, price_data: { currency: "usd", unit_amount: plan.amountCents, product: plan.productId } },
      ],
      metadata,
      payment_intent_data: { metadata, description: `${plan.offer.name} (${plan.priceKind} price)` },
      customer_creation: "always",
      phone_number_collection: { enabled: true },
      // Required terms checkbox (task 3.2). Needs the Terms URL in Stripe → Settings →
      // Public details, or Stripe rejects the session.
      consent_collection: { terms_of_service: "required" },
      custom_text: {
        terms_of_service_acceptance: {
          message: `I agree to the [Terms](${site.url}/legal/terms) and the [refund policy](${site.url}/legal/refunds). ${refundPolicy}`,
        },
      },
      ...(plan.isGift ? { custom_fields: giftFields } : {}),
      // The founding price is the only discount (Offer Ladder & Pricing). No promo codes.
      allow_promotion_codes: false,
      success_url: `${back}/checkout/success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${back}/checkout/cancelled?offer=${encodeURIComponent(plan.offer.slug)}`,
    });

    if (!session.url) throw new Error(`Checkout Session ${session.id} has no url`);
    return redirect(session.url, 303);
  } catch (e) {
    // Full error in the logs only; the buyer gets the "nothing was charged" page.
    console.error("checkout error:", e);
    return redirect("/checkout/cancelled?error=1", 303);
  }
};

// A GET (someone opening the URL) just goes back to the offers.
export const GET: APIRoute = ({ redirect }) => redirect("/ai", 303);
