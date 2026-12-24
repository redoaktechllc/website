// Sign-up, sign-in and password rules (owner 2026-12-24: a normal email + password account that
// works straight away; the email is confirmed later). Pure parts are pinned by
// tests/portal/login.test.ts. AuthForms.tsx and AuthCallback.tsx render them.

import type { SupabaseClient } from "@supabase/supabase-js";
import { toPortalError, type PortalError } from "@/lib/portal/errors";

export const EMAIL_MAX = 254;
export const PASSWORD_MIN = 8;
/** Supabase hashes with bcrypt, which ignores anything past 72 bytes. */
export const PASSWORD_MAX = 72;
export const RESEND_SECONDS = 60;
/** The Terms and Privacy Policy date a new account agrees to. Change it when their `updated` date changes. */
export const TERMS_VERSION = "2026-12-24";

// Same rule as isEmail() in src/lib/server/accounts.ts (server-only file, so not imported here).
const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,189}\.[^\s@]{2,}$/;

/** null when valid, else the message to show. */
export function emailProblem(raw: string): string | null {
  const v = raw.trim();
  if (!v) return "Enter your email address.";
  if (v.length > EMAIL_MAX) return `Use an email address of ${EMAIL_MAX} characters or fewer.`;
  if (!EMAIL.test(v)) return "Enter an email address like name@example.com.";
  return null;
}

export const cleanEmail = (raw: string) => raw.trim().toLowerCase();

/** For a password being chosen. Signing in only checks that one was typed. */
export function newPasswordProblem(pw: string): string | null {
  if (!pw) return "Choose a password.";
  if (pw.length < PASSWORD_MIN) return `Use at least ${PASSWORD_MIN} characters.`;
  if (new TextEncoder().encode(pw).length > PASSWORD_MAX) return `Use ${PASSWORD_MAX} characters or fewer.`;
  return null;
}

export type AuthFailure =
  /** Shown under the password field. */
  | { kind: "wrong" }
  /** Signing up with an email that already has an account. */
  | { kind: "exists" }
  | { kind: "weak" }
  | { kind: "same" }
  | { kind: "error"; error: PortalError };

/** What a Supabase Auth error means to the person at the form. */
export function authFailure(err: unknown, step: string): AuthFailure {
  const code = (err as { code?: string } | null)?.code;
  if (code === "invalid_credentials") return { kind: "wrong" };
  if (code === "user_already_exists" || code === "email_exists") return { kind: "exists" };
  if (code === "weak_password") return { kind: "weak" };
  if (code === "same_password") return { kind: "same" };
  return { kind: "error", error: toPortalError(err, step, "SESSION_LOOKUP_FAILED") };
}

/** Email the link that confirms the address (Supabase's magic_link template). */
export async function sendConfirmLink(client: SupabaseClient, email: string): Promise<PortalError | null> {
  try {
    const { error } = await client.auth.signInWithOtp({ email, options: { shouldCreateUser: false } });
    return error ? toPortalError(error, "auth.signInWithOtp", "SIGNIN_FAILED") : null;
  } catch (err) {
    return toPortalError(err, "auth.signInWithOtp", "SIGNIN_FAILED");
  }
}

/** The session id inside an access token. Only a hint for the database, which checks it. */
export function sessionId(accessToken: string | undefined): string | null {
  try {
    const part = accessToken!.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    const id = (JSON.parse(atob(part)) as { session_id?: unknown }).session_id;
    return typeof id === "string" ? id : null;
  } catch {
    return null;
  }
}

export type Confirmed = "confirmed" | "choose_password" | "need_password";

/** Tell the database an emailed link signed this browser in (20261224210000_password_accounts.sql). */
export async function confirmMyEmail(client: SupabaseClient, args: { passwordSession?: string | null; reset?: boolean } = {}): Promise<{ result: Confirmed } | { error: PortalError }> {
  try {
    const { data, error } = await client.rpc("confirm_my_email", { password_session: args.passwordSession ?? null, reset: args.reset ?? false });
    if (error) return { error: toPortalError(error, "confirm_my_email", "SAVE_FAILED") };
    return { result: data as Confirmed };
  } catch (err) {
    return { error: toPortalError(err, "confirm_my_email", "SAVE_FAILED") };
  }
}
