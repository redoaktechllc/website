// The one Stripe client for the site (server-only). Card data never touches our pages:
// we only create hosted Checkout Sessions and read Stripe's signed webhooks.

import Stripe from "stripe";
import { requireSecrets, vercelEnv } from "./env";

let client: Stripe | null = null;

export function stripe(): Stripe {
  if (client) return client;
  const { STRIPE_SECRET_KEY: key } = requireSecrets(["STRIPE_SECRET_KEY"]);

  // A live key may only ever run in Production. Stops a preview or local run from charging
  // real cards if a live key is pasted into the wrong environment.
  if (key.startsWith("sk_live_") && vercelEnv() !== "production") {
    throw new Error("Refusing a live Stripe key outside Production (VERCEL_ENV is not 'production')");
  }

  client = new Stripe(key, { maxNetworkRetries: 2, timeout: 10_000, appInfo: { name: "redoakllc.tech" } });
  return client;
}
