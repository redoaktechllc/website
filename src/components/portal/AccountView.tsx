// /portal/account (plan §7 "Account"), in this order: active service and next action,
// renewal or end dates with Manage billing, session balance note, order history, profile.
// TODO(copy): all wording.

import { useState } from "react";
import ConfirmEmail from "@/components/portal/ConfirmEmail";
import { usePortal, logout } from "@/components/portal/usePortal";
import { FocusHeading, InlineError, LoadFailure, Main, Skeleton, TopBar, cx, inputClass, primaryCta, secondaryCta, textLink } from "@/components/portal/ui";
import { actionView, fmtDate, fmtMoney, hasSessions, lifetimeOffer, offerName, ORDER_STATUS, planLabel, type Links } from "@/lib/portal/view";
import { cleanDisplayName, DISPLAY_NAME_MAX, saveDisplayName, type AccountDetails, type OrderRow } from "@/lib/portal/facts";
import type { PortalError } from "@/lib/portal/errors";
import type { PortalState } from "@/lib/portal/state";
import { portalClient } from "@/lib/portal/supabase";
import { site } from "@/lib/site";

export default function AccountView({ billingUrl = "" }: { billingUrl?: string }) {
  const { data, retry } = usePortal();
  return (
    <>
      <TopBar active="account" signedIn={data.kind !== "loading"} isOwner={data.kind === "ok" && data.account.isOwner} onLogout={logout} />
      <Main>
        {data.kind === "loading" && <Skeleton />}
        {data.kind === "error" && <LoadFailure error={data.error} onRetry={retry} />}
        {data.kind === "ok" && <Account state={data.state} account={data.account} links={{ billingUrl }} />}
      </Main>
    </>
  );
}

const section = "border-t border-line pt-8 mt-12";
const h2 = "font-heading text-h3 font-extrabold text-ink";

function Account({ state, account, links }: { state: PortalState; account: AccountDetails; links: Links }) {
  const action = actionView(state.primary, links, state.currentLevel ?? undefined);
  const sub = account.subscription;

  return (
    <>
      <FocusHeading>Account</FocusHeading>
      {!account.emailConfirmed && <ConfirmEmail email={account.email} />}

      {/* 1. Active service and next action */}
      <section aria-labelledby="service-title" className="mt-8">
        <h2 id="service-title" className="sr-only">
          Your service
        </h2>
        <p className="font-heading text-h3 font-extrabold text-ink">{planLabel(state.plan, lifetimeOffer(account.orders))}</p>
        <div className="mt-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:gap-6">
          {action.href ? (
            <a href={action.href} className={cx(primaryCta, "w-full sm:w-auto")} {...(action.external ? { target: "_blank", rel: "noopener" } : {})}>
              <span className="truncate">{action.label}</span>
            </a>
          ) : (
            <span className={cx(primaryCta, "w-full opacity-60 sm:w-auto")} aria-disabled="true">
              {action.label}
            </span>
          )}
          {hasSessions(state.plan) && action.href !== site.calLink && (
            <a href={site.calLink} target="_blank" rel="noopener" className={cx(textLink, "inline-flex min-h-11 items-center")}>
              Book a session
            </a>
          )}
        </div>
      </section>

      {/* 2. Renewal or end dates and Manage billing */}
      {sub && (
        <section aria-labelledby="billing-title" className={section}>
          <h2 id="billing-title" className={h2}>
            Billing
          </h2>
          <p className="mt-3 text-ink">
            {sub.status === "canceled" || sub.status === "unpaid" || sub.status === "incomplete_expired"
              ? sub.paid_through
                ? `Ended ${fmtDate(sub.paid_through)}`
                : "Ended"
              : sub.cancel_at_period_end && sub.current_period_end
                ? `Access until ${fmtDate(sub.current_period_end)}`
                : sub.current_period_end
                  ? `Renews ${fmtDate(sub.current_period_end)}`
                  : "Active"}
          </p>
          {links.billingUrl ? (
            <a href={links.billingUrl} target="_blank" rel="noopener" className={cx(secondaryCta, "mt-5 w-full sm:w-auto")}>
              Manage billing
            </a>
          ) : (
            // TODO(owner): set PUBLIC_STRIPE_CUSTOMER_PORTAL_URL (Stripe no-code customer portal login link).
            <p className="mt-3 text-[0.92rem] text-ink-70">
              To change or cancel, email <a href={`mailto:${site.email}`} className={textLink}>{site.email}</a>.
            </p>
          )}
        </section>
      )}

      {/* 3. Session balance (tracked by hand for now) */}
      {hasSessions(state.plan) && (
        <section aria-labelledby="sessions-title" className={section}>
          <h2 id="sessions-title" className={h2}>
            Sessions
          </h2>
          <p className="mt-3 text-pretty text-ink">
            <a href={`mailto:${site.email}?subject=${encodeURIComponent("My session balance")}`} className={textLink}>
              Ask Giancarlo for your session balance
            </a>
          </p>
        </section>
      )}

      {/* 4. Order history */}
      <section aria-labelledby="orders-title" className={section}>
        <h2 id="orders-title" className={h2}>
          Orders
        </h2>
        {account.orders.length === 0 ? (
          <p className="mt-3 text-ink-70">No orders yet. Purchases you make with {account.email} show up here.</p>
        ) : (
          <ul className="mt-4 divide-y divide-line border-t border-line">
            {account.orders.map((o) => (
              <OrderItem key={o.id} order={o} />
            ))}
          </ul>
        )}
      </section>

      {/* 5. Profile */}
      <Profile account={account} />

      <div className={section}>
        <button type="button" onClick={logout} className={cx(secondaryCta, "w-full sm:w-auto")}>
          Log out
        </button>
      </div>
    </>
  );
}

