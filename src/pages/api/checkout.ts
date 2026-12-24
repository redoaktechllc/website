// POST /api/checkout: start a Stripe Checkout for one offer.
//
// Two answers, one set of rules:
//   - Form mode (default). The buy button is a plain HTML form (works with no JavaScript) that
//     posts `offer=<slug>`. We answer 303 → Stripe-hosted Checkout.
//   - Embedded mode (`ui=embedded`, sent by the CheckoutDialog island). We create an Embedded
//     Checkout session and answer JSON `{ clientSecret }`; the island mounts Stripe's form on
//     our page, so the buyer never leaves redoakllc.tech. Card data stays inside Stripe's iframe.
//
// A private pay link (/pay/<token>) posts `request=<token>` instead of an offer; its price was
// fixed when the owner made the link (src/lib/server/requests.ts).
//
// Either way we price the offer on the server from offers.ts (src/lib/checkout.ts). Nothing is
// granted here: the order is recorded only when Stripe's signed webhook says it's paid
// (src/pages/api/stripe-webhook.ts). The buyer pays as a guest; the checkout email is their
// identity (owner, 2026-12-20).

import type { APIRoute } from "astro";
import type Stripe from "stripe";
import { planCheckout, type CheckoutPlan } from "@/lib/checkout";
import { validEmail } from "@/lib/email-address";
import { refundPolicy } from "@/lib/offers";
import { FOUNDING_RETAINER_MONTHS, termsFor } from "@/lib/payable";
import { site } from "@/lib/site";
import { stripe } from "@/lib/server/stripe";
import { checkoutEnabled, missingCheckoutConfig, vercelEnv } from "@/lib/server/env";
import { errorRef, logEvent, problem } from "@/lib/server/problem";
import { findRequest, planFromRequest, rememberSession, requestState, type PaymentRequest } from "@/lib/server/requests";

export const prerender = false;

/** The only offer whose checkout can show Stripe's promo code box (/checkout/promo, `promo=1`). */
const PROMO_OFFER = "coaching-session";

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
        metadata: { offer: plan.offer.slug, division: plan.division },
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

export type CheckoutUi = "hosted" | "embedded";

/**
 * The founding retainer's discount: full price minus the founding price, for the first months.
 * The id carries the amount, so a price change makes a new coupon instead of altering an old one.
 */
async function ensureIntroCoupon(s: Stripe, plan: CheckoutPlan): Promise<string | undefined> {
  if (!plan.introCents) return undefined;
  const off = plan.amountCents - plan.introCents;
  const id = `${plan.productId}_founding_${off}`;
  try {
    await s.coupons.retrieve(id);
  } catch (e) {
    if ((e as Stripe.errors.StripeError).code !== "resource_missing") throw e;
    try {
      await s.coupons.create({
        id,
        name: `Founding price, first ${FOUNDING_RETAINER_MONTHS} months`,
        amount_off: off,
        currency: "usd",
        duration: "repeating",
        duration_in_months: FOUNDING_RETAINER_MONTHS,
        applies_to: { products: [plan.productId] },
      });
    } catch (err) {
      if ((err as Stripe.errors.StripeError).code !== "resource_already_exists") throw err;
    }
  }
  return id;
}

