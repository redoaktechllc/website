// POST /api/cal-webhook: Cal.com booking notices (subscribe to BOOKING_CREATED only).
//
// Signature: X-Cal-Signature-256 = hex HMAC-SHA256 of the raw body with the subscription's
// secret (CAL_WEBHOOK_SECRET). Checked before parsing; a bad or missing signature is 400.
// A 5xx lets Cal.com retry if it does, which is safe: src/lib/server/booking-signup.ts is
// idempotent. A failed send also releases its lease and alerts the owner, so no booker is lost
// silently if Cal.com doesn't redeliver.

import type { APIRoute } from "astro";
import { createHmac, timingSafeEqual } from "node:crypto";
import { getSecret } from "astro:env/server";
import { issueLoginLink } from "@/lib/server/accounts";
import { bookingSignupFailedEmail, onCalBooking, RetryableError, LEASE_MS, type BookingDeps, type BookingRow } from "@/lib/server/booking-signup";
import { db } from "@/lib/server/db";
import { ALERT_FROM, sendEmail } from "@/lib/server/email";
import { getOwnerAlertEmail, requireSecrets } from "@/lib/server/env";

export const prerender = false;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

export function validCalSignature(body: string, header: string | null, secret: string): boolean {
  if (!header || !/^[0-9a-f]{64}$/i.test(header)) return false;
  const want = createHmac("sha256", secret).update(body, "utf8").digest();
  return timingSafeEqual(want, Buffer.from(header, "hex"));
}

export function supabaseBookingDeps(): BookingDeps {
  const sb = db();
  return {
    enabled: getSecret("PORTAL_SIGNUP_ENABLED") === "true",
    now: () => new Date(),
    async record(uid, email, eventType) {
      const ins = await sb
        .from("booking_signups")
        .upsert({ cal_booking_uid: uid, email, event_type: eventType }, { onConflict: "cal_booking_uid", ignoreDuplicates: true });
      if (ins.error) throw new RetryableError(`BOOKING_RECORD_FAILED: ${ins.error.code}`);
      const got = await sb.from("booking_signups").select("cal_booking_uid, link_email_at, link_email_started_at").eq("cal_booking_uid", uid).single();
      if (got.error) throw new RetryableError(`BOOKING_READ_FAILED: ${got.error.code}`);
      return got.data as BookingRow;
    },
    async claim(uid, now) {
      const stale = new Date(now.getTime() - LEASE_MS).toISOString();
      const res = await sb
        .from("booking_signups")
        .update({ link_email_started_at: now.toISOString() })
        .eq("cal_booking_uid", uid)
        .is("link_email_at", null)
        .or(`link_email_started_at.is.null,link_email_started_at.lt.${stale}`)
        .select("cal_booking_uid");
      if (res.error) throw new RetryableError(`BOOKING_CLAIM_FAILED: ${res.error.code}`);
      return (res.data?.length ?? 0) === 1;
    },
    async stamp(uid, userId, at) {
      const res = await sb.from("booking_signups").update({ link_email_at: at.toISOString(), user_id: userId }).eq("cal_booking_uid", uid);
      if (res.error) throw new RetryableError(`BOOKING_STAMP_FAILED: ${res.error.code}`);
    },
    async release(uid) {
      const res = await sb.from("booking_signups").update({ link_email_started_at: null }).eq("cal_booking_uid", uid).is("link_email_at", null);
      if (res.error) throw new RetryableError(`BOOKING_RELEASE_FAILED: ${res.error.code}`);
    },
    issueLink: (email) => issueLoginLink(sb, email),
    send: (email) => sendEmail(email),
    async alertOwner(f) {
      const to = getOwnerAlertEmail();
      if (!to) throw new Error("OWNER_ALERT_EMAIL not set");
      // One alert per booking per failure code inside Resend's 24-hour idempotency window.
      await sendEmail({ to, from: ALERT_FROM, ...bookingSignupFailedEmail(f), idempotencyKey: `booking-signup-failed/${f.uid}/${f.code}` });
    },
  };
}

export const POST: APIRoute = async ({ request }) => {
  let secret: string;
  try {
    secret = requireSecrets(["CAL_WEBHOOK_SECRET"]).CAL_WEBHOOK_SECRET;
  } catch (e) {
    console.error(JSON.stringify({ code: "CAL_NOT_CONFIGURED", fix: (e as Error).message }));
    return json({ error: "not configured" }, 500);
  }

  const body = await request.text();
  if (body.length > 256_000) return json({ error: "too large" }, 413);
  if (!validCalSignature(body, request.headers.get("x-cal-signature-256"), secret)) return json({ error: "bad signature" }, 400);

  let event: unknown;
  try {
    event = JSON.parse(body);
  } catch {
    return json({ error: "bad json" }, 400);
  }

  try {
    const outcome = await onCalBooking(event as Parameters<typeof onCalBooking>[0], supabaseBookingDeps());
    return json({ ok: true, outcome });
  } catch (e) {
    const code = e instanceof RetryableError ? e.message.split(":")[0] : "SIGNUP_FAILED";
    console.error(JSON.stringify({ code, step: "booking_signup", retryable: true }));
    return json({ error: code }, 500);
  }
};
