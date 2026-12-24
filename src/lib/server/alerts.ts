// Things the owner has to know about a payment, each emailed exactly once.
//
// raiseAlert(key, …) stores the alert, then claim → send → stamp, the same rules as the order
// emails (fulfill.ts). The key makes a Stripe redelivery a no-op. If the send fails this throws,
// so Stripe retries; `reconcile` also re-sends anything left unsent.

import { db } from "./db";
import { ALERT_FROM, sendEmail } from "./email";
import { esc } from "./email-layout";
import { getOwnerAlertEmail, missingEmailConfig, paymentsEmailEnabled } from "./env";
import { logEvent } from "./problem";

const LEASE_MS = 5 * 60 * 1000;

const KINDS = {
  payment_exception: {
    subject: "Paid, but we can't tell what for",
    todo: "Open the session in Stripe, then record it: npm run payments -- resolve --session <id> --item <slug> --kind <full|founding|deposit|final|installment>",
  },
  pending_refund: { subject: "Refund with no matching order yet", todo: "Usually nothing: it applies itself when the order arrives. If this payment was never an order, ignore it." },
  partial_refund: { subject: "Partial refund recorded", todo: "Nothing. The order stays active; the ledger shows the net amount." },
  refund_subscription_active: { subject: "Refunded, but the subscription is still running", todo: "If you meant to end it, cancel the subscription in Stripe. Otherwise it renews next month." },
  dispute: { subject: "Card dispute opened", todo: "Answer it in Stripe before the deadline. No answer means an automatic loss plus a fee." },
  dispute_closed: { subject: "Card dispute closed", todo: "If it was lost, end the client's access and cancel any subscription in Stripe." },
  invoice_failed: { subject: "Monthly payment failed", todo: "Stripe retries on its own. If it keeps failing, ask the client to update their card." },
  invoice_action_required: { subject: "Monthly payment needs the client's approval", todo: "Their bank wants them to confirm. Stripe emails them a link if that setting is on; otherwise send the invoice link from Stripe." },
  subscription_canceling: { subject: "A client cancelled", todo: "They keep access until the date above. A good moment to check in." },
  subscription_ended: { subject: "A subscription ended", todo: "No more charges. Close out the client's sessions or service." },
  duplicate_payment: { subject: "A pay link was paid twice", todo: "Refund the second payment in Stripe." },
  welcome_undeliverable: { subject: "Welcome email couldn't be delivered", todo: "The buyer's email address was refused, probably a typo. Call or text them, and fix the address in Stripe so their receipts arrive." },
} as const;

export type AlertKind = keyof typeof KINDS;
export type AlertDetail = Record<string, string | number | null | undefined>;

interface AlertRow {
  key: string;
  kind: AlertKind;
  livemode: boolean;
  detail: AlertDetail;
  alerted_at: string | null;
}

export function alertEmail(row: Pick<AlertRow, "kind" | "livemode" | "detail">) {
  const k = KINDS[row.kind];
  const subject = `${k.subject}${row.livemode ? "" : " [TEST]"}`;
  const rows = Object.entries(row.detail).filter(([, v]) => v !== null && v !== undefined && v !== "");
  const text = [subject, "", ...rows.map(([a, b]) => `${a}: ${b}`), "", `To do: ${k.todo}`].join("\n");
  const html = `<!DOCTYPE html><html><body style="margin:0;padding:16px;background:#ffffff;font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:20px;color:#17161A">
<p style="margin:0 0 12px;font-size:16px;font-weight:bold">${esc(subject)}</p>
<table role="presentation" border="0" cellpadding="0" cellspacing="0">
${rows.map(([a, b]) => `<tr><td style="padding:4px 12px 4px 0;color:#55535B;vertical-align:top">${esc(a)}</td><td style="padding:4px 0;word-break:break-all">${esc(String(b))}</td></tr>`).join("\n")}
</table>
<p style="margin:16px 0 0"><strong>To do:</strong> ${esc(k.todo)}</p>
</body></html>`;
  return { subject, text, html };
}

/** Link to an object in the Stripe dashboard. */
export const stripeLink = (livemode: boolean, path: string) => `https://dashboard.stripe.com/${livemode ? "" : "test/"}${path}`;

export async function raiseAlert(key: string, kind: AlertKind, livemode: boolean, detail: AlertDetail): Promise<void> {
  const { error } = await db().from("payment_alerts").upsert({ key, kind, livemode, detail }, { onConflict: "key", ignoreDuplicates: true });
  if (error) throw new Error(`alert insert failed: ${error.message}`);
  await deliverAlert(key);
}

export async function deliverAlert(key: string): Promise<void> {
  const { data: row, error } = await db().from("payment_alerts").select("*").eq("key", key).single<AlertRow>();
  if (error || !row) throw new Error(`alert read failed: ${error?.message ?? "no row"}`);
  if (row.alerted_at) return;
  if (!paymentsEmailEnabled()) {
    logEvent("log", { code: "skipped_by_policy", step: row.kind, fix: "PAYMENTS_EMAIL_ENABLED=false; reconcile sends it later" });
    return;
  }
  const gone = missingEmailConfig();
  if (gone.length) throw new Error(`Missing environment variable(s): ${gone.join(", ")}`);

  const now = new Date();
  const cutoff = new Date(now.getTime() - LEASE_MS).toISOString();
  const claim = await db()
    .from("payment_alerts")
    .update({ started_at: now.toISOString() })
    .eq("key", key)
    .is("alerted_at", null)
    .or(`started_at.is.null,started_at.lt.${cutoff}`)
    .select("key");
  if (claim.error) throw new Error(`alert claim failed: ${claim.error.message}`);
  if (!claim.data?.length) throw new Error(`alert ${row.kind} is being sent by another delivery`);

  try {
    await sendEmail({ to: getOwnerAlertEmail()!, from: ALERT_FROM, ...alertEmail(row), idempotencyKey: `alert:${key}` });
  } catch (e) {
    await db().from("payment_alerts").update({ started_at: null }).eq("key", key);
    logEvent("error", { code: "ALERT_SEND_FAILED", step: row.kind, retryable: true, fix: String((e as Error).message).slice(0, 120) });
    throw e;
  }
  const stamped = await db().from("payment_alerts").update({ alerted_at: new Date().toISOString() }).eq("key", key);
  if (stamped.error) throw new Error(`alert stamp failed: ${stamped.error.message}`);
  logEvent("log", { code: "ALERT_SENT", step: row.kind });
}
