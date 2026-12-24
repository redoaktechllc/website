// Portal error contract (plan §4 "Server error contract"): the UI shows a stable code's
// message plus "Error ref <id>". Raw PostgREST, Auth or network messages never reach the page
// or the console, only the code, the step and the provider's short error code.

export type PortalErrorCode =
  | "PORTAL_NOT_CONFIGURED"
  | "NETWORK"
  | "SESSION_LOOKUP_FAILED"
  | "PERMISSION_DENIED"
  | "PROFILE_MISSING"
  | "LOOKUP_FAILED"
  | "SAVE_FAILED"
  | "RATE_LIMITED"
  | "SIGNIN_FAILED";

export interface PortalError {
  code: PortalErrorCode;
  /** Short random id shown to the user and logged, so a report can be matched to a log line. */
  ref: string;
  /** Which read or write failed (a table or function name), for the log only. */
  step: string;
  retryable: boolean;
}

/** 6 characters, no look-alikes (0/O, 1/l/I). */
export function errorRef(rand: (n: number) => Uint8Array = defaultRandom): string {
  const alphabet = "23456789abcdefghjkmnpqrstuvwxyz";
  return Array.from(rand(6), (b) => alphabet[b % alphabet.length]).join("");
}

function defaultRandom(n: number): Uint8Array {
  const a = new Uint8Array(n);
  globalThis.crypto.getRandomValues(a);
  return a;
}

/** The shape PostgREST, Auth and fetch errors share closely enough for classification. */
interface ProviderError {
  name?: string;
  code?: string | number;
  status?: number;
  message?: string;
}

export function isNetworkError(e: unknown): boolean {
  if (!e || typeof e !== "object") return false;
  const err = e as ProviderError;
  if (err.name === "AuthRetryableFetchError" || err.name === "TypeError") return true;
  if (err.status === 0) return true;
  // supabase-js wraps a failed fetch as { message: "TypeError: Failed to fetch", code: "" }.
  return !err.code && typeof err.message === "string" && /failed to fetch|network|load failed|fetch failed/i.test(err.message);
}

/** Map a provider error from `step` to a stable code. */
export function toPortalError(e: unknown, step: string, fallback: PortalErrorCode = "LOOKUP_FAILED"): PortalError {
  const err = (e && typeof e === "object" ? e : {}) as ProviderError;
  let code: PortalErrorCode = fallback;
  if (isNetworkError(e)) code = "NETWORK";
  else if (err.status === 429 || err.code === "over_request_rate_limit" || err.code === "over_email_send_rate_limit") code = "RATE_LIMITED";
  else if (err.code === "42501" || err.code === "PGRST301" || err.status === 401 || err.status === 403) code = "PERMISSION_DENIED";
  const out: PortalError = { code, ref: errorRef(), step, retryable: code === "NETWORK" || code === "LOOKUP_FAILED" || code === "SAVE_FAILED" || code === "RATE_LIMITED" };
  logPortalError(out, err.code);
  return out;
}

export function portalError(code: PortalErrorCode, step: string): PortalError {
  const out: PortalError = { code, ref: errorRef(), step, retryable: code !== "PORTAL_NOT_CONFIGURED" };
  logPortalError(out);
  return out;
}

/** Allowlisted fields only: never the message, payload, email or token. */
function logPortalError(e: PortalError, providerCode?: string | number) {
  if (typeof console === "undefined") return;
  console.warn(JSON.stringify({ code: e.code, step: e.step, ref: e.ref, provider_code: providerCode ?? null, retryable: e.retryable }));
}

// TODO(copy): error wording.
const MESSAGES: Record<PortalErrorCode, string> = {
  PORTAL_NOT_CONFIGURED: "Sign-in isn't set up on this version of the site yet.",
  NETWORK: "We couldn't reach the server. Check your connection and try again.",
  SESSION_LOOKUP_FAILED: "We couldn't check your sign-in. Try again.",
  PERMISSION_DENIED: "Your sign-in has expired. Sign in again.",
  PROFILE_MISSING: "We couldn't find your account details. Try again in a minute.",
  LOOKUP_FAILED: "Something went wrong on our end. Try again in a moment.",
  SAVE_FAILED: "We couldn't save that. Try again.",
  RATE_LIMITED: "Too many tries in a short time. Wait a minute and try again.",
  SIGNIN_FAILED: "We couldn't send the email. Try again.",
};

export const errorMessage = (code: PortalErrorCode) => MESSAGES[code];
