// Every way Red Oak gets paid, end to end: owner makes a pay link → client checks out → signed
// webhook → order, emails, renewals, refunds, revenue.
// Real: routes, signature check, all payment code, the SQL (PGlite with every migration).
// Stand-ins: Stripe's API (small in-memory model), Resend (records sends). No network.
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import Stripe from "stripe";
import { payables, quote } from "@/lib/payable";
import { setSecrets } from "../support/astro-env";
import { createPgDb } from "../support/pg-db";
import { WEBHOOK_SECRET, checkoutSession, event, refundedCharge, signedRequest } from "../support/stripe-fixtures";

let pg: Awaited<ReturnType<typeof createPgDb>>;
vi.mock("@/lib/server/db", () => ({ db: () => pg.client }));

const real = new Stripe("sk_test_fixture_key_not_real");
const page = (data: any[]) => ({ data, autoPagingToArray: async () => data });
let n = 0;
let sessions: Record<string, any>, subs: Record<string, any>, invoices: Record<string, any>, coupons: Record<string, any>, refunds: any[], charges: Record<string, any>;
const missing = () => Object.assign(new Error("missing"), { code: "resource_missing" });
const get = (o: Record<string, any>, id: string) => { if (!o[id]) throw missing(); return o[id]; };
const fakeStripe = {
  webhooks: real.webhooks,
  products: { retrieve: async () => ({}), create: vi.fn() },
  coupons: { retrieve: async (id: string) => get(coupons, id), create: async (c: any) => (coupons[c.id] = c) },
  checkout: {
    sessions: {
      create: async (params: any) => {
        const id = `cs_test_link${String(++n).padStart(8, "0")}`;
        return (sessions[id] = { id, params, status: "open", payment_status: "unpaid", metadata: params.metadata, url: `https://checkout.stripe.com/${id}` });
      },
      retrieve: async (id: string) => ({ ...get(sessions, id) }),
      expire: async (id: string) => (sessions[id].status = "expired"),
      list: () => page(Object.values(sessions).filter((s) => s.status === "complete")),
    },
  },
  subscriptions: {
    retrieve: async (id: string) => get(subs, id),
    update: async (id: string, p: any) => Object.assign(subs[id], p),
    cancel: async (id: string) => Object.assign(subs[id], { status: "canceled" }),
  },
  invoices: {
    retrieve: async (id: string) => get(invoices, id),
    list: (p: any) => page(Object.values(invoices).filter((i) => i.status === "paid" && (!p.subscription || i.parent.subscription_details.subscription === p.subscription))),
  },
  invoicePayments: {
    list: async ({ payment }: any) => page(Object.values(invoices).filter((i) => i.payments.data[0].payment.payment_intent === payment.payment_intent).map((i) => ({ invoice: i.id }))),
  },
  refunds: { list: () => page(refunds) },
  charges: { retrieve: async (id: string) => get(charges, id) },
};
vi.mock("@/lib/server/stripe", () => ({ stripe: () => fakeStripe }));

const { POST: webhook } = await import("@/pages/api/stripe-webhook");
const { POST: checkout } = await import("@/pages/api/checkout");
const { POST: admin } = await import("@/pages/api/payments/admin");

const ADMIN = "a".repeat(40);
const SECRETS = {
  STRIPE_SECRET_KEY: "sk_test_fixture", STRIPE_WEBHOOK_SECRET: WEBHOOK_SECRET, SUPABASE_URL: "https://db.test", SUPABASE_SECRET_KEY: "x",
  RESEND_API_KEY: "re_x", OWNER_ALERT_EMAIL: "owner@example.com", PAYMENTS_ADMIN_SECRET: ADMIN,
};
let mail: { to: string; subject: string; text: string }[];
let refuse: string | null;

beforeAll(async () => { pg = await createPgDb(); });
beforeEach(async () => {
  await pg.pg.exec("truncate public.orders, public.payment_requests, public.subscriptions, public.subscription_payments, public.pending_refunds, public.payment_exceptions, public.payment_alerts cascade");
  sessions = {}; subs = {}; invoices = {}; coupons = {}; refunds = []; charges = {}; mail = []; refuse = null;
  setSecrets(SECRETS);
  vi.stubGlobal("fetch", async (_u: string, init: RequestInit) => {
    const b = JSON.parse(init.body as string);
    if (b.to[0] === refuse) return new Response("{}", { status: 422 });
    mail.push({ to: b.to[0], subject: b.subject, text: b.text });
    return new Response('{"id":"e"}');
  });
  for (const m of ["log", "warn", "error"] as const) vi.spyOn(console, m).mockImplementation(() => {});
});

