// Sending email through Resend (server-only). Plain fetch to the REST API, no SDK.
//
// Sender: hello@mail.redoakllc.tech (domain verified in Resend 2026-12-18; DKIM/SPF in Vercel DNS).
// Key: RESEND_API_KEY in Vercel env, a sending-only key scoped to mail.redoakllc.tech.
//
// Every send carries an Idempotency-Key. Resend keeps it for 24 hours, so a retried webhook
// (or our own retry below) never delivers the same email twice inside that window. The
// order's *_at column covers the rest.

import { requireSecrets } from "./env";
import { site } from "@/lib/site";

export const FROM = "Red Oak AI <hello@mail.redoakllc.tech>";
const API = "https://api.resend.com/emails";
const ATTEMPTS = 3;

export interface Email {
  to: string;
  subject: string;
  html: string;
  text: string;
  /** Stable per logical email, e.g. `welcome/<stripe_session_id>`. */
  idempotencyKey: string;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Send one email. Retries 429 and 5xx; throws on anything else, naming the status. Returns the Resend id. */
export async function sendEmail(email: Email, opts: { backoffMs?: number } = {}): Promise<string> {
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
        from: FROM,
        to: [email.to],
        reply_to: site.email,
        subject: email.subject,
        html: email.html,
        text: email.text,
      }),
    });
    if (res.ok) {
      const body = (await res.json()) as { id?: string };
      return body.id ?? "";
    }
    last = `${res.status} ${await res.text().catch(() => "")}`.trim();
    const retryable = res.status === 429 || res.status >= 500;
    if (!retryable || attempt === ATTEMPTS) break;
    await sleep(backoff * attempt);
  }
  throw new Error(`Resend send failed: ${last}`);
}
