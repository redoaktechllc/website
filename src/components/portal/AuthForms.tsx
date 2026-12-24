// The account forms: sign up, sign in, forgot password, choose a password.
// Signing up opens the portal at once; the email that confirms the address goes out beside it.
// TODO(copy): all wording.

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Eye, EyeOff } from "lucide-react";
import { portalClient, rememberNext } from "@/lib/portal/supabase";
import { portalError } from "@/lib/portal/errors";
import { authFailure, cleanEmail, EMAIL_MAX, emailProblem, newPasswordProblem, PASSWORD_MIN, sendConfirmLink, TERMS_VERSION, type AuthFailure } from "@/lib/portal/login";
import { DISPLAY_NAME_MAX } from "@/lib/portal/facts";
import { FORGOT_PATH, LOGIN_PATH, safeNext, SIGNUP_PATH, withNext } from "@/lib/portal/url";
import { FocusHeading, InlineError, cx, inputClass, primaryCta, textLink } from "@/components/portal/ui";

const title = "font-heading text-[clamp(1.7rem,1.5rem+0.8vw,2.1rem)] leading-tight tracking-[-0.02em] font-extrabold text-balance text-ink";
const lead = "mt-2 text-pretty text-ink-70";
const foot = "mt-6 text-center text-[0.95rem] text-ink-70";
const label = "block text-[0.95rem] font-medium text-ink";

/** Where to go afterwards (?next=). Someone already signed in goes straight there. */
function useNext() {
  const [next, setNext] = useState("/portal");
  useEffect(() => {
    const to = safeNext(new URLSearchParams(window.location.search).get("next"));
    setNext(to);
    // The top-right link is static HTML: carry ?next= there too.
    const other = document.querySelector<HTMLAnchorElement>("a[data-auth-switch]");
    if (other) other.href = withNext(other.pathname, to);
    portalClient()?.auth.getSession().then(({ data }) => {
      if (data.session) window.location.replace(to);
    });
  }, []);
  return next;
}

function Field({ id, text, problem, aside, children }: { id: string; text: string; problem?: string | null; aside?: ReactNode; children: ReactNode }) {
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={id} className={label}>{text}</label>
        {aside}
      </div>
      <div className="mt-1.5">{children}</div>
      <p id={`${id}-problem`} aria-live="polite" className={cx("text-[0.9rem] text-brand-ink", !!problem && "mt-1.5")}>{problem}</p>
    </div>
  );
}

function EmailField({ value, onChange, problem, autoFocus }: { value: string; onChange: (v: string) => void; problem?: string | null; autoFocus?: boolean }) {
  return (
    <Field id="email" text="Email" problem={problem}>
      <input id="email" name="email" type="email" inputMode="email" autoComplete="email" autoCapitalize="none" spellCheck={false} maxLength={EMAIL_MAX} required autoFocus={autoFocus}
        placeholder="you@example.com" value={value} onChange={(e) => onChange(e.target.value)}
        aria-invalid={problem ? true : undefined} aria-describedby="email-problem" className={inputClass} />
    </Field>
  );
}

export function PasswordField({ value, onChange, problem, text = "Password", isNew = false, aside }: { value: string; onChange: (v: string) => void; problem?: string | null; text?: string; isNew?: boolean; aside?: ReactNode }) {
  const [shown, setShown] = useState(false);
  const Icon = shown ? EyeOff : Eye;
  return (
    <Field id="password" text={text} problem={problem} aside={aside}>
      <div className="relative">
        <input id="password" name="password" type={shown ? "text" : "password"} autoComplete={isNew ? "new-password" : "current-password"} autoCapitalize="none" spellCheck={false} required
          placeholder={isNew ? `At least ${PASSWORD_MIN} characters` : "Your password"} value={value} onChange={(e) => onChange(e.target.value)}
          aria-invalid={problem ? true : undefined} aria-describedby="password-problem" className={cx(inputClass, "pr-12")} />
        <button type="button" onClick={() => setShown(!shown)} aria-label={shown ? "Hide password" : "Show password"}
          className="absolute inset-y-0 right-0 inline-flex w-12 cursor-pointer items-center justify-center rounded-lg text-ink-70 outline-none hover:text-ink focus-visible:ring-3 focus-visible:ring-ring/50">
          <Icon size={18} aria-hidden="true" />
        </button>
      </div>
    </Field>
  );
}

