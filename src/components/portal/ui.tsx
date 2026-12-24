// Shared pieces of the portal islands: top bar, page frame, error and loading states.
// Existing tokens and shadcn/Base UI components only (plan §7 "Shell", "Accessibility floor").

import { useEffect, useRef, type ReactNode } from "react";
import { buttonVariants } from "@/components/ui/button";
import { errorMessage, type PortalError } from "@/lib/portal/errors";

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

export const primaryCta = buttonVariants({ variant: "default", size: "xl" });
export const secondaryCta = buttonVariants({ variant: "outline", size: "xl" }) + " bg-card";
export const textLink = "font-medium text-ink underline decoration-line underline-offset-4 hover:decoration-ink";
export const inputClass =
  "h-12 w-full rounded-lg border border-input bg-card px-3.5 text-base text-ink outline-none transition-colors placeholder:text-ink-70/70 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive disabled:opacity-60";

type View = "journey" | "account" | "admin" | null;

/** Logo, then Journey, Account, (Admin), Log out as text links. Fits one row at 390px. */
export function TopBar({ active = null, signedIn = false, isOwner = false, onLogout }: { active?: View; signedIn?: boolean; isOwner?: boolean; onLogout?: () => void }) {
  const links: { id: Exclude<View, null>; label: string; href: string }[] = [
    { id: "journey", label: "Journey", href: "/portal" },
    { id: "account", label: "Account", href: "/portal/account" },
    ...(isOwner ? [{ id: "admin" as const, label: "Students", href: "/portal/admin" }] : []),
  ];
  const item = "inline-flex min-h-11 items-center border-b-2 text-[0.92rem] font-medium transition-colors duration-200";
  return (
    <header className="border-b border-line-dark bg-char text-white">
      <div className="mx-auto flex min-h-[60px] w-full max-w-[64rem] items-center justify-between gap-3 px-4 sm:px-8">
        <a href="/portal" className="inline-flex min-h-11 shrink-0 items-center gap-2.5 font-heading text-[1.05rem] font-extrabold tracking-[-0.02em]">
          <img src="/assets/logo-mark.png" alt="" width="430" height="244" className="h-[22px] w-auto" />
          <span className="hidden sm:inline">Red Oak</span>
          <span className="sr-only sm:hidden">Red Oak portal</span>
        </a>
        {signedIn && (
          <nav aria-label="Portal">
            <ul className="flex items-center gap-4 sm:gap-7">
              {links.map((l) => (
                <li key={l.id}>
                  <a
                    href={l.href}
                    aria-current={active === l.id ? "page" : undefined}
                    className={cx(item, active === l.id ? "border-brand-300 text-white" : "border-transparent text-white/75 hover:text-white")}
                  >
                    {l.label}
                  </a>
                </li>
              ))}
              <li>
                <button type="button" onClick={onLogout} className={cx(item, "cursor-pointer border-transparent text-white/75 hover:text-white")}>
                  Log out
                </button>
              </li>
            </ul>
          </nav>
        )}
      </div>
    </header>
  );
}

/** Page frame below the top bar. */
export function Main({ children, narrow = false }: { children: ReactNode; narrow?: boolean }) {
  return (
    <main id="main" className={cx("mx-auto w-full px-4 pb-20 pt-10 sm:px-8 sm:pt-16", narrow ? "max-w-[30rem]" : "max-w-[64rem]")}>
      {children}
    </main>
  );
}

/** A heading that takes focus when shown, so a state change is announced and keyboard users start there. */
export function FocusHeading({ children, className, level = 1 }: { children: ReactNode; className?: string; level?: 1 | 2 }) {
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    ref.current?.focus();
  }, []);
  const Tag = level === 1 ? "h1" : "h2";
  return (
    <Tag ref={ref} tabIndex={-1} className={cx("font-heading font-extrabold text-balance text-ink outline-none", level === 1 ? "text-h1" : "text-h2", className)}>
      {children}
    </Tag>
  );
}

export function ErrorRef({ error }: { error: PortalError }) {
  return <span className="mt-2 block text-[0.85rem] text-ink-70 tabular-nums">Error ref {error.ref}</span>;
}

/** Inline failure with the safe message and the reference. Announced politely. */
export function InlineError({ error }: { error: PortalError }) {
  return (
    <div role="alert" className="mt-4 border-l-2 border-brand pl-3 text-[0.95rem] text-ink">
      {errorMessage(error.code)}
      <ErrorRef error={error} />
    </div>
  );
}

/** "We couldn't load your account" with Try again. */
export function LoadFailure({ error, onRetry }: { error: PortalError; onRetry: () => void }) {
  return (
    <section aria-labelledby="load-failed">
      <FocusHeading className="text-h2">
        <span id="load-failed">We couldn't load your account</span>
      </FocusHeading>
      <p className="mt-3 max-w-[60ch] text-pretty text-ink-70">{errorMessage(error.code)}</p>
      <ErrorRef error={error} />
      {error.retryable && (
        <button type="button" onClick={onRetry} className={cx(primaryCta, "mt-6 w-full sm:w-auto")}>
          Try again
        </button>
      )}
    </section>
  );
}

/** Status skeleton and three roadmap rows (plan §7 "Checking access"). */
export function Skeleton() {
  const bar = "rounded-md bg-sand motion-safe:animate-pulse";
  return (
    <div aria-busy="true" aria-live="polite">
      <span className="sr-only">Checking your account…</span>
      <div aria-hidden="true">
        <div className={cx(bar, "h-5 w-48")} />
        <div className={cx(bar, "mt-4 h-10 w-full max-w-[28rem]")} />
        <div className={cx(bar, "mt-8 h-12 w-full sm:w-72")} />
        <div className="mt-12 space-y-4">
          {[0, 1, 2].map((i) => (
            <div key={i} className="flex items-center gap-4">
              <div className={cx(bar, "size-6 rounded-full")} />
              <div className={cx(bar, "h-5 flex-1")} />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
