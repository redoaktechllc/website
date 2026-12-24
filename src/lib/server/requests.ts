// Private pay links: how anything agreed on a call gets paid (coaching plan, retainer, Sprint
// deposit, website…). The owner makes a link with `npm run payments -- link …`; the client opens
// /pay/<token> and pays through the same checkout, webhook and emails as the site's buy buttons.
//
// The price is fixed when the link is made, from src/lib/payable.ts. A link works once, expires,
// and is bound to the client's email. Test links can't be paid live, or live ones in test.

import { randomBytes } from "node:crypto";
import { productIdFor, type CheckoutPlan } from "@/lib/checkout";
import { validEmail } from "@/lib/email-address";
import { AUDIT_CREDIT_DAYS, findPayable, quote, type Division, type Part, type PriceKind } from "@/lib/payable";
import { site } from "@/lib/site";
import { db, type OrderRow } from "./db";
import { liveMode } from "./env";

export interface PaymentRequest {
  id: string;
  token: string;
  livemode: boolean;
  item: string;
  division: Division;
  part: Part;
  price_kind: PriceKind;
  recurring: boolean;
  amount_cents: number;
  intro_cents: number | null;
  total_cents: number;
  email: string;
  name: string | null;
  status: "open" | "paid" | "void";
  expires_at: string;
  stripe_session_id: string | null;
  order_id: string | null;
  deposit_request_id: string | null;
  credit_order_id: string | null;
  created_at: string;
}

/** An error whose message is safe and useful to show the owner. */
export class RequestError extends Error {}

export const payUrl = (token: string) => `${site.canonicalUrl}/pay/${token}`;

const TOKEN = /^[A-Za-z0-9_-]{32,64}$/;
export const MAX_DAYS = 60;

export interface NewRequest {
  item?: string;
  email?: string;
  name?: string;
  part?: string;
  pricing?: string;
  amount?: number;
  days?: number;
  /** Credit the client's paid Audit toward a Sprint. */
  auditCredit?: boolean;
  /** Make the final payment for this paid deposit (its request id). Everything else is copied from it. */
  depositId?: string;
}

async function insert(row: Record<string, unknown>, days = 14): Promise<PaymentRequest> {
  if (!Number.isInteger(days) || days < 1 || days > MAX_DAYS) throw new RequestError(`days must be 1 to ${MAX_DAYS}`);
  const { data, error } = await db()
    .from("payment_requests")
    .insert({ ...row, token: randomBytes(24).toString("base64url"), livemode: liveMode(), expires_at: new Date(Date.now() + days * 86_400_000).toISOString() })
    .select("*")
    .single<PaymentRequest>();
  if (error?.code === "23505") {
    throw new RequestError("deposit_request_id" in row ? "That deposit already has a final payment link. Void it first to make a new one." : "That Audit was already credited to another link. Void that one first.");
  }
  if (error || !data) throw new Error(`payment request insert failed: ${error?.message ?? "no row"}`);
  return data;
}

export async function createRequest(input: NewRequest, now = new Date()): Promise<PaymentRequest> {
  if (input.depositId) return createFinal(input.depositId, input.days);
  const email = validEmail(input.email);
  if (!email) throw new RequestError("A valid client email is required");

  let credit: Pick<OrderRow, "id" | "amount_total"> | null = null;
  if (input.auditCredit) {
    const since = new Date(now.getTime() - AUDIT_CREDIT_DAYS * 86_400_000).toISOString();
    const { data, error } = await db()
      .from("orders")
      .select("id, amount_total, email, created_at")
      .eq("offer", "audit")
      .eq("status", "paid")
      .eq("livemode", liveMode())
      .gte("created_at", since)
      .order("created_at", { ascending: false });
    if (error) throw new Error(`audit lookup failed: ${error.message}`);
    credit = (data ?? []).find((o) => o.email?.toLowerCase() === email.toLowerCase()) ?? null;
    if (!credit) throw new RequestError(`No paid Audit for that email in the last ${AUDIT_CREDIT_DAYS} days`);
  }

  let q;
  try {
    q = quote({ item: input.item ?? "", part: input.part, pricing: input.pricing, amount: input.amount, creditCents: credit?.amount_total }, now);
  } catch (e) {
    throw new RequestError((e as Error).message);
  }
  return insert(
    {
      item: q.item.slug,
      division: q.item.division,
      part: q.part,
      price_kind: q.priceKind,
      recurring: q.recurring,
      amount_cents: q.amountCents,
      intro_cents: q.introCents,
      total_cents: q.totalCents,
      email,
      name: input.name?.trim().slice(0, 100) || null,
      ...(credit ? { credit_order_id: credit.id } : {}),
    },
    input.days,
  );
}

async function createFinal(depositId: string, days?: number): Promise<PaymentRequest> {
  const { data: dep, error } = await db().from("payment_requests").select("*").eq("id", depositId).eq("livemode", liveMode()).maybeSingle<PaymentRequest>();
  if (error) throw new Error(`deposit lookup failed: ${error.message}`);
  if (!dep || dep.part !== "deposit") throw new RequestError("No deposit link with that id");
  if (dep.status !== "paid") throw new RequestError("The deposit hasn't been paid yet");
  return insert(
    {
      item: dep.item,
      division: dep.division,
      part: "final",
      price_kind: "final",
      recurring: false,
      amount_cents: dep.total_cents - dep.amount_cents,
      total_cents: dep.total_cents,
      email: dep.email,
      name: dep.name,
      deposit_request_id: dep.id,
    },
    days,
  );
}

export type RequestState = "open" | "paid" | "expired" | "void";
export const requestState = (r: PaymentRequest, now = new Date()): RequestState =>
  r.status !== "open" ? r.status : new Date(r.expires_at) <= now ? "expired" : "open";

/** The link's request in this deployment's mode, or null. */
export async function findRequest(token: unknown): Promise<PaymentRequest | null> {
  if (typeof token !== "string" || !TOKEN.test(token)) return null;
  const { data, error } = await db().from("payment_requests").select("*").eq("token", token).eq("livemode", liveMode()).maybeSingle<PaymentRequest>();
  if (error) throw new Error(`payment request read failed: ${error.message}`);
  return data;
}

export function planFromRequest(r: PaymentRequest): CheckoutPlan {
  const item = findPayable(r.item);
  if (!item) throw new Error(`payment request ${r.id} has unknown item ${r.item}`);
  return {
    offer: { slug: item.slug, name: item.name, pitch: item.pitch },
    division: r.division,
    part: r.part,
    priceKind: r.price_kind,
    amountCents: r.amount_cents,
    recurring: r.recurring,
    introCents: r.intro_cents,
    totalCents: r.total_cents,
    productId: productIdFor(item.slug, r.division),
    isGift: item.slug === "gift",
    requestId: r.id,
  };
}

/** Remember the newest checkout opened from a link, so the previous one can be closed. */
export async function rememberSession(id: string, sessionId: string): Promise<void> {
  const { error } = await db().from("payment_requests").update({ stripe_session_id: sessionId }).eq("id", id);
  if (error) throw new Error(`payment request update failed: ${error.message}`);
}

export async function voidRequest(id: string): Promise<PaymentRequest> {
  const { data, error } = await db().from("payment_requests").update({ status: "void" }).eq("id", id).eq("status", "open").select("*").maybeSingle<PaymentRequest>();
  if (error) throw new Error(`void failed: ${error.message}`);
  if (!data) throw new RequestError("No open link with that id");
  return data;
}
