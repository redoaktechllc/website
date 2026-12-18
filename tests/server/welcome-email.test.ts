// Welcome email after a paid checkout: /api/stripe-webhook → fulfill.ts → email.ts (Resend).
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
const { welcomeEmail } = await import("@/lib/server/welcome-email");

const call = async (req: Request) => {
  const res = await (POST as (ctx: { request: Request }) => Promise<Response>)({ request: req });
  return { status: res.status, body: await res.json() };
};

type Sent = { headers: Record<string, string>; body: Record<string, unknown> };
let sent: Sent[] = [];
let replies: Array<() => Response> = [];
const ok = () => new Response(JSON.stringify({ id: "email_test_1" }), { status: 200 });

beforeEach(() => {
  fake = createFakeDb();
  sent = [];
  replies = [];
  setSecrets({ STRIPE_SECRET_KEY: "sk_test_fixture_key_not_real", STRIPE_WEBHOOK_SECRET: WEBHOOK_SECRET, RESEND_API_KEY: "re_test_fixture_not_real" });
  vi.stubGlobal("fetch", async (_url: string, init: RequestInit) => {
    sent.push({ headers: init.headers as Record<string, string>, body: JSON.parse(init.body as string) });
    return (replies.shift() ?? ok)();
  });
  vi.spyOn(console, "log").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => vi.unstubAllGlobals());

describe("welcome email after payment", () => {
  // protects: a paid buyer gets exactly one welcome email from the verified sender
  it("sends one email to the buyer and stamps welcome_email_at", async () => {
    const s = checkoutSession();
    const res = await call(signedRequest(event("checkout.session.completed", s)));
    expect(res.status).toBe(200);
    expect(sent).toHaveLength(1);
    expect(sent[0].body).toMatchObject({ from: "Red Oak AI <hello@mail.redoakllc.tech>", to: ["buyer@example.com"], reply_to: site.email });
    expect(sent[0].body.subject).toBe("You're in: AI Jumpstart");
    expect(sent[0].headers["Idempotency-Key"]).toBe(`welcome/${s.id}`);
    expect(fake.orders[0].welcome_email_at).toBeTruthy();
  });

  // protects: Stripe's redelivery never emails the buyer twice
  it("does not send again when the same event is delivered twice", async () => {
    const evt = event("checkout.session.completed", checkoutSession());
    await call(signedRequest(evt));
    await call(signedRequest(evt));
    expect(sent).toHaveLength(1);
  });

  // protects: a Resend failure makes Stripe retry, and the retry sends it
  it("answers 500 and leaves it unstamped when Resend rejects, then sends on the retry", async () => {
    const evt = event("checkout.session.completed", checkoutSession());
    replies.push(() => new Response("bad", { status: 422 }));
    const first = await call(signedRequest(evt));
    expect(first.status).toBe(500);
    expect(fake.orders[0].welcome_email_at).toBeNull();
    const retry = await call(signedRequest(evt));
    expect(retry.status).toBe(200);
    expect(fake.orders[0].welcome_email_at).toBeTruthy();
    expect(new Set(sent.map((x) => x.headers["Idempotency-Key"])).size).toBe(1);
  });

  // protects: placeholder copy never reaches a real (live-mode) buyer
  it("skips live-mode orders until the copy is approved", async () => {
    await call(signedRequest(event("checkout.session.completed", checkoutSession({ livemode: true }))));
    expect(sent).toHaveLength(0);
    expect(fake.orders[0].welcome_email_at).toBeNull();
  });

  it("skips (unstamped) when RESEND_API_KEY is not set", async () => {
    setSecrets({ STRIPE_SECRET_KEY: "sk_test_fixture_key_not_real", STRIPE_WEBHOOK_SECRET: WEBHOOK_SECRET });
    await call(signedRequest(event("checkout.session.completed", checkoutSession())));
    expect(sent).toHaveLength(0);
    expect(fake.orders[0].welcome_email_at).toBeNull();
  });
});

describe("sendEmail", () => {
  const email = { to: "a@example.com", subject: "s", html: "<p>h</p>", text: "h", idempotencyKey: "k1" };

  it("retries 429 and 5xx with the same idempotency key", async () => {
    replies.push(() => new Response("slow down", { status: 429 }), () => new Response("oops", { status: 503 }));
    await expect(sendEmail(email, { backoffMs: 0 })).resolves.toBe("email_test_1");
    expect(sent.map((x) => x.headers["Idempotency-Key"])).toEqual(["k1", "k1", "k1"]);
  });

  it("does not retry a 4xx and names the status", async () => {
    replies.push(() => new Response("invalid from", { status: 403 }));
    await expect(sendEmail(email, { backoffMs: 0 })).rejects.toThrow("Resend send failed: 403 invalid from");
    expect(sent).toHaveLength(1);
  });
});

describe("welcomeEmail", () => {
  it("escapes the buyer's name in HTML", () => {
    const { html, text } = welcomeEmail({ offer: "jumpstart", name: "<b>Eve</b> X", amount_total: 49700, currency: "usd" });
    expect(html).toContain("Hi &lt;b&gt;Eve&lt;/b&gt;,");
    expect(text).toContain("AI Jumpstart ($497.00)");
  });
});
