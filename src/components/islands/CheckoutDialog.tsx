// Stripe Embedded Checkout in a dialog on our own page (owner, 2026-12-20: buyers never leave
// redoakllc.tech to pay). Card details are typed into Stripe's iframe, never into our page.
//
// Progressive enhancement over BuyButton's plain form:
//   - Not hydrated yet, JavaScript off, or Stripe.js can't load → the form posts as usual and
//     /api/checkout 303-redirects to Stripe-hosted Checkout.
//   - Hydrated → the submit opens this dialog, asks /api/checkout (ui=embedded) for a client
//     secret, loads Stripe.js (only now, never on page load) and mounts the checkout.
// Once paid, Stripe sends the page to /checkout/success?session_id=… (the session's return_url).
import { useCallback, useEffect, useRef, useState } from "react";
import type { StripeEmbeddedCheckout } from "@stripe/stripe-js";
import { buttonVariants } from "@/components/ui/button";

interface Props {
  /** id of the BuyButton form this dialog takes over. */
  formId: string;
  publishableKey: string;
  offerName: string;
}

type View = { kind: "idle" } | { kind: "loading" } | { kind: "ready" } | { kind: "error"; message: string; ref?: string; refresh?: boolean };

/** A problem answer from /api/checkout (shown to the buyer) vs. anything else (fall back to hosted). */
class CheckoutProblem extends Error {
  constructor(
    message: string,
    readonly code: string,
    readonly ref?: string,
  ) {
    super(message);
  }
}

async function fetchClientSecret(form: HTMLFormElement): Promise<string> {
  const body = new FormData(form);
  body.set("ui", "embedded");
  const res = await fetch(form.action, { method: "POST", body, headers: { accept: "application/json" }, credentials: "same-origin" });
  const data = (await res.json().catch(() => ({}))) as { clientSecret?: string; title?: string; code?: string; ref?: string };
  if (res.ok && data.clientSecret) return data.clientSecret;
  if (data.code) throw new CheckoutProblem(data.title ?? "We couldn't start checkout. Nothing was charged.", data.code, data.ref);
  throw new Error(`checkout answered ${res.status}`);
}

