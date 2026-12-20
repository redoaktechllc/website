// /portal/auth/callback: verify a sign-in link in the browser (plan §7 "Authentication").
// 1. Scrub token_hash, type, email and next from the address bar before anything else.
// 2. If someone else is already signed in here, ask before switching.
// 3. verifyOtp({ token_hash, type }), then go to the safe `next` (default /portal).
// The token stays in memory only, so "Try again" after a network failure can reuse it.
// TODO(copy): all wording.

import { useCallback, useEffect, useRef, useState } from "react";
import type { EmailOtpType } from "@supabase/supabase-js";
import { portalClient, takeNext } from "@/lib/portal/supabase";
import { scrubUrl, safeNext, type CallbackParams } from "@/lib/portal/url";
import { startCallback, verifyFailure, type CallbackState } from "@/lib/portal/callback";
import { errorMessage, portalError, toPortalError } from "@/lib/portal/errors";
import LoginForm from "@/components/portal/LoginForm";
import { ErrorRef, FocusHeading, cx, primaryCta, textLink } from "@/components/portal/ui";

// Scrub at module load: this runs before React renders and before any other script reads the URL.
const initial: CallbackParams | null = typeof window === "undefined" ? null : scrubUrl();

export default function AuthCallback() {
  const params = useRef<CallbackParams>(initial ?? { tokenHash: null, type: null, email: null, next: null });
  const next = useRef(safeNext(params.current.next ?? takeNext()));
  const token = useRef<{ tokenHash: string; type: EmailOtpType } | null>(null);
  const [state, setState] = useState<CallbackState>({ phase: "verifying" });

  const verify = useCallback(async () => {
    const client = portalClient();
    const t = token.current;
    if (!client || !t) return;
    setState({ phase: "verifying" });
    try {
      const { error } = await client.auth.verifyOtp({ token_hash: t.tokenHash, type: t.type });
      if (error) {
        setState(verifyFailure(error, params.current.email, (e) => toPortalError(e, "auth.verifyOtp", "SESSION_LOOKUP_FAILED")));
        return;
      }
      token.current = null;
      setState({ phase: "done", next: next.current });
    } catch (err) {
      setState(verifyFailure(err, params.current.email, (e) => toPortalError(e, "auth.verifyOtp", "SESSION_LOOKUP_FAILED")));
    }
  }, []);

  useEffect(() => {
    const client = portalClient();
    if (!client) {
      setState({ phase: "network", error: portalError("PORTAL_NOT_CONFIGURED", "client") });
      return;
    }
    (async () => {
      const { data } = await client.auth.getSession();
      const step = startCallback({ params: params.current, sessionEmail: data.session?.user.email ?? null, next: next.current });
      if (step.phase === "verify") {
        token.current = { tokenHash: step.tokenHash, type: step.type };
        await verify();
      } else {
        if (step.phase === "switch" && params.current.tokenHash) {
          token.current = { tokenHash: params.current.tokenHash, type: (params.current.type ?? "email") as EmailOtpType };
        }
        setState(step);
      }
    })().catch((err) => setState({ phase: "network", error: toPortalError(err, "auth.getSession", "SESSION_LOOKUP_FAILED") }));
  }, [verify]);

  useEffect(() => {
    if (state.phase === "done") window.location.replace(state.next);
  }, [state]);

  async function switchAccount() {
    const client = portalClient();
    if (!client) return;
    await client.auth.signOut({ scope: "local" });
    await verify();
  }

  switch (state.phase) {
    case "verifying":
    case "done":
      return (
        <div role="status" aria-live="polite">
          <FocusHeading>Signing you in…</FocusHeading>
          <p className="mt-4 text-ink-70">This takes a second.</p>
        </div>
      );
    case "expired":
      return (
        <div>
          <FocusHeading>That link expired</FocusHeading>
          <p className="mt-4 text-pretty text-lede text-ink-70">
            Sign-in links work once and expire after an hour. Get a new one below.
          </p>
          <div className="mt-10 border-t border-line pt-8">
            <LoginForm email={state.email} next={next.current} embedded />
          </div>
        </div>
      );
    case "switch":
      return (
        <div>
          <FocusHeading>
            You're signed in as <span className="[overflow-wrap:anywhere]">{state.current}</span>
          </FocusHeading>
          <p className="mt-4 text-pretty text-lede text-ink-70">
            {state.target ? (
              <>
                Continue as <strong className="font-semibold text-ink [overflow-wrap:anywhere]">{state.target}</strong>? We'll sign you out of {state.current} on this device.
              </>
            ) : (
              <>This link is for a different sign-in. Continue with it? We'll sign you out of {state.current} on this device.</>
            )}
          </p>
          <div className="mt-8 flex flex-col gap-4 sm:flex-row sm:items-center">
            <button type="button" onClick={switchAccount} className={cx(primaryCta, "w-full sm:w-auto")}>
              {state.target ? (
                <span className="truncate">Continue as {state.target}</span>
              ) : (
                "Continue with this link"
              )}
            </button>
            <a href={next.current} className={cx(textLink, "inline-flex min-h-11 items-center")}>
              Stay signed in as {state.current}
            </a>
          </div>
        </div>
      );
    case "network":
      return (
        <div>
          <FocusHeading>We couldn't sign you in</FocusHeading>
          <p className="mt-4 text-pretty text-ink-70">{errorMessage(state.error.code)}</p>
          <ErrorRef error={state.error} />
          {state.error.retryable && token.current && (
            <button type="button" onClick={verify} className={cx(primaryCta, "mt-8 w-full sm:w-auto")}>
              Try again
            </button>
          )}
          <p className="mt-6">
            <a href="/portal/login" className={textLink}>
              Get a new sign-in link
            </a>
          </p>
        </div>
      );
  }
}