/** Focus the first field with a problem, after React has drawn it. */
function focusProblem(form: HTMLFormElement | null) {
  window.setTimeout(() => form?.querySelector<HTMLElement>("[aria-invalid=true]")?.focus(), 0);
}

const notConfigured = (): AuthFailure => ({ kind: "error", error: portalError("PORTAL_NOT_CONFIGURED", "client") });

export function SignUpForm() {
  const next = useNext();
  const form = useRef<HTMLFormElement>(null);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [agreed, setAgreed] = useState(false); // never pre-ticked: that isn't agreement
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<AuthFailure | null>(null);
  const [checkEmail, setCheckEmail] = useState(false);

  const emailBad = tried ? emailProblem(email) : null;
  const passwordBad = tried ? newPasswordProblem(password) : null;
  const consentBad = tried && !agreed;

  async function submit(e: { preventDefault(): void }) {
    e.preventDefault();
    if (busy) return;
    setTried(true);
    setFailure(null);
    if (emailProblem(email) || newPasswordProblem(password) || !agreed) return focusProblem(form.current);
    const client = portalClient();
    if (!client) return setFailure(notConfigured());
    setBusy(true);
    const address = cleanEmail(email);
    try {
      const { data, error } = await client.auth.signUp({
        email: address,
        password,
        options: { data: { full_name: name.trim().slice(0, DISPLAY_NAME_MAX), terms_version: TERMS_VERSION } },
      });
      if (error) {
        setFailure(authFailure(error, "auth.signUp"));
        setBusy(false);
      } else if (!data.session) {
        // Only when "Confirm email" is on in Supabase: the emailed link takes them on.
        rememberNext(next);
        setCheckEmail(true);
      } else {
        // The confirmation email never holds anyone up: the portal can send it again.
        await Promise.race([sendConfirmLink(client, address), new Promise((r) => setTimeout(r, 2500))]);
        window.location.replace(next);
      }
    } catch (err) {
      setFailure(authFailure(err, "auth.signUp"));
      setBusy(false);
    }
  }

  if (checkEmail) return <CheckEmail heading="Check your email">We sent a link to <Strong>{cleanEmail(email)}</Strong>. Open it to finish creating your account.</CheckEmail>;

  return (
    <section aria-labelledby="signup-title">
      <h1 id="signup-title" className={title}>Create your account</h1>
      <p className={lead}>Free to create. No card needed.</p>
      <form ref={form} noValidate onSubmit={submit} className="mt-6 space-y-4">
        <Field id="name" text="Name">
          <input id="name" name="name" type="text" autoComplete="name" maxLength={DISPLAY_NAME_MAX} placeholder="Your name" value={name} onChange={(e) => setName(e.target.value)} className={inputClass} />
        </Field>
        <EmailField value={email} onChange={setEmail} problem={emailBad} />
        <PasswordField value={password} onChange={setPassword} problem={passwordBad ?? (failure?.kind === "weak" ? "That password is too easy to guess. Try a longer one." : null)} isNew />
        <div>
          <label className="flex cursor-pointer items-start gap-3 py-1 text-[0.95rem] text-pretty text-ink-70">
            <input type="checkbox" name="terms" checked={agreed} required onChange={(e) => setAgreed(e.target.checked)}
              aria-invalid={consentBad || undefined} aria-describedby="terms-problem" className="mt-0.5 size-5 shrink-0 cursor-pointer accent-brand" />
            {/* New tabs, so reading them doesn't clear the form. 16 is the age in the Terms. */}
            <span>
              I'm 16 or older and agree to the <a href="/legal/terms" target="_blank" rel="noopener" className={textLink}>Terms</a> and <a href="/legal/privacy" target="_blank" rel="noopener" className={textLink}>Privacy Policy</a>.
            </span>
          </label>
          <p id="terms-problem" aria-live="polite" className="text-[0.9rem] text-brand-ink">{consentBad && "Tick the box to create your account."}</p>
        </div>
        <button type="submit" disabled={busy} className={cx(primaryCta, "w-full")}>{busy ? "Creating your account…" : "Create account"}</button>
        {failure?.kind === "exists" && (
          <p role="alert" className="border-l-2 border-brand pl-3 text-[0.95rem] text-pretty text-ink">
            You already have an account with this email. <a href={withNext(LOGIN_PATH, next)} className={textLink}>Sign in</a>, or <a href={FORGOT_PATH} className={textLink}>set a new password</a> if you don't have one.
          </p>
        )}
        {failure?.kind === "error" && <InlineError error={failure.error} />}
      </form>
      <p className={foot}>Already have an account? <a href={withNext(LOGIN_PATH, next)} className={textLink}>Sign in</a></p>
    </section>
  );
}

