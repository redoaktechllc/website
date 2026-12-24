// /api/checkout: form mode (303 → hosted Checkout) and embedded mode (JSON client secret).
// Stand-ins: the Stripe client (records sessions.create params), env vars. No network.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { setSecrets } from "../support/astro-env";
import { emailFromHash, validEmail } from "@/lib/email-address";
import { planCheckout } from "@/lib/checkout";

const created: Record<string, any>[] = [];
const fakeStripe = {
  products: { retrieve: vi.fn(async () => ({})), create: vi.fn() },
  checkout: {
    sessions: {
      create: vi.fn(async (params: Record<string, any>) => {
        created.push(params);
        return params.ui_mode === "embedded_page"
          ? { id: "cs_test_e", client_secret: "cs_test_e_secret_abc", url: null }
          : { id: "cs_test_h", client_secret: null, url: "https://checkout.stripe.com/c/pay/cs_test_h" };
      }),
    },
  },
};
vi.mock("@/lib/server/stripe", () => ({ stripe: () => fakeStripe }));

const { POST } = await import("@/pages/api/checkout");

const ALL = {
  STRIPE_SECRET_KEY: "sk_test_x",
  STRIPE_WEBHOOK_SECRET: "whsec_x",
  SUPABASE_URL: "https://db.example.test",
  SUPABASE_SECRET_KEY: "sb_secret_x",
  RESEND_API_KEY: "re_x",
  OWNER_ALERT_EMAIL: "owner@example.com",
};

async function post(fields: Record<string, string>, origin: string | null = "http://localhost:4321") {
  const headers: Record<string, string> = {};
  if (origin) headers.origin = origin;
  const request = new Request("http://localhost:4321/api/checkout", { method: "POST", headers, body: new URLSearchParams(fields) });
  const redirect = (to: string, status: number) => new Response(null, { status, headers: { location: to } });
  return (POST as any)({ request, url: new URL(request.url), redirect }) as Promise<Response>;
}