/** The Checkout Session we ask Stripe for. Exported for tests. */
export function sessionParams(
  plan: CheckoutPlan,
  opts: { back: string; ui: CheckoutUi; email?: string | null; cancelPath?: string; coupon?: string; promo?: boolean },
): Stripe.Checkout.SessionCreateParams {
  // This metadata is the only link between the payment and what was bought: the webhook
  // reads it back to record the order.
  const metadata: Record<string, string> = {
    site: "redoakllc.tech",
    division: plan.division,
    offer: plan.offer.slug,
    price_kind: plan.priceKind,
    ...(plan.requestId ? { payment_request: plan.requestId } : {}),
  };
  const successUrl = `${opts.back}/checkout/success?session_id={CHECKOUT_SESSION_ID}`;
  const label = plan.part === "deposit" ? "deposit" : plan.part === "final" ? "final payment" : `${plan.priceKind} price`;
  // Automatic charges and split payments are spelled out next to the consent box.
  const terms = plan.part === "full" ? "" : ` ${termsFor({ slug: plan.offer.slug, ...plan })}`;

  return {
    ...(plan.recurring
      ? {
          mode: "subscription" as const,
          subscription_data: { metadata, description: plan.offer.name },
          ...(opts.coupon ? { discounts: [{ coupon: opts.coupon }] } : {}),
        }
      : {
          mode: "payment" as const,
          payment_intent_data: { metadata, description: `${plan.offer.name} (${label})` },
          customer_creation: "always" as const,
        }),
    line_items: [
      {
        quantity: 1,
        price_data: {
          currency: "usd",
          unit_amount: plan.amountCents,
          product: plan.productId,
          ...(plan.recurring ? { recurring: { interval: "month" as const } } : {}),
        },
      },
    ],
    metadata,
    ...(opts.email ? { customer_email: opts.email } : {}),
    phone_number_collection: { enabled: true },
    // Required terms checkbox (task 3.2). Needs the Terms URL in Stripe → Settings →
    // Public details, or Stripe rejects the session.
    consent_collection: { terms_of_service: "required" },
    custom_text: {
      terms_of_service_acceptance: {
        message: `I agree to the [Terms](${site.url}/legal/terms) and the [refund policy](${site.url}/legal/refunds).${terms} ${refundPolicy}`,
      },
    },
    ...(plan.isGift ? { custom_fields: giftFields } : {}),
    // The founding price is the only public discount (Offer Ladder & Pricing). The promo box is
    // for the owner's own checks through /checkout/promo; it does nothing without a code made
    // in Stripe. Stripe refuses this field together with `discounts`.
    ...(opts.coupon ? {} : { allow_promotion_codes: opts.promo === true }),
    ...(opts.ui === "embedded"
      ? // Embedded Checkout: once paid, Stripe sends the whole page here.
        { ui_mode: "embedded_page" as const, return_url: successUrl }
      : {
          success_url: successUrl,
          cancel_url: `${opts.back}${opts.cancelPath ?? `/checkout/cancelled?offer=${encodeURIComponent(plan.offer.slug)}`}`,
        }),
  };
}

/** Close the last checkout opened from a pay link, so one link can't be paid twice. */
async function closePrevious(s: Stripe, r: PaymentRequest): Promise<"ok" | "already_paid"> {
  if (!r.stripe_session_id) return "ok";
  const prev = await s.checkout.sessions.retrieve(r.stripe_session_id);
  if (prev.status === "complete") return "already_paid"; // paid or clearing; the webhook will say
  if (prev.status === "open") await s.checkout.sessions.expire(prev.id);
  return "ok";
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });

