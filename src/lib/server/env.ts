// Server-only settings. Import only from src/pages/api/* or build-time frontmatter.
//
// Like Explore Vieques' backend/env.js: a missing variable is reported BY NAME, instead of
// surfacing as an opaque error from inside the Stripe or Supabase SDK.
// Values come from Vercel env vars (Preview = Stripe sandbox; Production = live, added only
// when the owner switches) and from .env.local in local dev. Never commit them.

import { getSecret } from "astro:env/server";

export type SecretName = "STRIPE_SECRET_KEY" | "STRIPE_WEBHOOK_SECRET" | "SUPABASE_URL" | "SUPABASE_SECRET_KEY" | "RESEND_API_KEY" | "CAL_WEBHOOK_SECRET" | "PORTAL_SIGNUP_ENABLED";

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
 * Online checkout is on when Stripe and Supabase are configured. Read at build time by the
 * buy buttons: a deployment without the keys (today: Production) keeps the Payment Link /
 * book-a-call fallback instead of showing a button that can only fail.
 */
export const checkoutEnabled = () => missing(["STRIPE_SECRET_KEY", "SUPABASE_URL", "SUPABASE_SECRET_KEY"]).length === 0;