export default function CheckoutDialog({ formId, publishableKey, offerName }: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const mountRef = useRef<HTMLDivElement>(null);
  const checkoutRef = useRef<StripeEmbeddedCheckout | null>(null);
  const openerRef = useRef<HTMLElement | null>(null);
  // Bumped on every open and every close. A load that finishes after the buyer closed the dialog
  // (or closed and reopened it) sees a different number and does nothing: no mount, no redirect.
  const attemptRef = useRef(0);
  const [view, setView] = useState<View>({ kind: "idle" });
  const titleId = `${formId}-title`;

  const teardown = useCallback(() => {
    checkoutRef.current?.destroy();
    checkoutRef.current = null;
  }, []);

  const close = useCallback(() => {
    attemptRef.current++;
    teardown();
    const d = dialogRef.current;
    if (d?.open) d.close();
    document.documentElement.classList.remove("overflow-hidden");
    setView({ kind: "idle" });
    openerRef.current?.focus();
  }, [teardown]);

  useEffect(() => {
    const form = document.getElementById(formId) as HTMLFormElement | null;
    if (!form) return;

    async function onSubmit(e: SubmitEvent) {
      const f = e.currentTarget as HTMLFormElement;
      e.preventDefault();
      if (checkoutRef.current) return; // already open
      const attempt = ++attemptRef.current;
      const current = () => attempt === attemptRef.current && !!dialogRef.current?.open;
      openerRef.current = (e.submitter as HTMLElement | null) ?? f.querySelector("button");
      document.documentElement.classList.add("overflow-hidden");
      dialogRef.current?.showModal();
      setView({ kind: "loading" });
      try {
        // Stripe allows one Embedded Checkout per page. The dialog is modal and close() destroys
        // the instance, so a page with two buy buttons never has two.
        const [clientSecret, { loadStripe }] = await Promise.all([fetchClientSecret(f), import("@stripe/stripe-js")]);
        const stripe = await loadStripe(publishableKey);
        if (!stripe) throw new Error("Stripe.js did not load");
        if (!current()) return; // closed while loading
        const checkout = await stripe.createEmbeddedCheckoutPage({ clientSecret });
        if (!current()) {
          checkout.destroy(); // closed while Stripe was building it
          return;
        }
        checkoutRef.current = checkout;
        checkout.mount(mountRef.current!);
        setView({ kind: "ready" });
      } catch (err) {
        // The buyer closed the dialog while it loaded: they changed their mind, so never send
        // them to Stripe and never reopen an error.
        if (!current()) return;
        if (err instanceof CheckoutProblem) {
          setView({ kind: "error", message: err.message, ref: err.ref, refresh: err.code === "checkout_price_changed" });
          return;
        }
        // Network trouble, a blocker or Stripe.js failing: use Stripe-hosted Checkout instead.
        teardown();
        dialogRef.current?.close();
        document.documentElement.classList.remove("overflow-hidden");
        HTMLFormElement.prototype.submit.call(f);
      }
    }

    form.addEventListener("submit", onSubmit);
    return () => form.removeEventListener("submit", onSubmit);
  }, [formId, publishableKey, teardown]);

  // Escape fires "cancel" on a modal dialog; close it our way so Stripe's instance is destroyed.
  useEffect(() => {
    const d = dialogRef.current;
    if (!d) return;
    const onCancel = (e: Event) => {
      e.preventDefault();
      close();
    };
    d.addEventListener("cancel", onCancel);
    return () => d.removeEventListener("cancel", onCancel);
  }, [close]);

  useEffect(() => teardown, [teardown]);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      className="m-0 h-dvh max-h-none w-full max-w-none overflow-y-auto bg-paper p-0 text-ink backdrop:bg-char/70 md:m-auto md:h-auto md:max-h-[calc(100dvh-55px)] md:max-w-[560px] md:rounded-[13px] md:shadow-soft"
    >
      <div className="sticky top-0 z-10 flex min-h-[55px] items-center justify-between gap-[13px] border-b border-line bg-paper px-[21px]">
        <p id={titleId} className="font-heading text-[1.0625rem] font-bold leading-tight">
          {offerName}
          <span className="block text-[0.8125rem] font-normal text-ink-70">Secure checkout by Stripe</span>
        </p>
        <button
          type="button"
          onClick={close}
          className="inline-flex size-11 shrink-0 items-center justify-center rounded-lg text-ink outline-none hover:bg-sand focus-visible:ring-3 focus-visible:ring-ring/50"
          aria-label="Close checkout"
        >
          <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
      </div>

      <div className="px-[13px] py-[21px] md:px-[21px]">
        <p aria-live="polite" className="sr-only">
          {view.kind === "loading" ? "Loading secure checkout" : view.kind === "ready" ? "Checkout ready" : ""}
        </p>
        {view.kind === "loading" && <p className="py-[55px] text-center text-[0.9375rem] text-ink-70">Loading secure checkout…</p>}
        {view.kind === "error" && (
          <div role="alert" className="py-[34px] text-center">
            <p className="text-[1.0625rem] leading-[1.5] text-pretty">{view.message}</p>
            {view.ref && <p className="mt-[8px] text-sm text-ink-70">Error ref {view.ref}</p>}
            <button
              type="button"
              onClick={view.refresh ? () => location.reload() : close}
              className={buttonVariants({ variant: "default", size: "xl" }) + " mt-[21px] w-full md:w-auto"}
            >
              {view.refresh ? "Refresh the page" : "Close"}
            </button>
          </div>
        )}
        {/* Stripe mounts its iframe here. */}
        <div ref={mountRef} />
      </div>
    </dialog>
  );
}
