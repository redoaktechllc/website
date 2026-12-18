// /api/stripe-webhook + src/lib/server/fulfill.ts, end to end with signed fixtures.
// Real: the route, the Stripe SDK's signature check, fulfill.ts.
// Stand-ins: Supabase (in-memory orders table), env vars (test stub). No network.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { setSecrets } from "../support/astro-env";
import { createFakeDb } from "../support/fake-db";
import { WEBHOOK_SECRET, checkoutSession, event, refundedCharge, signedRequest } from "../support/stripe-fixtures";

let fake = createFakeDb();
vi.mock("@/lib/server/db", () => ({ db: () => fake.client }));

const { POST } = await import("@/pages/api/stripe-webhook");
const call = async (req: Request) => {
  const res = await (POST as (ctx: { request: Request }) => Promise<Response>)({ request: req });
  return { status: res.status, body: await res.json() };
};

beforeEach(() => {
  fake = createFakeDb();
  setSecrets({ STRIPE_SECRET_KEY: "sk_test_fixture_key_not_real", STRIPE_WEBHOOK_SECRET: WEBHOOK_SECRET });
  vi.spyOn(console, "log").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("signature check", () => {
  // protects: only Stripe can record orders · fails_when: an unsigned or forged POST is accepted · no_claim: Stripe's real key rotation
  it("rejects a request with no signature (400) and records nothing", async () => {
    const res = await call(signedRequest(event("checkout.session.completed", checkoutSession()), { signature: null }));
    expect(res.status).toBe(400);
    expect(fake.orders).toHaveLength(0);
  });

  it("rejects a request signed with the wrong secret (400)", async () => {
    const res = await call(signedRequest(event("checkout.session.completed", checkoutSession()), { secret: "whsec_wrong" }));
    expect(res).toEqual({ status: 400, body: { error: "bad signature" } });
    expect(fake.orders).toHaveLength(0);
  });

  it("rejects a body changed after signing (400)", async () => {
    const good = signedRequest(event("checkout.session.completed", checkoutSession()));
    const sig = good.headers.get("stripe-signature")!;
    const tampered = event("checkout.session.completed", checkoutSession({ amount_total: 1 }));
    const res = await call(signedRequest(tampered, { signature: sig }));
    expect(res.status).toBe(400);
  });

  // protects: a missing secret makes Stripe retry instead of losing the event
  it("answers 500 when STRIPE_WEBHOOK_SECRET is not set", async () => {
    setSecrets({ STRIPE_SECRET_KEY: "sk_test_fixture_key_not_real" });
    const res = await call(signedRequest(event("checkout.session.completed", checkoutSession())));
    expect(res).toEqual({ status: 500, body: { error: "not configured" } });
  });
});

describe("checkout.session.completed", () => {
  it("records one paid order with the buyer and offer details", async () => {
    const s = checkoutSession();
    const res = await call(signedRequest(event("checkout.session.completed", s)));
    expect(res).toEqual({ status: 200, body: { received: true } });
    expect(fake.orders).toHaveLength(1);
    expect(fake.orders[0]).toMatchObject({
      stripe_session_id: s.id,
      stripe_payment_intent: s.payment_intent,
      offer: "jumpstart",
      price_kind: "founding",
      amount_total: 49700,
      email: "buyer@example.com",
      status: "paid",
      livemode: false,
    });
  });

  // protects: Stripe's at-least-once delivery never creates a second order
  it("is idempotent: the same event delivered twice keeps one order", async () => {
    const evt = event("checkout.session.completed", checkoutSession());
    await call(signedRequest(evt));
    const again = await call(signedRequest(evt));
    expect(again.status).toBe(200);
    expect(fake.orders).toHaveLength(1);
  });

  it("completed then async_payment_succeeded for the same session keeps one order", async () => {
    const s = checkoutSession();
    await call(signedRequest(event("checkout.session.completed", s)));
    await call(signedRequest(event("checkout.session.async_payment_succeeded", s)));
    expect(fake.orders).toHaveLength(1);
  });

  it("waits on an unpaid (delayed method) session: 200, no order yet", async () => {
    const s = checkoutSession({ payment_status: "unpaid" });
    const res = await call(signedRequest(event("checkout.session.completed", s)));
    expect(res.status).toBe(200);
    expect(fake.orders).toHaveLength(0);
    await call(signedRequest(event("checkout.session.async_payment_succeeded", { ...s, payment_status: "paid" })));
    expect(fake.orders).toHaveLength(1);
  });

  it("ignores sessions from another site using the same Stripe account", async () => {
    const res = await call(signedRequest(event("checkout.session.completed", checkoutSession({ metadata: { site: "explorevieques.com", offer: "x", price_kind: "full" } }))));
    expect(res.status).toBe(200);
    expect(fake.orders).toHaveLength(0);
  });

  it("stores gift recipient fields from Checkout custom fields", async () => {
    const s = checkoutSession({
      metadata: { site: "redoakllc.tech", offer: "gift", price_kind: "full" },
      custom_fields: [
        { key: "recipient_name", text: { value: " Sam Lee " } },
        { key: "recipient_email", text: { value: "sam@example.com" } },
      ],
    });
    await call(signedRequest(event("checkout.session.completed", s)));
    expect(fake.orders[0]).toMatchObject({ gift_recipient_name: "Sam Lee", gift_recipient_email: "sam@example.com", gift_message: null });
  });

  // protects: a database outage makes Stripe retry (5xx) instead of dropping a paid order
  it("answers 500 when the order insert fails, then records it on Stripe's retry", async () => {
    const evt = event("checkout.session.completed", checkoutSession());
    fake.failNextQuery("connection reset");
    const first = await call(signedRequest(evt));
    expect(first).toEqual({ status: 500, body: { error: "handler failed" } });
    expect(fake.orders).toHaveLength(0);
    const retry = await call(signedRequest(evt));
    expect(retry.status).toBe(200);
    expect(fake.orders).toHaveLength(1);
  });

  // Today's behavior: delivery steps are not configured, so the order is left unstamped
  // for a later replay. Plan #3a turns a missing required step into an error (X6).
  it("leaves delivery steps unstamped while they are not configured", async () => {
    await call(signedRequest(event("checkout.session.completed", checkoutSession())));
    expect(fake.orders[0]).toMatchObject({ welcome_email_at: null, kit_tagged_at: null, owner_alerted_at: null });
  });

  // Today's behavior: bad metadata is logged and acknowledged. Plan #3a/E1 routes it to
  // payment_exceptions and alerts the owner instead.
  it("acknowledges a paid session with bad metadata without recording an order (current behavior)", async () => {
    const res = await call(signedRequest(event("checkout.session.completed", checkoutSession({ metadata: { site: "redoakllc.tech", offer: "jumpstart", price_kind: "bogus" } }))));
    expect(res.status).toBe(200);
    expect(fake.orders).toHaveLength(0);
    expect(console.error).toHaveBeenCalled();
  });
});

describe("charge.refunded", () => {
  it("marks the matching order refunded on a full refund", async () => {
    const s = checkoutSession();
    await call(signedRequest(event("checkout.session.completed", s)));
    const res = await call(signedRequest(event("charge.refunded", refundedCharge(s.payment_intent as string))));
    expect(res.status).toBe(200);
    expect(fake.orders[0].status).toBe("refunded");
  });

  it("leaves the order paid on a partial refund", async () => {
    const s = checkoutSession();
    await call(signedRequest(event("checkout.session.completed", s)));
    await call(signedRequest(event("charge.refunded", refundedCharge(s.payment_intent as string, { refunded: false }))));
    expect(fake.orders[0].status).toBe("paid");
  });
});

describe("other events", () => {
  it("acknowledges async_payment_failed without recording an order", async () => {
    const res = await call(signedRequest(event("checkout.session.async_payment_failed", checkoutSession({ payment_status: "unpaid" }))));
    expect(res.status).toBe(200);
    expect(fake.orders).toHaveLength(0);
  });

  it("acknowledges unsubscribed event types (200) so Stripe stops resending", async () => {
    const res = await call(signedRequest(event("customer.created", { id: "cus_x", object: "customer" })));
    expect(res).toEqual({ status: 200, body: { received: true } });
  });
});

describe("planned in #3a (not built yet)", () => {
  it.todo("a refund that arrives before its checkout is kept and applied when the order is recorded (E3)");
  it.todo("a paid session with bad metadata goes to payment_exceptions and alerts the owner (E1)");
  it.todo("async_payment_failed sets status payment_failed and emails the buyer once (E12)");
  it.todo("each delivery step sends once under concurrent deliveries (E2)");
  it.todo("a missing email provider makes the webhook answer 500 (X6)");
});
