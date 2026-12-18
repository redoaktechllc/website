// Unit tests: `npm test`. Offline, no keys, no network.
// Astro's virtual env module is swapped for a stub the tests control (tests/support/astro-env.ts).
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const r = (p: string) => fileURLToPath(new URL(p, import.meta.url));

export default defineConfig({
  resolve: {
    alias: {
      "astro:env/server": r("./tests/support/astro-env.ts"),
      "@": r("./src"),
    },
  },
  test: {
    include: ["tests/**/*.test.ts"],
    environment: "node",
    restoreMocks: true,
  },
});
