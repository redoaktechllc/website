// Payment delivery: /api/stripe-webhook → fulfill.ts → email.ts (Resend).
// Welcome + owner alert after a paid checkout, "payment didn't go through" + owner alert after an
// async failure; claim → send → stamp, replays, leases, the email off switch and missing config.
// Stand-ins: Supabase (in-memory), env vars (test stub), fetch (records Resend calls). No network.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setSecrets } from "../support/astro-env";
import { createFakeDb } from "../support/fake-db";
import { site } from "@/lib/site";
import { WEBHOOK_SECRET, checkoutSession, event, signedRequest } from "../support/stripe-fixtures";

let fake = createFakeDb();
vi.mock("@/lib/server/db", () => ({ db: () => fake.client }));

const { POST } = await import("@/pages/api/stripe-webhook");
const { sendEmail } = await import("@/lib/server/email");
const { welcomeEmail, paymentFailedEmail } = await import("@/lib/server/welcome-email");
const { ownerAlertEmail } = await import("@/lib/server/owner-alert-email");

const call = async (req: Request) => {
  const res = await (POST as (ctx: { request: Request }) => Promise<Response>)({ request: req });
  return { status: res.status, body: await res.json() };
};

type Sent = { headers: Record<string, string>; body: Record<string, any> };
let sent: Sent[] = [];
let replies: Array<() => Response | Promise<Response>> = [];
const ok = () => new Response(JSON.stringify({ id: "email_test_1" }), { status: 200 });

const SECRETS = {
  STRIPE_SECRET_KEY: "sk_test_fixture_key_not_real",
  STRIPE_WEBHOOK_SECRET: WEBHOOK_SECRET,
  RESEND_API_KEY: "re_test_fixture_not_real",
  OWNER_ALERT_EMAIL: "owner@example.com",
};
const to = (addr: string) => sent.filter((s) => s.body.to[0] === addr);
const buyerMail = () => to("buyer@example.com");
const ownerMail = () => to("owner@example.com");
const expired = () => new Date(Date.now() - 6 * 60 * 1000).toISOString();