function OrderItem({ order: o }: { order: OrderRow }) {
  const gift =
    o.offer === "gift" && o.status === "paid"
      ? o.gift_released_at
        ? `Released to ${o.gift_recipient_name ?? "the recipient"}`
        : o.gift_invited_at
          ? "Invite pending"
          : o.gift_certificate_sent_at
            ? "Certificate sent"
            : null
      : null;
  return (
    <li className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-4">
      <div className="min-w-0">
        <p className="font-medium text-ink">{offerName(o.offer)}</p>
        <p className="text-[0.88rem] text-ink-70">
          {fmtDate(o.created_at)}
          {gift && ` · ${gift}`}
          {!o.livemode && " · Test"}
        </p>
      </div>
      <p className="text-right tabular-nums">
        <span className={cx(o.status === "refunded" && "line-through text-ink-70", "text-ink")}>{fmtMoney(o.amount_total, o.currency)}</span>
        <span className={cx("ml-2 text-[0.88rem]", o.status === "paid" ? "text-ink-70" : "font-medium text-brand-ink")}>{ORDER_STATUS[o.status]}</span>
      </p>
    </li>
  );
}

function Profile({ account }: { account: AccountDetails }) {
  const [name, setName] = useState(account.displayName ?? "");
  const [saved, setSaved] = useState(account.displayName ?? "");
  const [problem, setProblem] = useState<string | null>(null);
  const [error, setError] = useState<PortalError | null>(null);
  const [status, setStatus] = useState<"idle" | "saving" | "saved">("idle");

  async function onSubmit(e: { preventDefault(): void }) {
    e.preventDefault();
    const clean = cleanDisplayName(name);
    if ("error" in clean) {
      setProblem(clean.error);
      return;
    }
    const client = portalClient();
    if (!client) return;
    setProblem(null);
    setError(null);
    setStatus("saving");
    const err = await saveDisplayName(client, account.userId, clean.value);
    if (err) {
      setError(err);
      setStatus("idle");
    } else {
      setName(clean.value ?? "");
      setSaved(clean.value ?? "");
      setStatus("saved");
    }
  }

  const dirty = name.trim() !== saved;
  return (
    <section aria-labelledby="profile-title" className={section}>
      <h2 id="profile-title" className={h2}>
        Profile
      </h2>
      <form noValidate onSubmit={onSubmit} className="mt-5 max-w-[28rem]">
        <label htmlFor="display-name" className="block text-[0.95rem] font-medium text-ink">
          Your name
        </label>
        <input
          id="display-name"
          name="display_name"
          autoComplete="name"
          maxLength={DISPLAY_NAME_MAX + 20}
          value={name}
          aria-invalid={problem ? true : undefined}
          aria-describedby="display-name-help"
          onChange={(e) => {
            setName(e.target.value);
            setStatus("idle");
            setProblem(null);
          }}
          className={cx(inputClass, "mt-2")}
        />
        <p id="display-name-help" aria-live="polite" className={cx("mt-2 text-[0.88rem]", problem ? "text-brand-ink" : "text-ink-70")}>
          {problem ?? (status === "saved" ? "Saved." : `Up to ${DISPLAY_NAME_MAX} characters.`)}
        </p>
        <button type="submit" disabled={status === "saving" || !dirty} className={cx(secondaryCta, "mt-3 w-full sm:w-auto")}>
          {status === "saving" ? "Saving…" : "Save name"}
        </button>
        {error && <InlineError error={error} />}
      </form>

      <div className="mt-8 max-w-[28rem]">
        <p className="text-[0.95rem] font-medium text-ink" id="email-label">
          Email
        </p>
        <p className="mt-1 [overflow-wrap:anywhere] text-ink" aria-labelledby="email-label">
          {account.email}
        </p>
        <p className="mt-1 text-[0.88rem] text-ink-70">
          To change it, email <a href={`mailto:${site.email}`} className={textLink}>{site.email}</a>.
        </p>
      </div>
    </section>
  );
}
