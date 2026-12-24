// @ts-check
import { defineConfig, envField } from 'astro/config';
import react from '@astrojs/react';
import tailwindcss from '@tailwindcss/vite';
import vercel from '@astrojs/vercel';

// Neutral, hash-only file names for what the BROWSER loads. Vite otherwise names shared files
// after a page (e.g. "privacy.[hash].css"), and content blockers drop files with "privacy" in
// the URL. JS chunks are renamed in the client build only: renaming server chunks into
// "_astro/" makes Astro move them out of the Vercel Function, which then crashes with
// ERR_MODULE_NOT_FOUND. CSS is emitted by both the server passes and the client pass, so its
// name is set for both: vite.build below (server/prerender) and the client environment here.
const ASSET_FILE_NAMES = '_astro/s.[hash][extname]';
/** @type {import('astro').AstroIntegration} */
const neutralClientChunks = {
  name: 'neutral-client-chunks',
  hooks: {
    // Astro 6+: this hook runs once for all Vite environments (no `target`), so only the
    // client environment's output is renamed; the server (ssr) environment keeps its names.
    'astro:build:setup': ({ vite }) => {
      const environments = (vite.environments ??= {});
      const client = (environments.client ??= {});
      const build = (client.build ??= {});
      const ro = (build.rolldownOptions ??= {});
      if (!ro.output) ro.output = {};
      const outputs = Array.isArray(ro.output) ? ro.output : [ro.output];
      for (const o of outputs) {
        o.chunkFileNames = '_astro/c.[hash].js';
        // Astro 6+ gives the client environment its own assetFileNames, so the top-level
        // vite.build value no longer reaches it.
        o.assetFileNames = ASSET_FILE_NAMES;
      }
    },
  },
};

// https://astro.build/config
export default defineConfig({
  site: 'https://www.redoakllc.tech',
  // Every page is prerendered. Only routes that say `export const prerender = false`
  // (src/pages/api/*) run as Vercel Functions.
  output: 'static',
  // 60 s for the webhook: it sends the welcome and owner-alert emails (6 s timeout each) and
  // must answer Stripe before Stripe gives up (plan §6 "Delivery ownership and claims").
  adapter: vercel({ maxDuration: 60 }),
  // Astro's built-in check compares the browser's Origin with the URL the function sees,
  // which differs behind Vercel's proxy, so it refused genuine same-site buy forms (403).
  // /api/checkout checks Origin against a fixed allowlist instead (allowedOrigin()).
  // The webhook is JSON from Stripe and is authenticated by its signature.
  security: { checkOrigin: false },
  // Astro 7 defaults to 'jsx', which drops the whitespace between inline elements and line
  // breaks (e.g. "group?Join" before an inline link). `true` keeps the Astro 5/6 output.
  compressHTML: true,
  integrations: [react(), neutralClientChunks],
  // Server-only secrets, read at runtime with getSecret() (src/lib/server/env.ts).
  // Optional so a build without them still passes: checkout then stays off and the
  // buy buttons fall back to Payment Links or /book. Values live in Vercel env vars
  // (and .env.local for local dev), never in the repo.
  env: {
    schema: {
      STRIPE_SECRET_KEY: envField.string({ context: 'server', access: 'secret', optional: true }),
      STRIPE_WEBHOOK_SECRET: envField.string({ context: 'server', access: 'secret', optional: true }),
      SUPABASE_URL: envField.string({ context: 'server', access: 'secret', optional: true }),
      SUPABASE_SECRET_KEY: envField.string({ context: 'server', access: 'secret', optional: true }),
      RESEND_API_KEY: envField.string({ context: 'server', access: 'secret', optional: true }),
      // Where purchase alerts go (the owner's inbox). Required for payment delivery.
      OWNER_ALERT_EMAIL: envField.string({ context: 'server', access: 'secret', optional: true }),
      // "false" stops every payment email; steps stay unstamped so a replay sends them later.
      PAYMENTS_EMAIL_ENABLED: envField.string({ context: 'server', access: 'secret', optional: true }),
      // Password for /api/payments/admin (pay links, replay, reports): 32+ random characters.
      PAYMENTS_ADMIN_SECRET: envField.string({ context: 'server', access: 'secret', optional: true }),
      // Stripe publishable key (pk_test_… on Preview). Set → buy buttons open Embedded Checkout
      // on our page; unset → the plain form posts and redirects to Stripe-hosted Checkout.
      PUBLIC_STRIPE_PUBLISHABLE_KEY: envField.string({ context: 'client', access: 'public', optional: true }),
      // Cal.com webhook signing secret (/api/cal-webhook) and the switch for free-account
      // emails from Clarity Call bookings. Keep PORTAL_SIGNUP_ENABLED unset until login ships.
      CAL_WEBHOOK_SECRET: envField.string({ context: 'server', access: 'secret', optional: true }),
      PORTAL_SIGNUP_ENABLED: envField.string({ context: 'server', access: 'secret', optional: true }),
      // Browser Supabase client for /portal only (src/lib/portal/supabase.ts). The anon key is
      // public by design; row-level security protects the data.
      PUBLIC_SUPABASE_URL: envField.string({ context: 'client', access: 'public', optional: true }),
      PUBLIC_SUPABASE_ANON_KEY: envField.string({ context: 'client', access: 'public', optional: true }),
    },
  },
  vite: {
    plugins: [tailwindcss()],
    build: {
      // Astro 7 / Vite 8 minify CSS with Lightning CSS, which drops vendor prefixes for the
      // default targets (e.g. -webkit-backdrop-filter that iOS 17 Safari needs). These are
      // Tailwind v4's own minimum browsers.
      cssTarget: ['chrome111', 'edge111', 'firefox128', 'safari16.4', 'ios16.4'],
      rolldownOptions: {
        output: {
          // See neutralClientChunks above.
          assetFileNames: ASSET_FILE_NAMES,
        },
      },
    },
  },
});
