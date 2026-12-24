// Sign-in link callback decisions (plan §7 "Login and callback states"). Pure, pinned by
// tests/portal/callback.test.ts; AuthCallback.tsx runs the effects.
//
// Links come from three places, all to /portal/auth/callback?token_hash=…&type=…[&next=…]:
// the account forms (Supabase's email templates), a paid checkout and a Clarity Call booking
// (src/lib/server/accounts.ts, `type` is then "invite" or "magiclink").

import type { EmailOtpType } from "@supabase/supabase-js";
import { isNetworkError, type PortalError } from "@/lib/portal/errors";
import type { CallbackParams } from "@/lib/portal/url";

const OTP_TYPES = ["email", "magiclink", "invite", "signup", "recovery", "email_change"] as const;

export function otpType(raw: string | null): EmailOtpType | null {
  return raw && (OTP_TYPES as readonly string[]).includes(raw) ? (raw as EmailOtpType) : null;
}

export type CallbackState =
  | { phase: "verifying" }
  /** Link expired, used, malformed or missing: offer a new one. */
  | { phase: "expired"; email: string | null }
  /** Signed in as someone else: confirm before switching. `target` is null when the link doesn't say. */
  | { phase: "switch"; current: string; target: string | null }
  | { phase: "network"; error: PortalError }
  /** Opened on another device: the account's password (or a new one) finishes it. */
  | { phase: "password"; email: string }
  | { phase: "done"; next: string };

export interface Start {
  params: CallbackParams;
  /** Email of the session already in this browser, if any. */
  sessionEmail: string | null;
  next: string;
}

/** What to do before calling verifyOtp. */
export function startCallback({ params, sessionEmail, next }: Start): CallbackState | { phase: "verify"; tokenHash: string; type: EmailOtpType } {
  const type = otpType(params.type);
  const linkEmail = params.email?.trim().toLowerCase() || null;
  if (!params.tokenHash || !type) {
    // A signed-in visitor who reloads the callback just continues.
    if (sessionEmail) return { phase: "done", next };
    return { phase: "expired", email: linkEmail };
  }
  if (sessionEmail && linkEmail !== sessionEmail.toLowerCase()) {
    return { phase: "switch", current: sessionEmail, target: linkEmail };
  }
  return { phase: "verify", tokenHash: params.tokenHash, type };
}

/** How a verifyOtp failure is shown. Network trouble can be retried with the same token. */
export function verifyFailure(err: unknown, linkEmail: string | null, toError: (e: unknown) => PortalError): CallbackState {
  if (isNetworkError(err)) return { phase: "network", error: toError(err) };
  const status = (err as { status?: number } | null)?.status ?? 0;
  if (status >= 500) return { phase: "network", error: toError(err) };
  // otp_expired, invalid or reused token, user gone: all read as "That link expired".
  return { phase: "expired", email: linkEmail };
}