export function SignInForm() {
  const next = useNext();
  const form = useRef<HTMLFormElement>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<AuthFailure | null>(null);

  async function submit(e: { preventDefault(): void }) {
    e.preventDefault();
    if (busy) return;
    setTried(true);
    setFailure(null);
    if (emailProblem(email) || !password) return focusProblem(form.current);
    const client = portalClient();
    if (!client) return setFailure(notConfigured());
    setBusy(true);
    try {
      const { error } = await client.auth.signInWithPassword({ email: cleanEmail(email), password });
      if (!error) return window.location.replace(next);
      setFailure(authFailure(error, "auth.signInWithPassword"));
    } catch (err) {
      setFailure(authFailure(err, "auth.signInWithPassword"));
    }
    setBusy(false);
  }

  return (
    <section aria-labelledby="login-title">
      <h1 id="login-title" className={title}>Sign in</h1>
      <p className={lead}>Welcome back.</p>
      <form ref={form} noValidate onSubmit={submit} className="mt-6 space-y-4">
        <EmailField value={email} onChange={setEmail} problem={tried ? emailProblem(email) : null} />
        <PasswordField value={password} onChange={setPassword} problem={tried && !password ? "Enter your password." : null}
          aside={<a href={FORGOT_PATH} className={cx(textLink, "text-[0.9rem]")}>Forgot password?</a>} />
        <button type="submit" disabled={busy} className={cx(primaryCta, "w-full")}>{busy ? "Signing in…" : "Sign in"}</button>
        {failure?.kind === "wrong" && (
          <p role="alert" className="border-l-2 border-brand pl-3 text-[0.95rem] text-pretty text-ink">
            That email and password don't match. Try again, or <a href={FORGOT_PATH} className={textLink}>set a new password</a>.
          </p>
        )}
        {failure?.kind === "error" && <InlineError error={failure.error} />}
      </form>
      <p className={foot}>New to Red Oak? <a href={withNext(SIGNUP_PATH, next)} className={textLink}>Create an account</a></p>
    </section>
  );
}