beforeEach(() => {
  created.length = 0;
  setSecrets(ALL);
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("form mode (no JavaScript)", () => {
  it("303-redirects to Stripe-hosted Checkout with server-side amount and metadata", async () => {
    const res = await post({ offer: "jumpstart" });
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toBe("https://checkout.stripe.com/c/pay/cs_test_h");
    const p = created[0];
    const plan = planCheckout("jumpstart");
    expect(plan.ok && p.line_items[0].price_data.unit_amount).toBe(plan.ok && plan.plan.amountCents);
    expect(p.line_items[0].price_data.product).toBe("redoak_ai_jumpstart");
    expect(p.metadata).toMatchObject({ site: "redoakllc.tech", division: "ai", offer: "jumpstart" });
    expect(p).toMatchObject({
      mode: "payment",
      customer_creation: "always",
      allow_promotion_codes: false,
      phone_number_collection: { enabled: true },
      consent_collection: { terms_of_service: "required" },
      success_url: "http://localhost:4321/checkout/success?session_id={CHECKOUT_SESSION_ID}",
      cancel_url: "http://localhost:4321/checkout/cancelled?offer=jumpstart",
    });
    expect(p.ui_mode).toBeUndefined();
    expect(p.customer_email).toBeUndefined();
  });

  it("refuses a cross-site POST (403) without calling Stripe", async () => {
    const res = await post({ offer: "jumpstart" }, "https://evil.example");
    expect(res.status).toBe(403);
    expect(created).toHaveLength(0);
  });

  it.each([
    ["coaching-session", "payment", 7500],
    ["weekly-coaching", "subscription", 26000],
  ])("pricing card %s is paid first: %s, %i cents", async (slug, mode, cents) => {
    const res = await post({ offer: slug, kind: "full" });
    expect(res.status).toBe(303);
    expect(created).toHaveLength(1);
    expect(created[0].mode).toBe(mode);
    expect(created[0].line_items[0].price_data.unit_amount).toBe(cents);
    expect(created[0].line_items[0].price_data.recurring).toEqual(mode === "subscription" ? { interval: "month" } : undefined);
  });

  it("shows the promo box only for the coaching session, and only when asked", async () => {
    await post({ offer: "coaching-session" });
    await post({ offer: "coaching-session", promo: "1" });
    await post({ offer: "jumpstart", promo: "1" });
    await post({ offer: "weekly-coaching", promo: "1" });
    expect(created.map((p) => p.allow_promotion_codes)).toEqual([false, true, false, false]);
  });

  it("doesn't sell the group while it's a waitlist", async () => {
    await post({ offer: "cohort" });
    expect(created).toHaveLength(0);
  });

  it("sends call-first offers back to /ai", async () => {
    const res = await post({ offer: "sprint-pro" });
    expect(res.headers.get("location")).toBe("/ai");
    expect(created).toHaveLength(0);
  });

  it("refuses a stale price kind instead of charging a price the buyer wasn't shown", async () => {
    const res = await post({ offer: "coaching-session", kind: "founding" });
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toBe("/checkout/cancelled?offer=coaching-session&error=price");
    expect(created).toHaveLength(0);
  });

  it("is off when payment delivery isn't configured (no sales we can't deliver)", async () => {
    setSecrets({ ...ALL, OWNER_ALERT_EMAIL: undefined });
    const res = await post({ offer: "jumpstart" });
    expect(res.headers.get("location")).toBe("/checkout/cancelled?error=1");
    expect(created).toHaveLength(0);
    // The log names the missing setting and never carries a value.
    const line = JSON.stringify(vi.mocked(console.error).mock.calls);
    expect(line).toContain("Set OWNER_ALERT_EMAIL, then redeploy");
    expect(line).not.toContain("sk_test_x");
  });

  it("stays on with emails switched off on purpose (PAYMENTS_EMAIL_ENABLED=false)", async () => {
    setSecrets({ ...ALL, RESEND_API_KEY: undefined, OWNER_ALERT_EMAIL: undefined, PAYMENTS_EMAIL_ENABLED: "false" });
    const res = await post({ offer: "jumpstart" });
    expect(res.status).toBe(303);
    expect(created).toHaveLength(1);
  });

  it("adds the gift recipient fields for the gift", async () => {
    await post({ offer: "gift" });
    expect(created[0].custom_fields.map((f: any) => f.key)).toEqual(["recipient_name", "recipient_email", "gift_message"]);
  });
});

describe("embedded mode (CheckoutDialog island)", () => {
  it("returns the client secret of an embedded_page session with a return_url", async () => {
    const res = await post({ offer: "coaching-session", ui: "embedded" });
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(await res.json()).toEqual({ clientSecret: "cs_test_e_secret_abc" });
    const p = created[0];
    expect(p.ui_mode).toBe("embedded_page");
    expect(p.return_url).toBe("http://localhost:4321/checkout/success?session_id={CHECKOUT_SESSION_ID}");
    expect(p.success_url).toBeUndefined();
    expect(p.cancel_url).toBeUndefined();
    expect(p.metadata.offer).toBe("coaching-session");
  });

  it("answers problem+json with a stable code for cross-site, closed and stale requests", async () => {
    const cross = await post({ offer: "jumpstart", ui: "embedded" }, "https://evil.example");
    expect(cross.status).toBe(403);
    expect(cross.headers.get("content-type")).toBe("application/problem+json");
    expect((await cross.json()).code).toBe("checkout_cross_site");

    const closed = await post({ offer: "circle", ui: "embedded" });
    expect(closed.status).toBe(409);
    expect((await closed.json()).code).toBe("checkout_offer_closed");

    const stale = await post({ offer: "coaching-session", kind: "founding", ui: "embedded" });
    expect((await stale.json()).code).toBe("checkout_price_changed");
    expect(created).toHaveLength(0);
  });

  it("hides the Stripe error and returns a reference", async () => {
    fakeStripe.checkout.sessions.create.mockRejectedValueOnce(Object.assign(new Error("boom buyer@example.com"), { type: "StripeAPIError" }));
    const res = await post({ offer: "jumpstart", ui: "embedded" });
    expect(res.status).toBe(502);
    const body = await res.json();
    expect(body.code).toBe("checkout_failed");
    expect(body.ref).toMatch(/^ro_/);
    expect(JSON.stringify(body)).not.toContain("buyer@example.com");
    expect(JSON.stringify((console.error as any).mock.calls)).not.toContain("buyer@example.com");
  });
});

describe("email prefill", () => {
  it("passes a valid email as customer_email", async () => {
    await post({ offer: "jumpstart", ui: "embedded", email: "jane+ai@example.com" });
    expect(created[0].customer_email).toBe("jane+ai@example.com");
  });

  it("ignores an invalid or over-long email and lets Stripe ask", async () => {
    await post({ offer: "jumpstart", email: "not-an-email" });
    await post({ offer: "jumpstart", email: `${"a".repeat(250)}@example.com` });
    expect(created.map((p) => p.customer_email)).toEqual([undefined, undefined]);
  });

  it("validEmail accepts up to 254 characters", () => {
    const local = "a".repeat(254 - "@example.com".length);
    expect(validEmail(`${local}@example.com`)).toHaveLength(254);
    expect(validEmail(`a${local}@example.com`)).toBeNull();
    expect(validEmail(" jane@example.com ")).toBe("jane@example.com");
    expect(validEmail("jane@example")).toBeNull();
    expect(validEmail("<jane@example.com>")).toBeNull();
  });

  it("emailFromHash reads #email=, keeps a literal plus and rejects junk", () => {
    expect(emailFromHash("#email=jane%40example.com")).toBe("jane@example.com");
    expect(emailFromHash("#email=jane+work@example.com")).toBe("jane+work@example.com");
    expect(emailFromHash("#email=%3Cscript%3E")).toBeNull();
    expect(emailFromHash("#session")).toBeNull();
    expect(emailFromHash("")).toBeNull();
  });
});
