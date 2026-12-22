// Kit (ConvertKit) form endpoint, read at build time from PUBLIC_KIT_FORM_URL.
// It's a public form URL, not a secret. Unset, not https, or not a Kit host → no form (the
// signup falls back to /book).
// The hosts must match the CSP form-action in vercel.json, or browsers block the submit on the
// pages with the Stripe policy (/ai, /ai/*, /checkout/*). tests/newsletter/kit.test.ts checks both.
export const KIT_FORM_HOSTS = ["app.kit.com", "app.convertkit.com"] as const;

export function kitFormUrl(value: unknown = import.meta.env.PUBLIC_KIT_FORM_URL): string | undefined {
  if (typeof value !== "string") return undefined;
  const v = value.trim();
  if (!/^https:\/\/[^\s"<>]+$/.test(v)) return undefined;
  try {
    return (KIT_FORM_HOSTS as readonly string[]).includes(new URL(v).hostname) ? v : undefined;
  } catch {
    return undefined;
  }
}
