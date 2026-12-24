// /portal/auth/callback: open an emailed link in the browser (plan §7 "Authentication").
// 1. Scrub token_hash, type, email and next from the address bar before anything else.
// 2. If someone else is already signed in here, ask before switching.
// 3. verifyOtp({ token_hash, type }), then confirm_my_email(): purchases attach only then.
//    On another device it asks for the account's password first (see the migration for why).
// 4. Go to the safe `next` (default /portal), or choose a password after "Forgot password?".
// The token stays in memory only, so "Try again" after a network failure can reuse it.
// TODO(copy): all wording.

import { useCallback, useEffect, useRef, useState } from "react";
import type { EmailOtpType } from "@supabase/supabase-js";
import { passwordSession, portalClient, takeNext } from "@/lib/portal/supabase";
import { FORGOT_PATH, LOGIN_PATH, PASSWORD_PATH, scrubUrl, safeNext, withNext, type CallbackParams } from "@/lib/portal/url";
import { startCallback, verifyFailure, type CallbackState } from "@/lib/portal/callback";
import { authFailure, confirmMyEmail, sessionId } from "@/lib/portal/login";
import { errorMessage, portalError, toPortalError, type PortalError } from "@/lib/portal/errors";
import { PasswordField } from "@/components/portal/AuthForms";
import { ErrorRef, FocusHeading, InlineError, cx, primaryCta, textLink } from "@/components/portal/ui";

// Scrub at module load: this runs before React renders and before any other script reads the URL.
const initial: CallbackParams | null = typeof window === "undefined" ? null : scrubUrl();

export default function AuthCallback() {
  const params = useRef<CallbackParams>(initial ?? { tokenHash: null, type: null, email: null, next: null });
  const next = useRef(safeNext(params.current.next ?? takeNext()));
  const token = useRef<{ tokenHash: string; type: EmailOtpType } | null>(null);
  /** Session that was open here before the link, when it is the same account. */
  const before = useRef<string | null>(null);
  const [state, setState] = useState<CallbackState>({ phase: "verifying" });

  /** The link has signed this browser in. Returns a problem to show beside the password form. */
  const finish = useCallback(async (args: { passwordSession?: string | null; reset?: boolean } = {}): Promise<PortalError | null> => {
    const client = portalClient();
    if (!client) return null;
    const forgot = params.current.type === "recovery" || args.reset === true;
    const r = await confirmMyEmail(client, { passwordSession: args.passwordSession ?? before.current, reset: forgot });
    if ("error" in r) return r.error;
    if (r.result === "need_password") {
      const { data } = await client.auth.getSession();
      setState({ phase: "password", email: data.session?.user.email ?? "" });
    } else {
      setState({ phase: "done", next: forgot || r.result === "choose_password" ? withNext(PASSWORD_PATH, next.current) : next.current });
    }
    return null;
  }, []);

  const verify = useCallback(async () => {
    const client = portalClient();
    const t = token.current;
    if (!client) return;
    setState({ phase: "verifying" });
    try {
      // No token left means it already worked and only confirming failed: do just that part again.
      if (t) {
        const { error } = await client.auth.verifyOtp({ token_hash: t.tokenHash, type: t.type });
        if (error) {
          setState(verifyFailure(error, params.current.email, (e) => toPortalError(e, "auth.verifyOtp", "SESSION_LOOKUP_FAILED")));
          return;
        }
        token.current = null;
      }
      const problem = await finish();
      if (problem) setState({ phase: "network", error: problem });
    } catch (err) {
      setState(verifyFailure(err, params.current.email, (e) => toPortalError(e, "auth.verifyOtp", "SESSION_LOOKUP_FAILED")));
    }
  }, [finish]);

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
        before.current = sessionId(data.session?.access_token);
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
          <FocusHeading className="text-h2">Opening your account…</FocusHeading>
          <p className="mt-4 text-ink-70">This takes a second.</p>
        </div>
      );
    case "expired":
      return (
        <div>
          <FocusHeading className="text-h2">That link expired</FocusHeading>
          <p className="mt-3 text-pretty text-ink-70">
            Links work once and expire after an hour. Sign in and we can send you a new one.
          </p>
          <a href={withNext(LOGIN_PATH, next.current)} className={cx(primaryCta, "mt-6 w-full")}>Sign in</a>
          <p className="mt-6 text-center text-[0.95rem]">
            <a href={FORGOT_PATH} className={textLink}>Forgot your password?</a>
          </p>
        </div>
      );
    case "password":
      return <KnownPassword email={state.email} finish={finish} />;
    case "switch":
      return (
        <div>
          <FocusHeading className="text-h2">
            You're signed in as <span className="[overflow-wrap:anywhere]">{state.current}</span>
          </FocusHeading>
          <p className="mt-4 text-pretty text-ink-70">
            {state.target ? (
              <>
                Continue as <strong className="font-semibold text-ink [overflow-wrap:anywhere]">{state.target}</strong>? We'll sign you out of {state.current} on this device.
              </>
            ) : (
              <>This link is for a different sign-in. Continue with it? We'll sign you out of {state.current} on this device.</>
            )}
          </p>
          <div className="mt-8 flex flex-col gap-4">
            <button type="button" onClick={switchAccount} className={cx(primaryCta, "w-full")}>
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
          <FocusHeading className="text-h2">We couldn't open that link</FocusHeading>
          <p className="mt-4 text-pretty text-ink-70">{errorMessage(state.error.code)}</p>
          <ErrorRef error={state.error} />
          {state.error.retryable && (
            <button type="button" onClick={verify} className={cx(primaryCta, "mt-8 w-full sm:w-auto")}>
              Try again
            </button>
          )}
          <p className="mt-6">
            <a href={LOGIN_PATH} className={textLink}>
              Go to sign in
            </a>
          </p>
        </div>
      );
  }
}

