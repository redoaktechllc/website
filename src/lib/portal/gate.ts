// Production guard for /portal (same pattern as src/pages/prototype/learn.astro). Until the
// owner sets PUBLIC_PORTAL_OPEN=true, a production build shows "Member access opens soon" and
// ships no Supabase JavaScript. Local builds and Vercel previews show the real portal.
// Read at build time: changing the variable needs a redeploy.

export function portalClosed(env: Record<string, string | undefined> = process.env): boolean {
  return env.VERCEL_ENV === "production" && env.PUBLIC_PORTAL_OPEN !== "true";
}
