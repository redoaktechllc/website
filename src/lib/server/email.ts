// Sending email through Resend (server-only). Plain fetch to the REST API, no SDK.
//
// Sender: hello@mail.redoakllc.tech (domain verified in Resend 2026-12-18; DKIM/SPF in Vercel DNS).
// Key: RESEND_API_KEY in Vercel env, a sending-only key scoped to mail.redoakllc.tech.
//
// Every send carries an Idempotency-Key ("<orders.id>:<step>" for payment emails). Resend keeps
// it for 24 hours, so a retried webhook (or our own retry below) never delivers the same email
// twice inside that window. The order's *_at stamp covers the rest.

import { requireSecrets } from "./env";
import { site } from "@/lib/site";

/** Buyer-facing sender (plan §6: the welcome comes from "Giancarlo at Red Oak"). */
export const FROM = "Giancarlo at Red Oak <hello@mail.redoakllc.tech>";
/** Sender for internal alerts to the owner. */
export const ALERT_FROM = "Red Oak payments <hello@mail.redoakllc.tech>";
const API = "https://api.resend.com/emails";
const ATTEMPTS = 3;
/** Per-request limit (plan §6: six seconds per external call). */
const TIMEOUT_MS = 6_000;

export interface Email {
  to: string;
  subject: string;
  html: string;
  text: string;
  /** Stable per logical email, e.g. `<orders.id>:welcome`. */
  idempotencyKey: string;
  from?: string;
  replyTo?: string;
}

/** Resend refused this email for good (a malformed or blocked address). Retrying can't help. */
export class EmailRejected extends Error {}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Send one email. Retries 429 and 5xx; throws on anything else, naming the status. Returns the Resend id. */
export async function sendEmail(email: Email, opts: { backoffMs?: number; timeoutMs?: number } = {}): Promise<string> {
  const { RESEND_API_KEY } = requireSecrets(["RESEND_API_KEY"]);
  const backoff = opts.backoffMs ?? 500;
  let last = "";
  for (let attempt = 1; attempt <= ATTEMPTS; attempt++) {
    const res = await fetch(API, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${RESEND_API_KEY}`,
        "Content-Type": "application/json",
        "Idempotency-Key": email.idempotencyKey,
      },
      body: JSON.stringify({
        from: email.from ?? FROM,
        to: [email.to],
        reply_to: email.replyTo ?? site.email,
        subject: email.subject,
        html: email.html,
        text: email.text,
      }),
      signal: AbortSignal.timeout(opts.timeoutMs ?? TIMEOUT_MS),
    });
    if (res.ok) {
      const body = (await res.json()) as { id?: string };
      return body.id ?? "";
    }
    // Status and Resend's error name only: the message text can echo the recipient address.
    const name = await res
      .json()
      .then((b: { name?: string }) => b?.name ?? "")
      .catch(() => "");
    last = `${res.status}${name ? ` ${name}` : ""}`;
    if (res.status === 422) throw new EmailRejected(`Resend send failed: ${last}`);
    const retryable = res.status === 429 || res.status >= 500;
    if (!retryable || attempt === ATTEMPTS) break;
    await sleep(backoff * attempt);
  }
  throw new Error(`Resend send failed: ${last}`);
}