/** The link was opened somewhere the person isn't signed in: the password shows it's their account. */
function KnownPassword({ email, finish }: { email: string; finish: (args: { passwordSession?: string | null; reset?: boolean }) => Promise<PortalError | null> }) {
  const [password, setPassword] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const [error, setError] = useState<PortalError | null>(null);
  const [busy, setBusy] = useState(false);

  async function run(step: () => Promise<PortalError | null>) {
    if (busy) return;
    setBusy(true);
    setProblem(null);
    setError(null);
    try {
      setError(await step());
    } catch (err) {
      setError(toPortalError(err, "confirm_my_email", "SAVE_FAILED"));
    }
    setBusy(false);
  }

  const check = () =>
    run(async () => {
      const r = await passwordSession(email, password);
      if (!r.error) return finish({ passwordSession: r.id });
      const f = authFailure(r.error, "auth.signInWithPassword");
      if (f.kind === "error") return f.error;
      setProblem("That isn't the password for this account.");
      return null;
    });

  return (
    <section>
      <FocusHeading className="text-h2">Enter your password</FocusHeading>
      <p className="mt-3 text-pretty text-ink-70">
        To confirm <strong className="font-semibold text-ink [overflow-wrap:anywhere]">{email}</strong> on this device, use the password you signed up with.
      </p>
      <form
        noValidate
        className="mt-6 space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (!password) setProblem("Enter your password.");
          else void check();
        }}
      >
        <PasswordField value={password} onChange={setPassword} problem={problem} />
        <button type="submit" disabled={busy} className={cx(primaryCta, "w-full")}>{busy ? "Checking…" : "Confirm my email"}</button>
        {error && <InlineError error={error} />}
      </form>
      <p className="mt-6 text-center text-[0.95rem] text-pretty text-ink-70">
        Don't know it, or didn't sign up yourself?{" "}
        <button type="button" disabled={busy} onClick={() => run(() => finish({ reset: true }))} className={cx(textLink, "cursor-pointer")}>
          Choose a new password
        </button>
      </p>
    </section>
  );
}
