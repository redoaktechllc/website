// Clarity Call booking → free account sign-in email (D24). Offline: in-memory deps.
import { createHmac } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { bookingSignupFailedEmail, onCalBooking, RetryableError, LEASE_MS, type BookingDeps, type BookingRow, type CalBooking } from "@/lib/server/booking-signup";
import { validCalSignature } from "@/pages/api/cal-webhook";

const booking = (over: Partial<NonNullable<CalBooking["payload"]>> = {}, trigger = "BOOKING_CREATED"): CalBooking => ({
  triggerEvent: trigger,
  payload: { uid: "bk_1", type: "clarity-call", attendees: [{ email: "Ana@Example.com", name: "Ana Diaz" }], ...over },
});

function memDeps(over: Partial<BookingDeps> = {}) {
  const rows = new Map<string, BookingRow & { email: string; user_id?: string }>();
  let clock = new Date("2027-01-10T12:00:00Z");
  const sent: { to: string; subject: string; idempotencyKey: string; text: string }[] = [];
  const alerts: { uid: string; email: string; name: string | null; code: string }[] = [];
  const deps: BookingDeps = {
    enabled: true,
    now: () => clock,
    async record(uid, email) {
      if (!rows.has(uid)) rows.set(uid, { cal_booking_uid: uid, email, link_email_at: null, link_email_started_at: null });
      return { ...rows.get(uid)! };
    },
    async claim(uid, now) {
      const r = rows.get(uid)!;
      const fresh = r.link_email_started_at && now.getTime() - new Date(r.link_email_started_at).getTime() < LEASE_MS;
      if (r.link_email_at || fresh) return false;
      r.link_email_started_at = now.toISOString();
      return true;
    },
    async stamp(uid, userId, at) {
      Object.assign(rows.get(uid)!, { link_email_at: at.toISOString(), user_id: userId });
    },
    async release(uid) {
      const r = rows.get(uid)!;
      if (!r.link_email_at) r.link_email_started_at = null;
    },
    alertOwner: vi.fn(async (f) => {
      alerts.push(f);
    }),
    issueLink: vi.fn(async () => ({ url: "https://www.redoakllc.tech/portal/auth/callback?token_hash=h&type=invite", userId: "u1", created: true })),
    send: vi.fn(async (e) => {
      sent.push(e);
      return "re_1";
    }),
    ...over,
  };
  return { deps, rows, sent, alerts, tick: (ms: number) => (clock = new Date(clock.getTime() + ms)) };
}

