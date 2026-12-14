// @ts-check
import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
import tailwindcss from '@tailwindcss/vite';

// https://astro.build/config
export default defineConfig({
  site: 'https://redoakllc.tech',
  output: 'static',
  integrations: [react()],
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
