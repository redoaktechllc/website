// A Clarity Call booking creates a free account (owner decision, 2026-12-20): Cal.com sends
// BOOKING_CREATED to /api/cal-webhook, and we email the booker a one-time sign-in link.
// No extra step in the booking funnel.
//
// Safety:
//   * Only BOOKING_CREATED for the configured event types counts. Everything else is ignored.
//   * PORTAL_SIGNUP_ENABLED must be "true", or nothing happens (logged skipped_by_policy).
//     Keep it off until the portal login ships (after the Astro 7 upgrade).
//   * Idempotent per booking uid: claim (5-minute lease) → issue link + send → stamp.
//     A retry after a stamp does nothing; a busy claim (another delivery is sending) throws.
//   * If issuing the link or sending fails, the lease is released at once and the owner is
//     alerted with the booker's email, because Cal.com may not redeliver. Any redelivery then
//     works straight away, and the owner can send the sign-in link by hand if none comes.
//   * Logs carry the booking uid and a step code, never the email or the link.

import { isEmail, type LoginLink } from "./accounts";
import { accountEmail } from "./account-email";
import type { Email } from "./email";
import { esc } from "./email-layout";

/** Cal.com event slugs that create a free account. The free Clarity Call (site.clarityCallLink). */
export const SIGNUP_EVENT_TYPES = new Set(["clarity-call"]);
export const LEASE_MS = 5 * 60_000;

export interface CalBooking {
  triggerEvent?: string;
  payload?: {
    uid?: string;
    type?: string;
    attendees?: { email?: string; name?: string }[];
  };
}

export interface BookingRow {
  cal_booking_uid: string;
  link_email_at: string | null;
  link_email_started_at: string | null;
}

export interface BookingDeps {
  enabled: boolean;
  now: () => Date;
  /** Insert the booking if new; return its row. */
  record(uid: string, email: string, eventType: string): Promise<BookingRow>;
  /** Take the send lease if the row is unstamped and no fresh lease exists. True when taken. */
  claim(uid: string, now: Date): Promise<boolean>;
  stamp(uid: string, userId: string, at: Date): Promise<void>;
  /** Drop the send lease of an unstamped row, so a redelivery or a manual resend can run. */
  release(uid: string): Promise<void>;
  issueLink(email: string): Promise<LoginLink>;
  send(email: Email): Promise<string>;
  /** Tell the owner this booker got no sign-in email. Best effort: a failure here is only logged. */
  alertOwner(failure: { uid: string; email: string; name: string | null; code: string }): Promise<void>;
}

export type BookingOutcome =
  | "ignored_event"
  | "ignored_event_type"
  | "skipped_by_policy"
  | "invalid_attendee"
  | "already_sent"
  | "sent";

export class RetryableError extends Error {}

const log = (uid: string, code: string) => console.log(JSON.stringify({ code, step: "booking_signup", booking: uid }));

export async function onCalBooking(event: CalBooking, deps: BookingDeps): Promise<BookingOutcome> {
  if (event.triggerEvent !== "BOOKING_CREATED") return "ignored_event";
  const p = event.payload ?? {};
  const uid = typeof p.uid === "string" && p.uid.length <= 128 ? p.uid : null;
  if (!uid) return "invalid_attendee";
  if (!p.type || !SIGNUP_EVENT_TYPES.has(p.type)) return "ignored_event_type";
  if (!deps.enabled) {
    log(uid, "SKIPPED_BY_POLICY");
    return "skipped_by_policy";
  }

  const attendee = p.attendees?.[0];
  const email = attendee?.email?.trim().toLowerCase();
  if (!isEmail(email)) {
    log(uid, "INVALID_ATTENDEE_EMAIL");
    return "invalid_attendee";
  }
  const name = attendee?.name?.slice(0, 80) ?? null;

  const row = await deps.record(uid, email, p.type);
  if (row.link_email_at) return "already_sent";

  const now = deps.now();
  if (!(await deps.claim(uid, now))) {
    log(uid, "SIGNUP_BUSY");
    throw new RetryableError("SIGNUP_BUSY");
  }

  let link: LoginLink;
  try {
    link = await deps.issueLink(email);
    const mail = accountEmail({ name, link: link.url, created: link.created });
    // Same key on every retry of this booking: Resend drops duplicates for 24 hours.
    await deps.send({ to: email, ...mail, idempotencyKey: `booking-signup/${uid}` });
  } catch (e) {
    const code = e instanceof RetryableError ? e.message.split(":")[0] : "SIGNUP_SEND_FAILED";
    log(uid, code);
    await deps.release(uid).catch(() => log(uid, "SIGNUP_RELEASE_FAILED"));
    await deps.alertOwner({ uid, email, name, code }).catch(() => log(uid, "SIGNUP_ALERT_FAILED"));
    throw new RetryableError(code);
  }
  // The email went out. If the stamp fails, the lease stays and Resend's key stops a duplicate.
  await deps.stamp(uid, link.userId, deps.now());
  log(uid, "SIGNUP_LINK_SENT");
  return "sent";
}

/** Owner alert when a Clarity Call booker got no sign-in email. Internal, so it names the booker. */
export function bookingSignupFailedEmail(f: { uid: string; email: string; name: string | null; code: string }) {
  const lines = [
    "A Clarity Call booker did not get their free-account sign-in email.",
    "",
    `Booker: ${f.name ?? "(no name)"}`,
    `Email: ${f.email}`,
    `Cal.com booking: ${f.uid}`,
    `Error: ${f.code}`,
    "",
    "What to do: if Cal.com redelivers the booking, the email goes out on its own.",
    "If you don't get a 'sent' log within an hour, send the link by hand: Supabase → Authentication → Users → find or invite this email → Send magic link.",
  ];
  const text = lines.join("\n");
  const html = `<pre style="font:14px/1.5 ui-monospace,Menlo,monospace;white-space:pre-wrap">${esc(text)}</pre>`;
  return { subject: `Sign-in email not sent: Clarity Call booking ${f.uid}`, text, html };
}
