// Email address checks shared by the buy-button prefill (browser) and /api/checkout (server).
// Deliberately simple: Stripe validates again. A value that fails here is ignored and Stripe
// asks the buyer for their email instead (plan §6 "Email prefill").

export const MAX_EMAIL = 254;

const shape = /^[^\s@<>()[\]",;:\\]+@[^\s@<>()[\]",;:\\]+\.[^\s@<>()[\]",;:\\.]{2,}$/;

/** The trimmed address if it looks valid and is at most 254 characters, else null. */
export function validEmail(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const v = value.trim();
  if (!v || v.length > MAX_EMAIL || !shape.test(v)) return null;
  return v;
}

/** Read `email=` from a URL fragment such as "#email=jane%40example.com". */
export function emailFromHash(hash: string): string | null {
  // A literal "+" (jane+work@…) means plus, not a space as in form encoding.
  const raw = hash.replace(/^#/, "").replace(/\+/g, "%2B");
  if (!raw) return null;
  let value: string | null;
  try {
    value = new URLSearchParams(raw).get("email");
  } catch {
    return null;
  }
  return validEmail(value);
}
