// Shown until the person opens the link we emailed at sign-up. Nothing else waits for it.
// TODO(copy): all wording.

import { useEffect, useState } from "react";
import { portalClient } from "@/lib/portal/supabase";
import { RESEND_SECONDS, sendConfirmLink } from "@/lib/portal/login";
import type { PortalError } from "@/lib/portal/errors";
import { InlineError, cx, textLink } from "@/components/portal/ui";

export default function ConfirmEmail({ email }: { email: string }) {
  const [wait, setWait] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<PortalError | null>(null);

  useEffect(() => {
    if (wait <= 0) return;
    const t = window.setTimeout(() => setWait(wait - 1), 1000);
    return () => window.clearTimeout(t);
  }, [wait]);

  async function send() {
    setBusy(true);
    const problem = await sendConfirmLink(portalClient()!, email);
    setError(problem);
    if (!problem) setWait(RESEND_SECONDS);
    setBusy(false);
  }

  return (
    <section aria-labelledby="confirm-title" className="mt-10 border-l-2 border-brand bg-card px-4 py-4 sm:px-5">
      <h2 id="confirm-title" className="font-heading font-bold text-ink">Confirm your email</h2>
      <p className="mt-1 max-w-[60ch] text-pretty text-ink-70">
        We sent a link to <span className="font-medium text-ink [overflow-wrap:anywhere]">{email}</span>. Open it when you have a minute. Anything you paid for with this email shows up here after that.
      </p>
      <button type="button" onClick={send} disabled={busy || wait > 0} className={cx(textLink, "mt-1 inline-flex min-h-11 cursor-pointer items-center disabled:cursor-default disabled:no-underline disabled:opacity-70")}>
        {busy ? "Sending…" : wait > 0 ? <span className="tabular-nums">Sent. Send again in {wait}s</span> : "Send it again"}
      </button>
      {error && <InlineError error={error} />}
    </section>
  );
}