beforeEach(() => {
  fake = createFakeDb();
  sent = [];
  replies = [];
  setSecrets(SECRETS);
  vi.stubGlobal("fetch", async (_url: string, init: RequestInit) => {
    sent.push({ headers: init.headers as Record<string, string>, body: JSON.parse(init.body as string) });
    return (replies.shift() ?? ok)();
  });
  vi.spyOn(console, "log").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => vi.unstubAllGlobals());

describe("paid checkout", () => {
  // protects: a paid buyer gets one branded welcome; the owner gets one alert (acceptance #11)
  it("sends one welcome and one owner alert, and stamps both", async () => {
    const s = checkoutSession();
    const res = await call(signedRequest(event("checkout.session.completed", s)));
    expect(res.status).toBe(200);
    expect(buyerMail()).toHaveLength(1);
    expect(ownerMail()).toHaveLength(1);
    const order = fake.orders[0];
    expect(buyerMail()[0].body).toMatchObject({
      from: "Giancarlo at Red Oak <hello@mail.redoakllc.tech>",
      reply_to: site.email,
      subject: "Welcome to your AI Jumpstart",
    });
    expect(buyerMail()[0].headers["Idempotency-Key"]).toBe(`${order.id}:welcome`);
    expect(ownerMail()[0].headers["Idempotency-Key"]).toBe(`${order.id}:owner_alert`);
    expect(ownerMail()[0].body.subject).toBe("New order: AI Jumpstart $497.00 [TEST]");
    expect(order.welcome_email_at).toBeTruthy();
    expect(order.owner_alerted_at).toBeTruthy();
  });

  // protects: Stripe's redelivery never emails twice (acceptance #12)
  it("sends nothing more on a replay, or when completed + async_succeeded both arrive", async () => {
    const s = checkoutSession();
    const evt = event("checkout.session.completed", s);
    await call(signedRequest(evt));
    await call(signedRequest(evt));
    await call(signedRequest(event("checkout.session.async_payment_succeeded", s)));
    expect(sent).toHaveLength(2);
    expect(fake.orders).toHaveLength(1);
  });

  // protects: two deliveries racing can't both send (acceptance #12, #13)
  it("concurrent deliveries: each email goes out once; the loser answers 500 and its retry is a no-op", async () => {
    const evt = event("checkout.session.completed", checkoutSession());
    const results = await Promise.all([call(signedRequest(evt)), call(signedRequest(evt))]);
    expect(results.map((r) => r.status)).toContain(200);
    expect(buyerMail()).toHaveLength(1);
    expect(ownerMail()).toHaveLength(1);
    const retry = await call(signedRequest(evt));
    expect(retry.status).toBe(200);
    expect(sent).toHaveLength(2);
  });

  // protects: a fresh lease blocks, an abandoned one (older than 5 min) is taken over (acceptance #13)
  it("busy lease returns 500; an expired lease is reclaimed and sent", async () => {
    const evt = event("checkout.session.completed", checkoutSession());
    setSecrets({ ...SECRETS, PAYMENTS_EMAIL_ENABLED: "false" });
    await call(signedRequest(evt)); // records the order, sends nothing
    setSecrets(SECRETS);
    const o = fake.orders[0];
    o.welcome_email_started_at = new Date().toISOString();
    const busy = await call(signedRequest(evt));
    expect(busy.status).toBe(500);
    expect(buyerMail()).toHaveLength(0);
    expect(ownerMail()).toHaveLength(1); // the independent step still went out

    o.welcome_email_started_at = expired();
    const recovered = await call(signedRequest(evt));
    expect(recovered.status).toBe(200);
    expect(buyerMail()).toHaveLength(1);
    expect(o.welcome_email_at).toBeTruthy();
  });

  // protects: a Resend failure makes Stripe retry; the other step is kept (acceptance #14)
  it("Resend rejects the welcome: 500, alert stays stamped, retry sends only the welcome", async () => {
    const evt = event("checkout.session.completed", checkoutSession());
    vi.stubGlobal("fetch", async (_u: string, init: RequestInit) => {
      const body = JSON.parse(init.body as string);
      sent.push({ headers: init.headers as Record<string, string>, body });
      const firstWelcome = body.to[0] === "buyer@example.com" && buyerMail().length === 1;
      return firstWelcome ? new Response(JSON.stringify({ name: "invalid_api_key" }), { status: 403 }) : ok();
    });
    const first = await call(signedRequest(evt));
    expect(first.status).toBe(500);
    const o = fake.orders[0];
    expect(o.welcome_email_at).toBeNull();
    expect(o.welcome_email_started_at).toBeNull(); // lease released for an immediate retry
    expect(o.owner_alerted_at).toBeTruthy();
    const retry = await call(signedRequest(evt));
    expect(retry.status).toBe(200);
    expect(buyerMail()).toHaveLength(2);
    expect(ownerMail()).toHaveLength(1);
    expect(new Set(buyerMail().map((x) => x.headers["Idempotency-Key"])).size).toBe(1);
  });

  // protects: sent, but the stamp write failed → the recovery reuses the same idempotency key (acceptance #14)
  it("post-send stamp failure: 500, busy until the lease expires, then recovers with the same key", async () => {
    const evt = event("checkout.session.completed", checkoutSession());
    fake.failNextUpdate("welcome_email_at");
    expect((await call(signedRequest(evt))).status).toBe(500);
    const o = fake.orders[0];
    expect(o.welcome_email_at).toBeNull();
    expect((await call(signedRequest(evt))).status).toBe(500);
    o.welcome_email_started_at = expired();
    expect((await call(signedRequest(evt))).status).toBe(200);
    expect(buyerMail().map((x) => x.headers["Idempotency-Key"])).toEqual([`${o.id}:welcome`, `${o.id}:welcome`]); // Resend dedupes the 2nd
    expect(o.welcome_email_at).toBeTruthy();
  });

  // protects: a provider timeout is retried later, not lost
  it("a Resend timeout answers 500 and the retry delivers", async () => {
    const evt = event("checkout.session.completed", checkoutSession());
    let first = true;
    vi.stubGlobal("fetch", async (_u: string, init: RequestInit) => {
      const body = JSON.parse(init.body as string);
      if (first && body.to[0] === "buyer@example.com") {
        first = false;
        throw new DOMException("The operation was aborted due to timeout", "TimeoutError");
      }
      sent.push({ headers: init.headers as Record<string, string>, body });
      return ok();
    });
    expect((await call(signedRequest(evt))).status).toBe(500);
    expect((await call(signedRequest(evt))).status).toBe(200);
    expect(buyerMail()).toHaveLength(1);
    expect(ownerMail()).toHaveLength(1);
  });

  // protects: real buyers get their booking link now that the copy is approved (2026-12-24)
  it("live order: welcome and owner alert both sent", async () => {
    const res = await call(signedRequest(event("checkout.session.completed", checkoutSession({ livemode: true }))));
    expect(res.status).toBe(200);
    expect(buyerMail()).toHaveLength(1);
    expect(ownerMail()).toHaveLength(1);
    expect(ownerMail()[0].body.text).not.toContain("HELD");
    expect(fake.orders[0].welcome_email_at).not.toBeNull();
  });

  it("a 100%-off order is recorded at $0 with both emails", async () => {
    const free = checkoutSession({ livemode: true, payment_status: "no_payment_required", amount_total: 0, payment_intent: null, metadata: { site: "redoakllc.tech", offer: "coaching-session", price_kind: "full" } });
    expect((await call(signedRequest(event("checkout.session.completed", free)))).status).toBe(200);
    expect(fake.orders[0]).toMatchObject({ status: "paid", amount_total: 0, offer: "coaching-session" });
    expect(buyerMail()[0].body.text).toContain("https://cal.com/redoaktech/ai-coaching-session");
    expect(ownerMail()[0].body.subject).toBe("New order: AI Coaching Session $0.00");
  });

  it("a refunded order gets no welcome", async () => {
    const evt = event("checkout.session.completed", checkoutSession());
    setSecrets({ ...SECRETS, PAYMENTS_EMAIL_ENABLED: "false" });
    await call(signedRequest(evt));
    fake.orders[0].status = "refunded";
    setSecrets(SECRETS);
    expect((await call(signedRequest(evt))).status).toBe(200);
    expect(sent).toHaveLength(0);
  });
});

describe("switches and configuration", () => {
  // protects: the owner's email off switch suppresses every send and keeps recovery (acceptance #16)
  it("PAYMENTS_EMAIL_ENABLED=false sends and stamps nothing; a replay recovers", async () => {
    const evt = event("checkout.session.completed", checkoutSession());
    setSecrets({ ...SECRETS, PAYMENTS_EMAIL_ENABLED: "false" });
    expect((await call(signedRequest(evt))).status).toBe(200);
    expect(sent).toHaveLength(0);
    expect(fake.orders[0]).toMatchObject({ welcome_email_at: null, owner_alerted_at: null });
    setSecrets(SECRETS);
    expect((await call(signedRequest(evt))).status).toBe(200);
    expect(sent).toHaveLength(2);
  });

  // protects: missing email config is a retryable error, never a silent skip (acceptance #15)
  it.each(["RESEND_API_KEY", "OWNER_ALERT_EMAIL"])("missing %s → order recorded, 500, nothing sent, named in the log", async (name) => {
    setSecrets({ ...SECRETS, [name]: undefined });
    const res = await call(signedRequest(event("checkout.session.completed", checkoutSession())));
    expect(res.status).toBe(500);
    expect(fake.orders).toHaveLength(1);
    expect(sent).toHaveLength(0);
    expect(JSON.stringify((console.error as any).mock.calls)).toContain(name);
  });
});

describe("async payment", () => {
  // protects: delayed methods deliver once they settle
  it("unpaid completion waits; async_payment_succeeded delivers once", async () => {
    const s = checkoutSession({ payment_status: "unpaid" });
    await call(signedRequest(event("checkout.session.completed", s)));
    expect(sent).toHaveLength(0);
    await call(signedRequest(event("checkout.session.async_payment_succeeded", { ...s, payment_status: "paid" })));
    await call(signedRequest(event("checkout.session.async_payment_succeeded", { ...s, payment_status: "paid" })));
    expect(buyerMail()).toHaveLength(1);
    expect(ownerMail()).toHaveLength(1);
  });

  // protects: a failed payment grants nothing and tells buyer and owner once (acceptance #19)
  it("async failure: payment_failed, one 'didn't go through' email, one owner alert, no welcome", async () => {
    const evt = event("checkout.session.async_payment_failed", checkoutSession({ payment_status: "unpaid" }));
    expect((await call(signedRequest(evt))).status).toBe(200);
    expect((await call(signedRequest(evt))).status).toBe(200);
    const o = fake.orders[0];
    expect(o.status).toBe("payment_failed");
    expect(buyerMail()).toHaveLength(1);
    expect(buyerMail()[0].body.subject).toBe("Your payment didn't go through");
    expect(buyerMail()[0].headers["Idempotency-Key"]).toBe(`${o.id}:payment_failed`);
    expect(buyerMail()[0].body.text).toContain("https://www.redoakllc.tech/ai/jumpstart#email=buyer%40example.com");
    expect(ownerMail()).toHaveLength(1);
    expect(ownerMail()[0].body.subject).toMatch(/^Payment failed: AI Jumpstart/);
    expect(o.payment_failed_email_at).toBeTruthy();
    expect(o.welcome_email_at).toBeNull();
  });
});

describe("offer-specific delivery", () => {
  // protects: gift buyers hear about the certificate; the recipient is never emailed (acceptance #22)
  it("gift: buyer welcome + owner alert only, recipient never contacted", async () => {
    const s = checkoutSession({
      metadata: { site: "redoakllc.tech", offer: "gift", price_kind: "founding" },
      custom_fields: [
        { key: "recipient_name", text: { value: "Sam Lee" } },
        { key: "recipient_email", text: { value: "sam@example.com" } },
      ],
    });
    await call(signedRequest(event("checkout.session.completed", s)));
    expect(to("sam@example.com")).toHaveLength(0);
    expect(buyerMail()[0].body.text).toContain("certificate within 1 business day");
    expect(ownerMail()[0].body.text).toContain("Do not contact the recipient");
    expect(ownerMail()[0].body.text).toContain("sam@example.com");
  });

  it("gift without a recipient email: the owner is told to ask for it", async () => {
    await call(signedRequest(event("checkout.session.completed", checkoutSession({ metadata: { site: "redoakllc.tech", offer: "gift", price_kind: "founding" } }))));
    expect(ownerMail()[0].body.text).toContain("The recipient email is missing");
  });

  // protects: distinct paid events per offer (acceptance #21) and audit scheduling (#23)
  it("coaching session links its own paid event; Jumpstart says Giancarlo will schedule; Audit has no portal", () => {
    const base = { name: "Jane Doe", amount_total: 7500, currency: "usd" };
    expect(welcomeEmail({ ...base, offer: "coaching-session" }).text).toContain("https://cal.com/redoaktech/ai-coaching-session");
    const jump = welcomeEmail({ ...base, offer: "jumpstart" }).text;
    expect(jump).toContain("Giancarlo will email you within 1 business day to schedule");
    expect(jump).not.toContain("ai-coaching-session");
    const audit = ownerAlertEmail({
      ...base,
      offer: "audit",
      id: "o1",
      status: "paid",
      livemode: false,
      price_kind: "founding",
      email: "a@b.co",
      phone: null,
      stripe_payment_intent: "pi_1",
      stripe_session_id: "cs_1",
      gift_recipient_name: null,
      gift_recipient_email: null,
      gift_message: null,
      stripe_subscription: null,
      payment_request_id: null,
    });
    expect(audit.text).toContain("No portal access comes with the Audit");
  });
});

describe("email content", () => {
  it("escapes the buyer's name in HTML, carries the logo and a plain-text part", () => {
    const { html, text } = welcomeEmail({ offer: "jumpstart", name: "<b>Eve</b> X", amount_total: 39700, currency: "usd", price_kind: "founding" });
    expect(html).toContain("Hi &lt;b&gt;Eve&lt;/b&gt;,");
    expect(html).not.toContain("<b>Eve</b>");
    expect(text).toContain("Paid: $397.00 (founding price)");
    expect(html).toContain("https://www.redoakllc.tech/assets/logo-mark.png");
  });

  it("payment-failed email links back to the offer", () => {
    const { text } = paymentFailedEmail({ offer: "audit", name: null, email: null });
    expect(text).toContain("Try again: https://www.redoakllc.tech/ai/business");
  });
});

describe("sendEmail", () => {
  const email = { to: "a@example.com", subject: "s", html: "<p>h</p>", text: "h", idempotencyKey: "k1" };

  it("retries 429 and 5xx with the same idempotency key", async () => {
    replies.push(() => new Response("slow down", { status: 429 }), () => new Response("oops", { status: 503 }));
    await expect(sendEmail(email, { backoffMs: 0 })).resolves.toBe("email_test_1");
    expect(sent.map((x) => x.headers["Idempotency-Key"])).toEqual(["k1", "k1", "k1"]);
  });

  it("does not retry a 4xx and names the status without echoing the message", async () => {
    replies.push(() => new Response(JSON.stringify({ name: "invalid_from_address", message: "a@example.com is bad" }), { status: 403 }));
    await expect(sendEmail(email, { backoffMs: 0 })).rejects.toThrow(/^Resend send failed: 403 invalid_from_address$/);
    expect(sent).toHaveLength(1);
  });
});