const hook = async (type: string, object: any) => (await (webhook as any)({ request: signedRequest(event(type, object)) })).status;
const tool = async (body: any, secret = ADMIN) => {
  const url = new URL("https://www.redoakllc.tech/api/payments/admin");
  const res = await (admin as any)({ url, request: new Request(url, { method: "POST", headers: { authorization: `Bearer ${secret}` }, body: JSON.stringify(body) }) });
  return { status: res.status, ...(await res.json()) };
};
const pay = async (link: any) => {
  const request = new Request("http://localhost:4321/api/checkout", { method: "POST", headers: { origin: "http://localhost:4321" }, body: new URLSearchParams({ request: link.url.split("/pay/")[1] }) });
  const res: Response = await (checkout as any)({ request, url: new URL(request.url), redirect: (to: string, status: number) => new Response(null, { status, headers: { location: to } }) });
  return { to: res.headers.get("location")!, session: sessions[res.headers.get("location")!.split("/").pop()!] };
};
/** The buyer finishes Stripe's page: the session (and subscription) Stripe would then report. */
function complete(s: any, buyer = "client@example.com") {
  const p = s.params;
  const cents = p.line_items[0].price_data.unit_amount - (p.discounts ? coupons[p.discounts[0].coupon].amount_off : 0);
  const sub = p.mode === "subscription" ? `sub_${++n}` : null;
  if (sub) subs[sub] = { id: sub, metadata: p.subscription_data.metadata, customer: { id: "cus_1", email: buyer }, livemode: false, status: "active", cancel_at: null, cancel_at_period_end: false, items: { data: [{ current_period_end: 1_900_000_000 }] } };
  return Object.assign(s, checkoutSession({ id: s.id, metadata: s.metadata, amount_total: cents, payment_intent: sub ? null : `pi_${++n}`, subscription: sub, customer_details: { email: buyer, name: "Jane Doe", phone: null } }), { status: "complete" });
}
function invoice(sub: string, amount: number, reason: string, end: number, over: any = {}) {
  const id = `in_${++n}`;
  return (invoices[id] = {
    id, status: "paid", livemode: false, currency: "usd", amount_paid: amount, amount_due: amount, billing_reason: reason, customer_email: "client@example.com", created: 1_800_000_000, next_payment_attempt: null,
    status_transitions: { paid_at: 1_800_000_000 }, parent: { subscription_details: { subscription: sub } }, lines: { data: [{ period: { end } }] }, payments: { data: [{ status: "paid", payment: { payment_intent: `pi_${++n}` } }] }, ...over,
  });
}
const orders = () => pg.all("select * from public.orders order by created_at");
const alerts = async () => (await pg.all("select kind from public.payment_alerts order by created_at")).map((a) => a.kind);
const toOwner = () => mail.filter((m) => m.to === "owner@example.com");
const toClient = () => mail.filter((m) => m.to === "client@example.com");

describe("every item can be sold and recorded", () => {
  it.each(payables.flatMap((p) => p.parts.map((part) => [p.slug, part] as const)))("%s, %s", async (item, part) => {
    const { result: link } = await tool({ action: "link", item, part, email: "client@example.com" });
    const { session } = await pay(link);
    const q = quote({ item, part });
    expect(session.params.mode).toBe(q.recurring ? "subscription" : "payment");
    expect(session.params.customer_email).toBe("client@example.com");
    expect(session.params.custom_text.terms_of_service_acceptance.message.length).toBeLessThanOrEqual(1200);
    const done = complete(session);
    expect(done.amount_total).toBe(q.introCents ?? q.amountCents);
    expect(await hook("checkout.session.completed", done)).toBe(200);
    expect(await orders()).toMatchObject([{ offer: item, status: "paid", amount_total: done.amount_total, division: q.item.division }]);
    expect(await pg.all("select status from public.payment_requests")).toEqual([{ status: "paid" }]);
    expect(toClient()).toHaveLength(1);
    expect(toOwner()).toHaveLength(1);
    // Stripe redelivers: nothing happens twice.
    expect(await hook("checkout.session.completed", done)).toBe(200);
    expect(mail).toHaveLength(2);
  });
});

