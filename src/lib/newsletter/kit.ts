// Kit (ConvertKit) form endpoint, read at build time from PUBLIC_KIT_FORM_URL.
// It's a public form URL, not a secret. Unset or not https → no form (the signup falls back to /book).
export function kitFormUrl(value: unknown = import.meta.env.PUBLIC_KIT_FORM_URL): string | undefined {
  if (typeof value !== "string") return undefined;
  const v = value.trim();
  return /^https:\/\/[^\s"<>]+$/.test(v) ? v : undefined;
}
