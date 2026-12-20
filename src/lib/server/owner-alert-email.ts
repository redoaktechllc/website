// The owner's alert for every recorded order (plan §6 "Delivery steps" → Owner alert). Internal,
// so it carries the buyer's details and the action the owner has to take. Plain and scannable.

import { offers } from "@/lib/offers";
import type { OrderRow } from "./db";
import { esc } from "./email-layout";
import { money, WELCOME_COPY_APPROVED } from "./welcome-email";

type AlertOrder = Pick<
  OrderRow,
  | "id"
  | "status"
  | "livemode"
  | "offer"
  | "price_kind"
  | "amount_total"
  | "currency"
  | "email"
  | "name"
  | "phone"
  | "stripe_payment_intent"
  | "stripe_session_id"
  | "gift_recipient_name"
  | "gift_recipient_email"
  | "gift_message"
>;

function nextAction(order: AlertOrder): string[] {
  if (order.status === "payment_failed") {
    return ["The payment failed. No access was granted. The buyer was sent a 'try again' email with the offer link."];
  }
  const offer = offers.find((o) => o.slug === order.offer);
  if (order.offer === "gift") {
    return [
      "Issue the printable gift certificate to the BUYER within 1 business day.",
      "Do not contact the recipient until the buyer asks you to release the gift.",
      ...(order.gift_recipient_email ? [] : ["The recipient email is missing: ask the buyer for it."]),
    ];
  }
  if (order.offer === "audit") return ["Confirm the Audit time with the buyer (90 minutes). No portal access comes with the Audit."];
  if (offer?.paidBooking) return [`The buyer was sent the booking link (${offer.paidBooking}). Check that session one gets booked.`];
  return ["There's no booking link for this offer yet: email the buyer within 1 business day to schedule."];
}

export function ownerAlertEmail(order: AlertOrder) {
  const offerName = offers.find((o) => o.slug === order.offer)?.name ?? order.offer;
  const amount = money(order.amount_total, order.currency);
  const failed = order.status === "payment_failed";
  const mode = order.livemode ? "" : " [TEST]";
  const subject = `${failed ? "Payment failed" : "New order"}: ${offerName} ${amount}${mode}`;
  const dash = `https://dashboard.stripe.com/${order.livemode ? "" : "test/"}${order.stripe_payment_intent ? `payments/${order.stripe_payment_intent}` : "payments"}`;
  const welcome = failed
    ? "Welcome email: not sent (payment failed)."
    : order.livemode && !WELCOME_COPY_APPROVED
      ? "Welcome email: HELD until the welcome copy is approved. Email the buyer yourself for now."
      : "Welcome email: sent automatically.";

  const rows: [string, string][] = [
    ["Offer", offerName],
    ["Amount", `${amount} (${order.price_kind} price)`],
    ["Buyer", order.name ?? "(no name)"],
    ["Email", order.email ?? "(missing)"],
    ["Phone", order.phone ?? "(none)"],
    ...(order.offer === "gift"
      ? ([
          ["Recipient", order.gift_recipient_name ?? "(missing)"],
          ["Recipient email", order.gift_recipient_email ?? "(missing)"],
          ["Gift note", order.gift_message ?? "(none)"],
        ] as [string, string][])
      : []),
    ["Order", order.id],
    ["Stripe", dash],
  ];
  const actions = [...nextAction(order), welcome];
  // TODO: a secure resend link arrives with /api/admin (#8a). Until then, resend by clearing the
  // step's stamp in Supabase and replaying the event from the Stripe dashboard (runbook).

  const text = [subject, "", ...rows.map(([k, v]) => `${k}: ${v}`), "", "To do:", ...actions.map((a) => `- ${a}`)].join("\n");
  const html = `<!DOCTYPE html><html><body style="margin:0;padding:16px;background:#ffffff;font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:20px;color:#17161A">
<p style="margin:0 0 12px;font-size:16px;font-weight:bold;color:${failed ? "#AF1420" : "#17161A"}">${esc(subject)}</p>
<table role="presentation" border="0" cellpadding="0" cellspacing="0" style="border-collapse:collapse">
${rows.map(([k, v]) => `<tr><td style="padding:4px 12px 4px 0;color:#55535B;vertical-align:top">${esc(k)}</td><td style="padding:4px 0;vertical-align:top;word-break:break-all">${k === "Stripe" ? `<a href="${esc(v)}">${esc(v)}</a>` : esc(v)}</td></tr>`).join("\n")}
</table>
<p style="margin:16px 0 4px;font-weight:bold">To do</p>
<ul style="margin:0;padding-left:20px">${actions.map((a) => `<li>${esc(a)}</li>`).join("")}</ul>
</body></html>`;
  return { subject, text, html };
}
