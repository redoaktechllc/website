// Safety net: compare Stripe with our records for the last few days and finish anything a missed
// or failed webhook left undone (orders, emails, renewals, refunds, alerts). Every handler is
// idempotent, so running it twice changes nothing. Also how held or switched-off emails go out.

import { db } from "./db";
import { deliverAlert } from "./alerts";
import { liveMode } from "./env";
import { onChargeRefunded, onCheckoutSession } from "./fulfill";
import { onInvoicePaid } from "./subscriptions";
import { stripe } from "./stripe";

export interface ReconcileReport {
  days: number;
  checked: { sessions: number; invoices: number; refunds: number; alerts: number };
  /** Ids that still fail, with the reason. Empty = everything matches. */
  problems: { id: string; error: string }[];
}

const LIMIT = 500;

export async function reconcile(days = 7): Promise<ReconcileReport> {
  if (!Number.isInteger(days) || days < 1 || days > 90) throw new RangeError("days must be 1 to 90");
  const created = { gte: Math.floor(Date.now() / 1000) - days * 86_400 };
  const report: ReconcileReport = { days, checked: { sessions: 0, invoices: 0, refunds: 0, alerts: 0 }, problems: [] };
  const attempt = async (id: string, fn: () => Promise<unknown>) => {
    try {
      await fn();
    } catch (e) {
      report.problems.push({ id, error: String((e as Error).message).slice(0, 200) });
    }
  };
  const s = stripe();

  for (const x of await s.checkout.sessions.list({ created, status: "complete", limit: 100 }).autoPagingToArray({ limit: LIMIT })) {
    report.checked.sessions++;
    await attempt(x.id, () => onCheckoutSession(x, "reconcile"));
  }
  for (const x of await s.invoices.list({ created, status: "paid", limit: 100 }).autoPagingToArray({ limit: LIMIT })) {
    report.checked.invoices++;
    await attempt(x.id!, () => onInvoicePaid(x.id!));
  }
  // Refunds after sales, so every order is there to refund.
  const charges = new Set<string>();
  for (const x of await s.refunds.list({ created, limit: 100 }).autoPagingToArray({ limit: LIMIT })) {
    const id = typeof x.charge === "string" ? x.charge : x.charge?.id;
    if (id && x.status === "succeeded") charges.add(id);
  }
  for (const id of charges) {
    report.checked.refunds++;
    await attempt(id, async () => onChargeRefunded(await s.charges.retrieve(id)));
  }

  const { data, error } = await db().from("payment_alerts").select("key").is("alerted_at", null).eq("livemode", liveMode());
  if (error) throw new Error(`alerts read failed: ${error.message}`);
  for (const { key } of data ?? []) {
    report.checked.alerts++;
    await attempt(key, () => deliverAlert(key));
  }
  return report;
}
