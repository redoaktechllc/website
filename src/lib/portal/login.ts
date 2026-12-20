// Login form state (plan §7 "Login and callback states"). Pure, so tests/portal/login.test.ts
// can walk every transition. LoginForm.tsx renders it.
//
// D24: anyone may create an account, so the form calls signInWithOtp with shouldCreateUser: true.
// The confirmation is the same whether or not the account existed.

import type { PortalError } from "@/lib/portal/errors";

export const RESEND_SECONDS = 60;
export const EMAIL_MAX = 254;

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

export type LoginState =
  | { phase: "editing"; email: string; problem: string | null; error: PortalError | null }
  | { phase: "sending"; email: string; resend: boolean }
  | { phase: "sent"; email: string; sentAt: number; error: PortalError | null };

export type LoginEvent =
  | { type: "edit"; email: string }
  | { type: "submit" }
  | { type: "resend"; now: number }
  | { type: "sent"; now: number }
  | { type: "failed"; error: PortalError }
  | { type: "different_email" };

export const initialLogin = (email = ""): LoginState => ({ phase: "editing", email, problem: null, error: null });

export function loginReducer(s: LoginState, e: LoginEvent): LoginState {
  switch (e.type) {
    case "edit":
      return s.phase === "editing" ? { ...s, email: e.email, problem: null } : s;
    case "submit": {
      if (s.phase !== "editing") return s;
      const problem = emailProblem(s.email);
      if (problem) return { ...s, problem, error: null };
      return { phase: "sending", email: s.email.trim().toLowerCase(), resend: false };
    }
    case "resend":
      if (s.phase !== "sent" || resendIn(s, e.now) > 0) return s;
      return { phase: "sending", email: s.email, resend: true };
    case "sent":
      return s.phase === "sending" ? { phase: "sent", email: s.email, sentAt: e.now, error: null } : s;
    case "failed":
      if (s.phase !== "sending") return s;
      // A failed resend stays on the confirmation (the first email may still arrive); a failed
      // first send goes back to the form with the email kept.
      return s.resend
        ? { phase: "sent", email: s.email, sentAt: 0, error: e.error }
        : { phase: "editing", email: s.email, problem: null, error: e.error };
    case "different_email":
      return s.phase === "sent" ? initialLogin("") : s;
  }
}

/** Whole seconds until Resend is allowed (0 = now). */
export function resendIn(s: LoginState, now: number): number {
  if (s.phase !== "sent") return 0;
  return Math.max(0, Math.ceil((s.sentAt + RESEND_SECONDS * 1000 - now) / 1000));
}