describe("onCalBooking", () => {
  it("creates the account link and sends one branded email per booking", async () => {
    const m = memDeps();
    expect(await onCalBooking(booking(), m.deps)).toBe("sent");
    expect(m.deps.issueLink).toHaveBeenCalledWith("ana@example.com");
    expect(m.sent).toHaveLength(1);
    expect(m.sent[0]).toMatchObject({ to: "ana@example.com", idempotencyKey: "booking-signup/bk_1" });
    expect(m.sent[0].text).toContain("Hi Ana,");
    expect(m.sent[0].text).toContain("token_hash=h");
    expect(m.rows.get("bk_1")).toMatchObject({ user_id: "u1" });
    // Cal.com redelivers: nothing happens twice.
    expect(await onCalBooking(booking(), m.deps)).toBe("already_sent");
    expect(m.sent).toHaveLength(1);
  });

  it("does nothing while PORTAL_SIGNUP_ENABLED is off", async () => {
    const m = memDeps({ enabled: false });
    expect(await onCalBooking(booking(), m.deps)).toBe("skipped_by_policy");
    expect(m.sent).toHaveLength(0);
    expect(m.rows.size).toBe(0);
  });

  it("ignores other events and other event types", async () => {
    const m = memDeps();
    expect(await onCalBooking(booking({}, "BOOKING_CANCELLED"), m.deps)).toBe("ignored_event");
    expect(await onCalBooking(booking({ type: "ai-coaching-session" }), m.deps)).toBe("ignored_event_type");
    expect(m.sent).toHaveLength(0);
  });

  it("rejects missing or invalid attendee emails without retrying", async () => {
    const m = memDeps();
    expect(await onCalBooking(booking({ attendees: [] }), m.deps)).toBe("invalid_attendee");
    expect(await onCalBooking(booking({ attendees: [{ email: "not-an-email" }] }), m.deps)).toBe("invalid_attendee");
    expect(await onCalBooking(booking({ uid: undefined }), m.deps)).toBe("invalid_attendee");
  });

  it("asks for a retry while another delivery is mid-send, then recovers after the lease expires", async () => {
    const m = memDeps();
    await m.deps.record("bk_1", "ana@example.com", "clarity-call");
    expect(await m.deps.claim("bk_1", m.deps.now())).toBe(true); // another delivery holds it
    await expect(onCalBooking(booking(), m.deps)).rejects.toBeInstanceOf(RetryableError);
    expect(m.sent).toHaveLength(0);
    m.tick(LEASE_MS + 1);
    expect(await onCalBooking(booking(), m.deps)).toBe("sent");
  });

  it("releases the lease and alerts the owner when the send fails, so a redelivery works at once", async () => {
    const m = memDeps({ send: vi.fn(async () => { throw new Error("Resend send failed: 503"); }) });
    await expect(onCalBooking(booking(), m.deps)).rejects.toBeInstanceOf(RetryableError);
    expect(m.rows.get("bk_1")).toMatchObject({ link_email_at: null, link_email_started_at: null });
    expect(m.alerts).toEqual([{ uid: "bk_1", email: "ana@example.com", name: "Ana Diaz", code: "SIGNUP_SEND_FAILED" }]);
    // No 5-minute wait: an immediate redelivery sends.
    m.deps.send = vi.fn(async () => "re_2");
    expect(await onCalBooking(booking(), m.deps)).toBe("sent");
  });

  it("releases and alerts when issuing the link fails, and still throws if the alert fails", async () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    const m = memDeps({
      issueLink: vi.fn(async () => { throw new RetryableError("LINK_FAILED: 500"); }),
      alertOwner: vi.fn(async () => { throw new Error("no owner email"); }),
    });
    await expect(onCalBooking(booking(), m.deps)).rejects.toThrow("LINK_FAILED");
    expect(m.rows.get("bk_1")?.link_email_started_at).toBeNull();
    expect(m.sent).toHaveLength(0);
    expect(log.mock.calls.flat().join(" ")).toContain("SIGNUP_ALERT_FAILED");
  });

  it("writes an owner alert naming the booker and the manual fix", () => {
    const mail = bookingSignupFailedEmail({ uid: "bk_9", email: "ana@example.com", name: "<Ana>", code: "SIGNUP_SEND_FAILED" });
    expect(mail.subject).toContain("bk_9");
    expect(mail.text).toContain("ana@example.com");
    expect(mail.text).toContain("Send magic link");
    expect(mail.html).toContain("&lt;Ana&gt;");
  });

  it("never logs the email or the link", async () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    const m = memDeps();
    await onCalBooking(booking(), m.deps);
    const out = log.mock.calls.flat().join(" ");
    expect(out).not.toMatch(/ana@example\.com|token_hash/i);
  });
});

describe("validCalSignature", () => {
  const body = JSON.stringify(booking());
  const sig = createHmac("sha256", "whsec").update(body).digest("hex");
  it("accepts the HMAC-SHA256 hex of the raw body", () => expect(validCalSignature(body, sig, "whsec")).toBe(true));
  it("rejects a wrong secret, a changed body, a missing or malformed header", () => {
    expect(validCalSignature(body, sig, "other")).toBe(false);
    expect(validCalSignature(body + " ", sig, "whsec")).toBe(false);
    expect(validCalSignature(body, null, "whsec")).toBe(false);
    expect(validCalSignature(body, "no-secret-provided", "whsec")).toBe(false);
  });
});