export function ForgotForm() {
  const form = useRef<HTMLFormElement>(null);
  const [email, setEmail] = useState("");
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [failure, setFailure] = useState<AuthFailure | null>(null);

  async function submit(e: { preventDefault(): void }) {
    e.preventDefault();
    if (busy) return;
    setTried(true);
    setFailure(null);
    if (emailProblem(email)) return focusProblem(form.current);
    const client = portalClient();
    if (!client) return setFailure(notConfigured());
    setBusy(true);
    try {
      const { error } = await client.auth.resetPasswordForEmail(cleanEmail(email));
      if (error) setFailure(authFailure(error, "auth.resetPasswordForEmail"));
      else setSent(true);
    } catch (err) {
      setFailure(authFailure(err, "auth.resetPasswordForEmail"));
    }
    setBusy(false);
  }

  // Never says whether the email has an account: anyone can use this form.
  if (sent) return <CheckEmail heading="Check your email">If <Strong>{cleanEmail(email)}</Strong> has an account, we sent it a link to set a new password.</CheckEmail>;

  return (
    <section aria-labelledby="forgot-title">
      <h1 id="forgot-title" className={title}>Forgot your password?</h1>
      <p className={lead}>Enter your email and we'll send you a link to set a new one.</p>
      <form ref={form} noValidate onSubmit={submit} className="mt-6 space-y-4">
        <EmailField value={email} onChange={setEmail} problem={tried ? emailProblem(email) : null} />
        <button type="submit" disabled={busy} className={cx(primaryCta, "w-full")}>{busy ? "Sending…" : "Send the link"}</button>
        {failure?.kind === "error" && <InlineError error={failure.error} />}
      </form>
      <p className={foot}><a href={LOGIN_PATH} className={textLink}>Back to sign in</a></p>
    </section>
  );
}

/** Reached from an emailed link, which has already signed this browser in. */
export function NewPasswordForm() {
  const form = useRef<HTMLFormElement>(null);
  const [next, setNext] = useState("/portal");
  const [email, setEmail] = useState<string | null>(null);
  const [password, setPassword] = useState("");
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<AuthFailure | null>(null);

  useEffect(() => {
    setNext(safeNext(new URLSearchParams(window.location.search).get("next")));
    const client = portalClient();
    if (!client) return setFailure(notConfigured());
    client.auth.getSession().then(({ data }) => {
      if (data.session) setEmail(data.session.user.email ?? "");
      else window.location.replace(FORGOT_PATH);
    });
  }, []);

  async function submit(e: { preventDefault(): void }) {
    e.preventDefault();
    if (busy) return;
    setTried(true);
    setFailure(null);
    if (newPasswordProblem(password)) return focusProblem(form.current);
    const client = portalClient();
    if (!client) return setFailure(notConfigured());
    setBusy(true);
    try {
      const { error } = await client.auth.updateUser({ password });
      // "Same as before" is fine: they know it, so let them in.
      if (!error || authFailure(error, "auth.updateUser").kind === "same") return window.location.replace(next);
      setFailure(authFailure(error, "auth.updateUser"));
    } catch (err) {
      setFailure(authFailure(err, "auth.updateUser"));
    }
    setBusy(false);
  }

  return (
    <section aria-labelledby="new-title">
      <h1 id="new-title" className={title}>Choose a password</h1>
      <p className={cx(lead, "[overflow-wrap:anywhere]")}>{email ? <>For {email}. You'll use it to sign in from now on.</> : "You'll use it to sign in from now on."}</p>
      <form ref={form} noValidate onSubmit={submit} className="mt-6 space-y-4">
        {/* Lets a password manager save the password under the right email. */}
        <input type="hidden" name="username" autoComplete="username" value={email ?? ""} readOnly />
        <PasswordField text="New password" value={password} onChange={setPassword} isNew
          problem={(tried ? newPasswordProblem(password) : null) ?? (failure?.kind === "weak" ? "That password is too easy to guess. Try a longer one." : null)} />
        <button type="submit" disabled={busy || email === null} className={cx(primaryCta, "w-full")}>{busy ? "Saving…" : "Save password"}</button>
        {failure?.kind === "error" && <InlineError error={failure.error} />}
      </form>
    </section>
  );
}

const Strong = ({ children }: { children: ReactNode }) => <strong className="font-semibold text-ink [overflow-wrap:anywhere]">{children}</strong>;

function CheckEmail({ heading, children }: { heading: string; children: ReactNode }) {
  return (
    <section>
      <FocusHeading className="text-h2">{heading}</FocusHeading>
      <p className="mt-3 text-pretty text-ink-70">{children}</p>
      <p className="mt-3 text-pretty text-ink-70">It works once and expires in 1 hour. Not there after a minute? Check your spam folder.</p>
      <p className={foot}><a href={LOGIN_PATH} className={textLink}>Back to sign in</a></p>
    </section>
  );
}

