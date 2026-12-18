// The welcome email sent after a paid checkout (Delivery Standards → Onboarding).
//
// TODO(copy): placeholder text. Delivery Standards asks for "what to expect, how to join,
// what to bring"; that copy is not approved yet (09 Agent Inbox). Until it is, fulfill.ts
// sends this only for test-mode orders (WELCOME_COPY_APPROVED below).

import { offers } from "@/lib/offers";
import { site } from "@/lib/site";
import type { OrderRow } from "./db";

/** Flip to true once the owner approves the welcome email copy. Gates live-mode sends. */
export const WELCOME_COPY_APPROVED = false;

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

const money = (cents: number, currency: string) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: currency.toUpperCase() }).format(cents / 100);

export function welcomeEmail(order: Pick<OrderRow, "offer" | "name" | "amount_total" | "currency">) {
  const offerName = offers.find((o) => o.slug === order.offer)?.name ?? "your Red Oak program";
  const first = order.name?.trim().split(/\s+/)[0] || "there";
  const paid = money(order.amount_total, order.currency);

  const subject = `You're in: ${offerName}`;
  const lines = [
    `Hi ${first},`,
    `Thanks for buying ${offerName} (${paid}). Your payment went through.`,
    // TODO(copy): what to expect, how to join, what to bring.
    `Next, we'll get your sessions booked.`,
    `Questions? Reply to this email or call ${site.phoneDisplay}.`,
    `Red Oak AI`,
  ];

  const text = lines.join("\n\n");
  const html = `<!DOCTYPE html><html><body style="margin:0;padding:24px;background:#F7F6F4;font-family:Inter,Arial,sans-serif;color:#17161A;font-size:16px;line-height:1.5">
<div style="max-width:560px;margin:0 auto;background:#ffffff;padding:32px;border-top:4px solid #D81E2C">
${lines.map((l) => `<p style="margin:0 0 16px">${esc(l)}</p>`).join("\n")}
</div></body></html>`;

  return { subject, text, html };
}
