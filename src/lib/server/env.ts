// Server-only settings. Import only from src/pages/api/* or build-time frontmatter.
//
// Like Explore Vieques' backend/env.js: a missing variable is reported BY NAME, instead of
// surfacing as an opaque error from inside the Stripe or Supabase SDK.
// Values come from Vercel env vars (Preview = Stripe sandbox; Production = live, added only
// when the owner switches) and from .env.local in local dev. Never commit them.

import { getSecret } from "astro:env/server";

export type SecretName =
  | "STRIPE_SECRET_KEY"
  | "STRIPE_WEBHOOK_SECRET"
  | "SUPABASE_URL"
  | "SUPABASE_SECRET_KEY"
  | "RESEND_API_KEY"
  | "OWNER_ALERT_EMAIL"
  | "PAYMENTS_EMAIL_ENABLED"
  | "CAL_WEBHOOK_SECRET"
  | "PORTAL_SIGNUP_ENABLED"
  | "PAYMENTS_ADMIN_SECRET";

/** The names in `names` that are not set. */
export function missing(names: SecretName[]): SecretName[] {
  return names.filter((n) => !getSecret(n));
}

/** Read secrets, or throw an error that names every missing one. */
export function requireSecrets<N extends SecretName>(names: N[]): Record<N, string> {
  const gone = missing(names);
  if (gone.length) throw new Error(`Missing environment variable(s): ${gone.join(", ")}`);
  return Object.fromEntries(names.map((n) => [n, getSecret(n)!])) as Record<N, string>;
}

/** Vercel's environment: "production" | "preview" | "development"; undefined locally. */
export const vercelEnv = () => process.env.VERCEL_ENV;

/**
 * Payment emails (welcome, owner alert, failed payment) are on unless PAYMENTS_EMAIL_ENABLED
 * is exactly "false": the owner's off switch. While off, nothing is sent and the steps stay
 * unstamped, so a replay sends them once it's back on.
 */
export const paymentsEmailEnabled = () => (getSecret("PAYMENTS_EMAIL_ENABLED") ?? "").trim().toLowerCase() !== "false";

/** What payment delivery needs to send email. Missing → the webhook answers 500 (Stripe retries). */
export const EMAIL_SECRETS: SecretName[] = ["RESEND_API_KEY", "OWNER_ALERT_EMAIL"];

/** The email settings that are missing, or [] when email is switched off on purpose. */
export const missingEmailConfig = (): SecretName[] => (paymentsEmailEnabled() ? missing(EMAIL_SECRETS) : []);

/**
 * Online checkout is on when Stripe, Supabase, the webhook secret and payment delivery are
 * configured. Read at build time by the buy buttons and on every /api/checkout request: a
 * deployment without them keeps the Payment Link / book-a-call fallback instead of selling
 * something it can't deliver (plan §6 "Delivery steps").
 */
export const checkoutEnabled = () => missingCheckoutConfig().length === 0;

/** The names (never values) of the settings that keep online checkout off, for the logs. */
export const missingCheckoutConfig = (): SecretName[] => [
  ...missing(["STRIPE_SECRET_KEY", "STRIPE_WEBHOOK_SECRET", "SUPABASE_URL", "SUPABASE_SECRET_KEY"]),
  ...missingEmailConfig(),
];

/** The owner's alert inbox (OWNER_ALERT_EMAIL). */
export const getOwnerAlertEmail = () => getSecret("OWNER_ALERT_EMAIL")?.trim() || undefined;

/** True when this deployment's Stripe key charges real cards. */
export const liveMode = () => /^(sk|rk)_live_/.test(getSecret("STRIPE_SECRET_KEY") ?? "");
