// Safe error answers for the JSON API (RFC 9457 "problem details"), plan §4 "Server error
// contract". The body carries a stable code, a short message a buyer can act on and an error
// reference that also appears in the log line. Never a raw provider error or customer data.

export type ProblemCode =
  | "checkout_cross_site"
  | "checkout_bad_request"
  | "checkout_offer_closed"
  | "checkout_price_changed"
  | "checkout_unavailable"
  | "checkout_failed";

/** A short random reference, e.g. "ro_k3j9x2", for matching a buyer's report to the log. */
export const errorRef = () => `ro_${Math.random().toString(36).slice(2, 8)}`;

export function problem(status: number, code: ProblemCode, title: string, ref = errorRef()): Response {
  return new Response(JSON.stringify({ type: "about:blank", status, code, title, ref }), {
    status,
    headers: { "content-type": "application/problem+json", "cache-control": "no-store" },
  });
}

/** One allowlisted, structured log line (no customer data, no raw errors). */
export function logEvent(
  level: "log" | "warn" | "error",
  fields: { code: string; step?: string; event_id?: string; session_id?: string; offer?: string; retryable?: boolean; fix?: string; ref?: string },
) {
  console[level](JSON.stringify(fields));
}
