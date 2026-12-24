// POST /api/payments/admin: the owner's payment tools, called by `npm run payments`
// (scripts/payments/admin.ts). Runs on the server so the Stripe and database keys never have to
// be on a laptop. Off until PAYMENTS_ADMIN_SECRET (32+ characters) is set.
//
// Nothing here charges a card or emails a client by itself. `reconcile` finishes emails that an
// already-paid order is owed.

import { createHash, timingSafeEqual } from "node:crypto";
import type { APIRoute } from "astro";
import { getSecret } from "astro:env/server";
import { findPayable } from "@/lib/payable";
import { db } from "@/lib/server/db";
import { liveMode } from "@/lib/server/env";
import { onCheckoutSession } from "@/lib/server/fulfill";
import { errorRef, logEvent } from "@/lib/server/problem";
import { reconcile } from "@/lib/server/reconcile";
import { createRequest, RequestError, requestState, voidRequest, type NewRequest, type PaymentRequest } from "@/lib/server/requests";
import { stripe } from "@/lib/server/stripe";

export const prerender = false;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });

const sha = (s: string) => createHash("sha256").update(s).digest();

function authorized(request: Request): boolean {
  const secret = getSecret("PAYMENTS_ADMIN_SECRET") ?? "";
  if (secret.length < 32) return false;
  const given = /^Bearer (.+)$/.exec(request.headers.get("authorization") ?? "")?.[1] ?? "";
  return timingSafeEqual(sha(given), sha(secret));
}

const view = (r: PaymentRequest, origin: string) => ({
  id: r.id,
  url: `${origin}/pay/${r.token}`,
  item: r.item,
  part: r.part,
  amount_cents: r.intro_cents ?? r.amount_cents,
  then_cents: r.intro_cents ? r.amount_cents : undefined,
  total_cents: r.total_cents,
  email: r.email,
  status: requestState(r),
  expires_at: r.expires_at,
  test: !r.livemode,
});

type Body = NewRequest & { action?: string; id?: string; days?: number; month?: string; session?: string; kind?: string };

async function run(body: Body, origin: string): Promise<unknown> {
  switch (body.action) {
    case "link":
      return view(await createRequest(body), origin);

    case "links": {
      const { data, error } = await db().from("payment_requests").select("*").eq("livemode", liveMode()).order("created_at", { ascending: false }).limit(50);
      if (error) throw new Error(error.message);
      return (data as PaymentRequest[]).map((r) => view(r, origin));
    }

    case "void": {
      const r = await voidRequest(body.id ?? "");
      if (r.stripe_session_id) {
        const s = await stripe().checkout.sessions.retrieve(r.stripe_session_id);
        if (s.status === "open") await stripe().checkout.sessions.expire(s.id);
        if (s.status === "complete") return { ...view(r, origin), warning: "This link was already paid or is clearing. Check Stripe." };
      }
      return view(r, origin);
    }

    case "reconcile":
      return reconcile(body.days ?? 7);

    case "revenue": {
      if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(body.month ?? "")) throw new RequestError("month looks like 2027-01");
      const [y, m] = body.month!.split("-").map(Number);
      const { data, error } = await db()
        .from("payment_ledger")
        .select("division, offer, gross_cents, refunded_cents, net_cents")
        .eq("livemode", liveMode())
        .gte("paid_at", new Date(Date.UTC(y, m - 1, 1)).toISOString())
        .lt("paid_at", new Date(Date.UTC(y, m, 1)).toISOString())
        .limit(1000);
      if (error) throw new Error(error.message);
      const totals = new Map<string, { division: string; offer: string; payments: number; gross_cents: number; refunded_cents: number; net_cents: number }>();
      for (const r of data ?? []) {
        const t = totals.get(`${r.division}/${r.offer}`) ?? { division: r.division, offer: r.offer, payments: 0, gross_cents: 0, refunded_cents: 0, net_cents: 0 };
        t.payments++;
        t.gross_cents += r.gross_cents;
        t.refunded_cents += r.refunded_cents;
        t.net_cents += r.net_cents;
        totals.set(`${r.division}/${r.offer}`, t);
      }
      return { month: body.month, test: !liveMode(), truncated: (data?.length ?? 0) === 1000, rows: [...totals.values()] };
    }

    case "exceptions": {
      const { data, error } = await db().from("payment_exceptions").select("*").eq("livemode", liveMode()).is("resolved_at", null).order("created_at", { ascending: false });
      if (error) throw new Error(error.message);
      return data;
    }

    case "resolve": {
      if (!findPayable(body.item)) throw new RequestError("item must be a known slug");
      if (!["full", "founding", "installment", "deposit", "final"].includes(body.kind ?? "")) throw new RequestError("kind is full, founding, installment, deposit or final");
      const { data: open, error } = await db().from("payment_exceptions").select("stripe_session_id").eq("stripe_session_id", body.session ?? "").is("resolved_at", null).maybeSingle();
      if (error) throw new Error(error.message);
      if (!open) throw new RequestError("No open exception for that session");
      const s = await stripe().checkout.sessions.retrieve(body.session!);
      s.metadata = { ...s.metadata, offer: body.item!, price_kind: body.kind!, division: findPayable(body.item)!.division };
      await onCheckoutSession(s, "resolve");
      const done = await db().from("payment_exceptions").update({ resolved_at: new Date().toISOString(), resolution: `${body.item} (${body.kind})` }).eq("stripe_session_id", s.id);
      if (done.error) throw new Error(done.error.message);
      return { resolved: s.id };
    }

    default:
      throw new RequestError("Unknown action");
  }
}

export const POST: APIRoute = async ({ request, url }) => {
  if (!authorized(request)) return json({ error: "unauthorized" }, 401);
  let body: Body;
  try {
    body = await request.json();
  } catch {
    return json({ error: "body must be JSON" }, 400);
  }
  try {
    return json({ ok: true, result: await run(body, url.origin) });
  } catch (e) {
    if (e instanceof RequestError || e instanceof RangeError) return json({ error: e.message }, 400);
    const ref = errorRef();
    logEvent("error", { code: "PAYMENTS_ADMIN_FAILED", step: String(body?.action).slice(0, 20), ref, fix: String((e as Error).message).slice(0, 200) });
    return json({ error: `failed, ref ${ref}`, detail: String((e as Error).message).slice(0, 200) }, 500);
  }
};