export const POST: APIRoute = async ({ request, url, redirect }) => {
  const origin = request.headers.get("origin");
  let form: FormData | null;
  try {
    form = await request.formData();
  } catch {
    form = null;
  }
  const ui: CheckoutUi = form?.get("ui") === "embedded" ? "embedded" : "hosted";
  const embedded = ui === "embedded";

  if (!allowedOrigin(origin)) {
    logEvent("warn", { code: "CHECKOUT_CROSS_SITE", step: "checkout", fix: "Forms must be posted from redoakllc.tech" });
    return embedded
      ? problem(403, "checkout_cross_site", "Checkout has to start on redoakllc.tech.")
      : new Response("Cross-site form submissions are forbidden", { status: 403 });
  }
  if (!form) return new Response("Bad request", { status: 400 });

  const token = form.get("request");
  let payLink: PaymentRequest | null = null;
  let plan: CheckoutPlan;

  if (token !== null) {
    // Pay link. The page itself explains a paid, expired or unknown link, so send them back to it.
    const back = (code: "checkout_offer_closed" | "checkout_unavailable", title: string) =>
      embedded ? problem(code === "checkout_unavailable" ? 503 : 409, code, title) : redirect(`/pay/${encodeURIComponent(String(token))}`, 303);
    try {
      payLink = checkoutEnabled() ? await findRequest(token) : null;
      if (payLink && requestState(payLink) === "open") plan = planFromRequest(payLink);
      else return back("checkout_offer_closed", "This payment link isn't open anymore. Nothing was charged.");
    } catch (e) {
      logEvent("error", { code: "PAY_LINK_FAILED", step: "checkout", retryable: true, fix: String((e as Error).message).slice(0, 120) });
      return back("checkout_unavailable", "We couldn't open this payment. Nothing was charged. Please try again.");
    }
  } else {
    const offerSlug = form.get("offer");
    const result = planCheckout(offerSlug, form.get("kind") ?? "");
    if (!result.ok) {
      logEvent("warn", { code: "CHECKOUT_OFFER_CLOSED", step: "checkout", offer: String(offerSlug ?? "").slice(0, 40), fix: result.reason });
      return embedded ? problem(409, "checkout_offer_closed", "This offer isn't sold online right now.") : redirect("/ai", 303);
    }
    plan = result.plan;

    // The page posts the price kind it was built with. If the server now charges a different
    // kind (founding pricing closed since the page was built), stop: a buyer must never pay a
    // price they weren't shown.
    const shownKind = form.get("kind");
    if (typeof shownKind === "string" && shownKind !== "" && shownKind !== plan.priceKind) {
      logEvent("warn", { code: "CHECKOUT_PRICE_CHANGED", step: "checkout", offer: plan.offer.slug, fix: "Redeploy so pages show the current price" });
      return embedded
        ? problem(409, "checkout_price_changed", "The price has changed since this page loaded. Refresh the page to see the current price.")
        : redirect(`/checkout/cancelled?offer=${encodeURIComponent(plan.offer.slug)}&error=price`, 303);
    }
  }

  if (!checkoutEnabled()) {
    const ref = errorRef();
    logEvent("error", { code: "CHECKOUT_NOT_CONFIGURED", step: "checkout", offer: plan.offer.slug, ref, fix: `Set ${missingCheckoutConfig().join(", ")}, then redeploy` });
    return embedded
      ? problem(503, "checkout_unavailable", "Online checkout isn't available right now. Nothing was charged.", ref)
      : redirect("/checkout/cancelled?error=1", 303);
  }

  try {
    const s = stripe();
    if (payLink && (await closePrevious(s, payLink)) === "already_paid") {
      return embedded
        ? problem(409, "checkout_offer_closed", "This has already been paid. Please don't pay again; your receipt is in your email.")
        : redirect(`/checkout/success?session_id=${payLink.stripe_session_id}`, 303);
    }
    await ensureProduct(s, plan);
    const session = await s.checkout.sessions.create(
      sessionParams(plan, {
        back: returnOrigin(url),
        ui,
        email: payLink ? payLink.email : validEmail(form.get("email")),
        coupon: await ensureIntroCoupon(s, plan),
        promo: !payLink && plan.offer.slug === PROMO_OFFER && form.get("promo") === "1",
        ...(payLink ? { cancelPath: `/pay/${payLink.token}` } : {}),
      }),
    );
    if (payLink) await rememberSession(payLink.id, session.id);

    if (embedded) {
      if (!session.client_secret) throw new Error(`Checkout Session ${session.id} has no client_secret`);
      return json({ clientSecret: session.client_secret });
    }
    if (!session.url) throw new Error(`Checkout Session ${session.id} has no url`);
    return redirect(session.url, 303);
  } catch (e) {
    // The buyer gets "nothing was charged" and an error reference that matches the log line.
    const ref = errorRef();
    logEvent("error", {
      code: "CHECKOUT_STRIPE_FAILED",
      step: "checkout",
      offer: plan.offer.slug,
      ref,
      retryable: true,
      // Code or type only: a provider message can echo the buyer's email.
      fix: String((e as Stripe.errors.StripeError).code ?? (e as Stripe.errors.StripeError).type ?? (e as Error).name ?? "unknown"),
    });
    return embedded
      ? problem(502, "checkout_failed", "We couldn't start checkout. Nothing was charged. Please try again.", ref)
      : redirect("/checkout/cancelled?error=1", 303);
  }
};

// A GET (someone opening the URL) just goes back to the offers.
export const GET: APIRoute = ({ redirect }) => redirect("/ai", 303);
