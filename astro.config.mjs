// @ts-check
import { defineConfig, envField } from 'astro/config';
import react from '@astrojs/react';
import tailwindcss from '@tailwindcss/vite';
import vercel from '@astrojs/vercel';

// https://astro.build/config
export default defineConfig({
  site: 'https://redoakllc.tech',
  // Every page is prerendered. Only routes that say `export const prerender = false`
  // (src/pages/api/*) run as Vercel Functions.
  output: 'static',
  adapter: vercel(),
  integrations: [react()],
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
    },
  },
  vite: {
    plugins: [tailwindcss()],
    build: {
      rollupOptions: {
        output: {
          // Neutral, hash-only names. Vite otherwise names shared files after a page
          // (e.g. "privacy.[hash].css"), and content blockers drop files with "privacy" in the URL.
          assetFileNames: "_astro/s.[hash][extname]",
          chunkFileNames: "_astro/c.[hash].js",
        },
      },
    },
  },
});
