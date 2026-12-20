// @ts-check
import { defineConfig, envField } from 'astro/config';
import react from '@astrojs/react';
import tailwindcss from '@tailwindcss/vite';
import vercel from '@astrojs/vercel';

// Neutral, hash-only file names for what the BROWSER loads. Vite otherwise names shared files
// after a page (e.g. "privacy.[hash].css"), and content blockers drop files with "privacy" in
// the URL. JS chunks are renamed in the client build only: renaming server chunks into
// "_astro/" makes Astro move them out of the Vercel Function, which then crashes with
// ERR_MODULE_NOT_FOUND. CSS is emitted by the server pass and moved to the client, so its
// name is set for both builds (vite.build below).
/** @type {import('astro').AstroIntegration} */
const neutralClientChunks = {
  name: 'neutral-client-chunks',
  hooks: {
    'astro:build:setup': ({ vite, target }) => {
      if (target !== 'client') return;
      const build = (vite.build ??= {});
      const ro = (build.rollupOptions ??= {});
      if (!ro.output) ro.output = {};
      const outputs = Array.isArray(ro.output) ? ro.output : [ro.output];
      for (const o of outputs) o.chunkFileNames = '_astro/c.[hash].js';
    },
  },
};

// https://astro.build/config
export default defineConfig({
  site: 'https://www.redoakllc.tech',
  // Every page is prerendered. Only routes that say `export const prerender = false`
  // (src/pages/api/*) run as Vercel Functions.
  output: 'static',
  adapter: vercel(),
  // Astro's built-in check compares the browser's Origin with the URL the function sees,
  // which differs behind Vercel's proxy, so it refused genuine same-site buy forms (403).
  // /api/checkout checks Origin against a fixed allowlist instead (allowedOrigin()).
  // The webhook is JSON from Stripe and is authenticated by its signature.
  security: { checkOrigin: false },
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
      rollupOptions: {
        output: {
          // See neutralClientChunks above.
          assetFileNames: "_astro/s.[hash][extname]",
        },
      },
    },
  },
});
