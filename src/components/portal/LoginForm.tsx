// /portal/login: request a sign-in link by email (plan §7 "Authentication", D24 free accounts).
// No password. The same link signs in an existing account or creates a free one, so the
// confirmation is identical either way and never says whether the email had an account.
// TODO(copy): all wording.

import { useEffect, useReducer, useRef, useState } from "react";
import { portalClient, rememberNext } from "@/lib/portal/supabase";
import { portalError, toPortalError } from "@/lib/portal/errors";
import { EMAIL_MAX, initialLogin, loginReducer, resendIn } from "@/lib/portal/login";
import { CALLBACK_PATH, safeNext } from "@/lib/portal/url";
import { FocusHeading, InlineError, cx, inputClass, primaryCta, secondaryCta, textLink } from "@/components/portal/ui";

export const SENDER = "hello@mail.redoakllc.tech";

interface Props {
  /** Prefill (the callback's "That link expired" passes the link's email when it has one). */
  email?: string | null;
  /** Where to go after sign-in. Read from ?next= when not given. */
  next?: string;
  /** Embedded under another heading (the expired-link state): smaller title, no redirect check. */
  embedded?: boolean;
}

export default function LoginForm({ email = "", next, embedded = false }: Props) {
  const [state, dispatch] = useReducer(loginReducer, initialLogin(email ?? ""));
  const [now, setNow] = useState(() => Date.now());
  const target = useRef(next ?? "/portal");
  const inputRef = useRef<HTMLInputElement>(null);

  // Standalone page: honor ?next=, and skip the form for someone already signed in.
  useEffect(() => {
    if (embedded) return;
    if (!next) target.current = safeNext(new URLSearchParams(window.location.search).get("next"));
    const client = portalClient();
    client?.auth.getSession().then(({ data }) => {
      if (data.session) window.location.replace(target.current);
    });
  }, [embedded, next]);

  // Send when the reducer enters "sending" (first send or resend).
  useEffect(() => {
    if (state.phase !== "sending") return;
    let cancelled = false;
    const client = portalClient();
    if (!client) {
      dispatch({ type: "failed", error: portalError("PORTAL_NOT_CONFIGURED", "client") });
      return;
    }
    rememberNext(target.current);
    const redirect = new URL(CALLBACK_PATH, window.location.origin);
    if (target.current !== "/portal") redirect.searchParams.set("next", target.current);
    client.auth
      .signInWithOtp({ email: state.email, options: { shouldCreateUser: true, emailRedirectTo: redirect.toString() } })
      .then(({ error }) => {
        if (cancelled) return;
        if (error) dispatch({ type: "failed", error: toPortalError(error, "auth.signInWithOtp", "SIGNIN_FAILED") });
        else dispatch({ type: "sent", now: Date.now() });
      })
      .catch((err) => !cancelled && dispatch({ type: "failed", error: toPortalError(err, "auth.signInWithOtp", "SIGNIN_FAILED") }));
    return () => {
      cancelled = true;
    };
  }, [state]);

  // Countdown for Resend.
  const wait = resendIn(state, now);
  useEffect(() => {
    if (state.phase !== "sent" || wait <= 0) return;
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, [state.phase, wait]);

  // Back to the form: put the cursor in the field.
  useEffect(() => {
    if (state.phase === "editing" && state.problem) inputRef.current?.focus();
  }, [state]);

  function onSubmit(e: { preventDefault(): void }) {
    e.preventDefault();
    dispatch({ type: "submit" });
  }

  if (state.phase === "sent" || (state.phase === "sending" && state.resend)) {
    const sending = state.phase === "sending";
    const error = state.phase === "sent" ? state.error : null;
    return (
      <section aria-labelledby="sent-title">
        <FocusHeading level={embedded ? 2 : 1}>
          <span id="sent-title">Check your email</span>
        </FocusHeading>
        <p className="mt-4 text-pretty text-lede text-ink">
          We sent a sign-in link to <strong className="font-semibold [overflow-wrap:anywhere]">{state.email}</strong>.
        </p>
        <p className="mt-3 text-pretty text-ink-70">
          It comes from <span className="font-medium text-ink">{SENDER}</span>, works once and expires in 1 hour. Not there after a minute? Check your spam or promotions folder.
        </p>
        {error && <InlineError error={error} />}
        <div className="mt-8 flex flex-col gap-4 sm:flex-row sm:items-center">
          <button
            type="button"
            className={cx(secondaryCta, "w-full sm:w-auto")}
            disabled={sending || wait > 0}
            onClick={() => {
              const t = Date.now();
              setNow(t);
              dispatch({ type: "resend", now: t });
            }}
          >
            {sending ? "Sending…" : wait > 0 ? <span className="tabular-nums">Resend link in {wait}s</span> : "Resend link"}
          </button>
          <button type="button" className={cx(textLink, "min-h-11 cursor-pointer self-start sm:self-center")} onClick={() => dispatch({ type: "different_email" })}>
            Use a different email
          </button>
        </div>
      </section>
    );
  }

  const sending = state.phase === "sending";
  const problem = state.phase === "editing" ? state.problem : null;
  const error = state.phase === "editing" ? state.error : null;
  return (
    <section aria-labelledby="login-title">
      {embedded ? (
        <h2 id="login-title" className="font-heading text-h3 font-extrabold text-ink">
          Get a new link
        </h2>
      ) : (
        <>
          <h1 id="login-title" className="font-heading text-h1 font-extrabold text-balance text-ink">
            Sign in to Red Oak
          </h1>
          <p className="mt-4 text-pretty text-lede text-ink-70">
            Enter your email and we'll send you a sign-in link. No password. New here? The same link creates your free account.
          </p>
        </>
      )}
      <form noValidate onSubmit={onSubmit} className={embedded ? "mt-4" : "mt-8"}>
        <label htmlFor="login-email" className="block text-[0.95rem] font-medium text-ink">
          Email
        </label>
        <input
          ref={inputRef}
          id="login-email"
          name="email"
          type="email"
          inputMode="email"
          autoComplete="email"
          autoCapitalize="none"
          spellCheck={false}
          maxLength={EMAIL_MAX}
          required
          value={state.email}
          disabled={sending}
          aria-invalid={problem ? true : undefined}
          aria-describedby={problem ? "login-email-problem" : undefined}
          onChange={(e) => dispatch({ type: "edit", email: e.target.value })}
          className={cx(inputClass, "mt-2")}
        />
        <p id="login-email-problem" aria-live="polite" className="mt-2 min-h-[1.4em] text-[0.9rem] text-brand-ink">
          {problem}
        </p>
        <button type="submit" disabled={sending} className={cx(primaryCta, "mt-2 w-full")}>
          {sending ? "Sending…" : "Email me a sign-in link"}
        </button>
        {error && <InlineError error={error} />}
      </form>
      {!embedded && (
        <p className="mt-6 text-[0.88rem] text-pretty text-ink-70">
          {/* TODO(copy): owner to confirm the account-creation legal line. */}
          By continuing you agree to our{" "}
          <a href="/legal/terms" className={textLink}>
            Terms
          </a>{" "}
          and{" "}
          <a href="/legal/privacy" className={textLink}>
            Privacy Policy
          </a>
          .
        </p>
      )}
    </section>
  );
}