describe("pay links", () => {
  const link = async (over: any = {}) => (await tool({ action: "link", item: "weekly-coaching", email: "client@example.com", ...over })).result;

  it("refuses a wrong or unset admin secret", async () => {
    expect((await tool({ action: "links" }, "b".repeat(40))).status).toBe(401);
    setSecrets({ ...SECRETS, PAYMENTS_ADMIN_SECRET: "short" });
    expect((await tool({ action: "links" }, "short")).status).toBe(401);
  });

  it("opening checkout again closes the earlier one; a paid link can't be paid again", async () => {
    const l = await link();
    const first = await pay(l);
    const second = await pay(l);
    expect(first.session.status).toBe("expired");
    const done = complete(second.session);
    expect((await pay(l)).to).toBe(`/checkout/success?session_id=${done.id}`); // paid, webhook not here yet
    await hook("checkout.session.completed", done);
    expect((await pay(l)).to).toMatch(/^\/pay\//);
  });

  it("expired, void, unknown and other-mode links never reach Stripe", async () => {
    const a = await link(), b = await link(), c = await link();
    await pg.pg.exec(`update public.payment_requests set expires_at = now() - interval '1 day' where id = '${a.id}'`);
    await tool({ action: "void", id: b.id });
    for (const l of [a, b, { url: `x/pay/${"z".repeat(32)}` }]) expect((await pay(l)).to).toMatch(/^\/pay\//);
    setSecrets({ ...SECRETS, STRIPE_SECRET_KEY: "sk_live_x" });
    expect((await pay(c)).to).toMatch(/^\/pay\//);
    expect(Object.keys(sessions)).toHaveLength(0);
  });

  it("two payments on one link: both recorded, owner told to refund one", async () => {
    const { session } = await pay(await link({ item: "jumpstart" }));
    const done = complete(session);
    await hook("checkout.session.completed", done);
    await hook("checkout.session.completed", { ...done, id: "cs_test_other", payment_intent: "pi_other" });
    expect(await orders()).toHaveLength(2);
    expect(await alerts()).toEqual(["duplicate_payment"]);
  });

  it("a failed bank payment reopens the link and points the client back to it", async () => {
    const l = await link({ item: "sprint-starter" });
    const done = { ...complete((await pay(l)).session), payment_status: "unpaid" };
    await hook("checkout.session.async_payment_failed", done);
    expect(toClient()[0].text).toContain(l.url);
    expect((await pay(l)).to).toContain("checkout.stripe.com");
  });

  it("deposit then final add up; the final needs a paid deposit and is made once", async () => {
    const dep = await link({ item: "website-launch" });
    expect((await tool({ action: "link", depositId: dep.id })).error).toMatch(/hasn't been paid/);
    await hook("checkout.session.completed", complete((await pay(dep)).session));
    const { result: fin } = await tool({ action: "link", depositId: dep.id });
    expect([dep.amount_cents, fin.amount_cents, dep.amount_cents + fin.amount_cents]).toEqual([49850, 49850, 99700]);
    expect((await tool({ action: "link", depositId: dep.id })).error).toMatch(/already has a final/);
    await hook("checkout.session.completed", complete((await pay(fin)).session));
    expect(toClient()[1].subject).toMatch(/Final payment received/);
  });

  it("credits a paid Audit toward a Sprint, once", async () => {
    expect((await tool({ action: "link", item: "sprint-starter", email: "client@example.com", auditCredit: true })).error).toMatch(/No paid Audit/);
    await hook("checkout.session.completed", complete((await pay(await link({ item: "audit" }))).session));
    const audit = quote({ item: "audit" }).amountCents, sprint = quote({ item: "sprint-starter", part: "full" }).amountCents;
    expect((await link({ item: "sprint-starter", auditCredit: true })).total_cents).toBe(sprint - audit);
    expect((await tool({ action: "link", item: "sprint-starter", email: "client@example.com", auditCredit: true })).error).toMatch(/already credited/);
  });

  it("a fixed price can't be changed and a quote can't go under the starting price", async () => {
    expect((await tool({ action: "link", item: "jumpstart", email: "client@example.com", amount: 1 })).error).toMatch(/fixed price/);
    expect((await tool({ action: "link", item: "custom-build", email: "client@example.com", amount: 100 })).error).toMatch(/starts at/);
    expect((await link({ item: "custom-build", amount: 8000 })).amount_cents).toBe(400000);
  });
});

describe("monthly billing", () => {
  async function subscribe(item = "weekly-coaching", part?: string) {
    const { result } = await tool({ action: "link", item, part, email: "client@example.com" });
    const done = complete((await pay(result)).session);
    await hook("checkout.session.completed", done);
    const first = invoice(done.subscription, done.amount_total, "subscription_create", 1_800_100_000);
    await hook("invoice.paid", first);
    mail = [];
    return { sub: done.subscription as string, first };
  }
  const row = async () => (await pg.all("select * from public.subscriptions"))[0];

  it("a renewal extends access and is counted once; the first month isn't counted twice", async () => {
    const { sub } = await subscribe();
    const renewal = invoice(sub, 26000, "subscription_cycle", 1_802_700_000);
    await hook("invoice.paid", renewal);
    await hook("invoice.paid", renewal);
    expect(new Date((await row()).paid_through).getTime()).toBe(1_802_700_000_000);
    expect(await pg.all("select kind, net_cents from public.payment_ledger order by kind")).toEqual([{ kind: "first_month", net_cents: 26000 }, { kind: "renewal", net_cents: 26000 }]);
    expect(mail).toHaveLength(0);
  });

  it("invoice.paid before checkout.completed still ends with one order and access", async () => {
    const { result } = await tool({ action: "link", item: "weekly-coaching", email: "client@example.com" });
    const done = complete((await pay(result)).session);
    await hook("invoice.paid", invoice(done.subscription, 26000, "subscription_create", 1_800_100_000));
    await hook("checkout.session.completed", done);
    expect(await orders()).toHaveLength(1);
    expect((await row()).paid_through).toBeTruthy();
  });

  it("founding retainer: $500 for 3 months through a coupon, $750 after", async () => {
    const { result } = await tool({ action: "link", item: "partner", pricing: "founding", email: "client@example.com" });
    const { session } = await pay(result);
    expect(session.params.line_items[0].price_data.unit_amount).toBe(75000);
    expect(Object.values(coupons)[0]).toMatchObject({ amount_off: 25000, duration: "repeating", duration_in_months: 3 });
    expect(session.params).not.toHaveProperty("allow_promotion_codes");
  });

  it("the 2-payment plan stops itself after the second payment, without a 'client cancelled' alert", async () => {
    const { sub } = await subscribe("build-it", "installment");
    expect(subs[sub].cancel_at_period_end).toBe(false);
    await hook("invoice.paid", invoice(sub, 105000, "subscription_cycle", 1_802_700_000));
    expect(subs[sub].cancel_at_period_end).toBe(true);
    await hook("customer.subscription.updated", subs[sub]);
    expect(await alerts()).toEqual([]);
  });

  it("failed renewal, cancellation and end each alert the owner once", async () => {
    const { sub } = await subscribe();
    const failed = invoice(sub, 0, "subscription_cycle", 1, { status: "open", amount_due: 26000 });
    await hook("invoice.payment_failed", failed);
    await hook("invoice.payment_failed", failed);
    subs[sub].cancel_at_period_end = true;
    await hook("customer.subscription.updated", subs[sub]);
    subs[sub].status = "canceled";
    await hook("customer.subscription.deleted", subs[sub]);
    expect(await alerts()).toEqual(["invoice_failed", "subscription_canceling", "subscription_ended"]);
    expect(toOwner()).toHaveLength(3);
    expect(await row()).toMatchObject({ status: "canceled" });
  });

  it("refunding a coaching month ends the plan; refunding a retainer month asks the owner", async () => {
    const a = await subscribe();
    await hook("charge.refunded", refundedCharge(a.first.payments.data[0].payment.payment_intent, { metadata: {}, amount_refunded: 26000 }));
    expect(subs[a.sub].status).toBe("canceled");
    expect((await orders())[0].status).toBe("refunded");
    const b = await subscribe("partner-pro");
    await hook("charge.refunded", refundedCharge(b.first.payments.data[0].payment.payment_intent, { metadata: {}, amount_refunded: 200000 }));
    expect(subs[b.sub].status).toBe("active");
    expect(await alerts()).toContain("refund_subscription_active");
  });

  it("ignores another product's subscriptions, invoices and refunds in the same Stripe account", async () => {
    subs.sub_x = { ...subs.sub_x, id: "sub_x", metadata: {}, customer: "cus", items: { data: [] } };
    const inv = invoice("sub_x", 500, "subscription_create", 1);
    expect(await hook("invoice.paid", inv)).toBe(200);
    expect(await hook("customer.subscription.updated", subs.sub_x)).toBe(200);
    expect(await hook("charge.refunded", refundedCharge("pi_elsewhere", { metadata: {} }))).toBe(200);
    expect(await pg.all("select 1 from public.subscriptions union all select 1 from public.pending_refunds")).toEqual([]);
  });
});

describe("when things go wrong", () => {
  it("a refund that beats its order: order is born refunded and the buyer gets no welcome", async () => {
    const s = checkoutSession();
    await hook("charge.refunded", refundedCharge(s.payment_intent as string));
    await hook("checkout.session.completed", s);
    expect(await orders()).toMatchObject([{ status: "refunded", amount_refunded: 49700 }]);
    expect(mail.filter((m) => m.to === "buyer@example.com")).toHaveLength(0);
  });

  it("a partial refund keeps the order and lowers the net", async () => {
    const s = checkoutSession();
    await hook("checkout.session.completed", s);
    await hook("charge.refunded", refundedCharge(s.payment_intent as string, { refunded: false, amount_refunded: 10000 }));
    expect(await pg.all("select net_cents from public.payment_ledger")).toEqual([{ net_cents: 39700 }]);
    expect((await orders())[0].status).toBe("paid");
  });

  it("a buyer address Resend refuses: Stripe isn't asked to retry, the owner is told once", async () => {
    refuse = "buyer@example.com";
    const s = checkoutSession();
    expect(await hook("checkout.session.completed", s)).toBe(200);
    expect(await hook("checkout.session.completed", s)).toBe(200);
    expect(await alerts()).toEqual(["welcome_undeliverable"]);
    expect(toOwner()).toHaveLength(2); // new order + undeliverable
  });

  it("disputes alert the owner with the deadline", async () => {
    const d = { id: "dp_1", amount: 39700, currency: "usd", reason: "product_not_received", status: "needs_response", livemode: false, payment_intent: "pi_1", evidence_details: { due_by: 1_800_000_000 } };
    await hook("charge.dispute.created", d);
    expect(toOwner()[0].text).toMatch(/Answer by: 2027-01-15/);
  });

  it("an unmatched payment is kept, then resolved into a normal order", async () => {
    const s = checkoutSession({ metadata: { site: "redoakllc.tech", offer: "old-offer", price_kind: "full" } });
    sessions[s.id] = s;
    await hook("checkout.session.completed", s);
    expect(await orders()).toHaveLength(0);
    expect((await tool({ action: "resolve", session: s.id, item: "jumpstart", kind: "full" })).ok).toBe(true);
    expect(await orders()).toMatchObject([{ offer: "jumpstart" }]);
    expect((await tool({ action: "exceptions" })).result).toEqual([]);
  });

  it("reconcile recovers a sale, renewal and refund whose webhooks never arrived, then is a no-op", async () => {
    const { result } = await tool({ action: "link", item: "weekly-coaching", email: "client@example.com" });
    const sub = complete((await pay(result)).session);
    invoice(sub.subscription, 26000, "subscription_create", 1_800_100_000);
    const { result: l2 } = await tool({ action: "link", item: "jumpstart", email: "client@example.com" });
    const one = complete((await pay(l2)).session);
    charges.ch_1 = refundedCharge(one.payment_intent, { id: "ch_1" });
    refunds = [{ charge: "ch_1", status: "succeeded" }];
    const { result: r } = await tool({ action: "reconcile" });
    expect(r).toMatchObject({ checked: { sessions: 2, invoices: 1, refunds: 1 }, problems: [] });
    expect((await orders()).map((o) => [o.offer, o.status]).sort()).toEqual([["jumpstart", "refunded"], ["weekly-coaching", "paid"]]);
    const sent = mail.length;
    await tool({ action: "reconcile" });
    expect(mail).toHaveLength(sent);
  });

  it("revenue groups by division and offer", async () => {
    for (const item of ["jumpstart", "website-launch"]) {
      const { result } = await tool({ action: "link", item, part: "full", email: "client@example.com" });
      await hook("checkout.session.completed", complete((await pay(result)).session));
    }
    const { result } = await tool({ action: "revenue", month: new Date().toISOString().slice(0, 7) });
    expect(result.rows.map((r: any) => r.division).sort()).toEqual(["ai", "build"]);
  });

  it("clients and visitors can't read any payment table", async () => {
    const { uid } = await pg.user("client@example.com");
    for (const t of ["payment_requests", "subscription_payments", "pending_refunds", "payment_exceptions", "payment_alerts", "payment_ledger"]) {
      for (const who of ["anon", { uid }] as const) expect(await pg.fails(who, `select * from public.${t}`)).toMatch(/permission denied/);
    }
  });
});
