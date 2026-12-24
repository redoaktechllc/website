// In-memory stand-in for the Supabase tables the payment code uses: orders, payment_exceptions,
// pending_refunds. Implements the query-builder calls src/lib/server/fulfill.ts makes:
// upsert(ignoreDuplicates); select().eq().single()/maybeSingle(); update().eq().is().in().or().select();
// and rpc("record_paid_order" | "record_refund") with the same outcomes as the SQL functions in
// supabase/migrations/20261223120000_payments_complete.sql (tests/db and tests/server/business.test.ts run the real ones).
// Filters run when the query is awaited, like PostgREST. Unique keys match the real tables.
import type { OrderRow } from "@/lib/server/db";

type Row = Record<string, any> & { id?: string };
type Result<T> = { data: T; error: { message: string } | null };
type Filter = (r: Row) => boolean;
type Table = "orders" | "payment_exceptions" | "pending_refunds" | "payment_alerts";

const ORDER_DEFAULTS = {
  status: "paid",
  welcome_email_at: null,
  kit_tagged_at: null,
  owner_alerted_at: null,
  payment_failed_email_at: null,
  welcome_email_started_at: null,
  owner_alert_started_at: null,
  payment_failed_email_started_at: null,
  payment_request_id: null,
  amount_refunded: 0,
} as const;
const EXCEPTION_DEFAULTS = { metadata: {}, resolved_at: null, resolution: null };
const PENDING_DEFAULTS = { consumed_at: null, order_id: null };
const ALERT_DEFAULTS = { started_at: null, alerted_at: null };

/** Parse the subset of PostgREST `or=(…)` fulfill.ts sends: "col.is.null,col.lt.<iso>". */
function orFilter(expr: string): Filter {
  const parts = expr.split(",").map((p) => {
    const [col, op, ...rest] = p.split(".");
    const val = rest.join(".");
    if (op === "is" && val === "null") return (r: Row) => r[col] == null;
    if (op === "lt") return (r: Row) => r[col] != null && String(r[col]) < val;
    throw new Error(`fake db: unsupported or() part ${p}`);
  });
  return (r) => parts.some((f) => f(r));
}

export function createFakeDb() {
  const orders: (Partial<OrderRow> & { id: string })[] = [];
  const exceptions: Row[] = [];
  const pendingRefunds: Row[] = [];
  const alerts: Row[] = [];
  const tables: Record<Table, Row[]> = { orders, payment_exceptions: exceptions, pending_refunds: pendingRefunds, payment_alerts: alerts };
  const uniqueKey: Record<Table, string> = { orders: "stripe_session_id", payment_exceptions: "stripe_session_id", pending_refunds: "payment_intent", payment_alerts: "key" };
  let nextId = 1;
  let failNext: string | null = null;
  const failUpdates = new Map<string, string>();
  const failRpcs = new Map<string, string>();
  const calls: string[] = [];

  const takeFailure = () => {
    const f = failNext;
    failNext = null;
    return f ? { message: f } : null;
  };
  const tick = () => Promise.resolve();

  class Query implements PromiseLike<Result<any>> {
    private filters: Filter[] = [];
    private returning = false;
    constructor(
      private table: Table,
      private kind: "select" | "update",
      private patch?: Row,
    ) {}
    eq(col: string, val: unknown) {
      this.filters.push((r) => r[col] === val);
      return this;
    }
    is(col: string, val: null) {
      this.filters.push((r) => r[col] == val);
      return this;
    }
    in(col: string, vals: unknown[]) {
      this.filters.push((r) => vals.includes(r[col]));
      return this;
    }
    or(expr: string) {
      this.filters.push(orFilter(expr));
      return this;
    }
    select(_cols?: string) {
      this.returning = true;
      return this;
    }
    private run(): Result<any> {
      calls.push(`${this.kind}:${this.table}`);
      const error = takeFailure();
      if (error) return { data: null, error };
      if (this.kind === "update") {
        for (const key of Object.keys(this.patch ?? {})) {
          const msg = failUpdates.get(key);
          if (msg) {
            failUpdates.delete(key);
            return { data: null, error: { message: msg } };
          }
        }
      }
      const hit = tables[this.table].filter((o) => this.filters.every((f) => f(o)));
      if (this.kind === "update") for (const o of hit) Object.assign(o, this.patch);
      return { data: this.kind === "select" || this.returning ? hit.map((o) => ({ ...o })) : null, error: null };
    }
    async single<T>(): Promise<Result<T | null>> {
      await tick();
      const res = this.run();
      if (res.error) return res;
      if (res.data.length !== 1) return { data: null, error: { message: `expected 1 row, got ${res.data.length}` } };
      return { data: res.data[0] as T, error: null };
    }
    async maybeSingle<T>(): Promise<Result<T | null>> {
      await tick();
      const res = this.run();
      if (res.error) return res;
      if (res.data.length > 1) return { data: null, error: { message: `expected 0 or 1 rows, got ${res.data.length}` } };
      return { data: (res.data[0] as T) ?? null, error: null };
    }
    then<A = Result<any>, B = never>(
      ok?: ((v: Result<any>) => A | PromiseLike<A>) | null,
      bad?: ((e: unknown) => B | PromiseLike<B>) | null,
    ): PromiseLike<A | B> {
      // Yield first, like a network call, so concurrent deliveries interleave.
      return tick()
        .then(() => this.run())
        .then(ok, bad);
    }
  }

  function insert(table: Table, row: Row) {
    const now = new Date().toISOString();
    if (table === "orders") orders.push({ ...ORDER_DEFAULTS, created_at: now, ...row, id: `order_${nextId++}` } as any);
    if (table === "payment_exceptions") exceptions.push({ ...EXCEPTION_DEFAULTS, created_at: now, ...row, id: `exc_${nextId++}` });
    if (table === "payment_alerts") alerts.push({ ...ALERT_DEFAULTS, created_at: now, ...row });
    if (table === "pending_refunds") pendingRefunds.push({ ...PENDING_DEFAULTS, received_at: now, ...row });
  }

  function from(table: string) {
    if (!(table in tables)) throw new Error(`fake db: unknown table ${table}`);
    const t = table as Table;
    return {
      async upsert(row: Row, opts: { onConflict: string; ignoreDuplicates: boolean }): Promise<Result<null>> {
        await tick();
        calls.push(`upsert:${t}`);
        const error = takeFailure();
        if (error) return { data: null, error };
        if (opts.onConflict !== uniqueKey[t] || !opts.ignoreDuplicates) throw new Error("fake db: unsupported upsert");
        const key = uniqueKey[t];
        if (!tables[t].some((o) => o[key] === row[key])) insert(t, row);
        return { data: null, error: null };
      },
      select(_cols: string) {
        return new Query(t, "select");
      },
      update(patch: Row) {
        return new Query(t, "update", patch);
      },
    };
  }

  // Same contract as the SQL functions. JS runs each body without yielding, which is the
  // serialization the advisory lock gives the real ones.
  const rpcs: Record<string, (args: any) => unknown> = {
    record_paid_order({ o }: { o: Row }) {
      const pi = o.stripe_payment_intent || null;
      const existing = orders.find((x) => x.stripe_session_id === o.stripe_session_id);
      if (existing) return [{ order_id: existing.id, outcome: "exists", status: existing.status }];
      if (pi && orders.some((x) => x.stripe_payment_intent === pi)) throw new Error(`payment intent ${pi} already recorded for another session`);
      const waiting = pi ? pendingRefunds.find((p) => p.payment_intent === pi && !p.consumed_at) : undefined;
      const status = waiting ? "refunded" : "paid";
      insert("orders", { ...o, stripe_payment_intent: pi, status });
      const row = orders[orders.length - 1];
      if (waiting) Object.assign(waiting, { consumed_at: new Date().toISOString(), order_id: row.id });
      return [{ order_id: row.id, outcome: waiting ? "created_refunded" : "created", status }];
    },
    record_refund({ pi, live, cents, is_full }: { pi: string; live: boolean; cents: number; is_full: boolean }) {
      const o = orders.find((x) => x.stripe_payment_intent === pi);
      if (o?.status === "paid") {
        o.amount_refunded = cents;
        if (is_full) o.status = "refunded";
        return is_full ? "refunded" : "partial";
      }
      if (o?.status === "refunded") return "already_refunded";
      if (o) return "not_paid";
      if (!pendingRefunds.some((p) => p.payment_intent === pi)) insert("pending_refunds", { payment_intent: pi, livemode: live, amount: cents, is_full });
      return "pending";
    },
  };

  async function rpc(name: string, args: Record<string, unknown>): Promise<Result<any>> {
    await tick();
    calls.push(`rpc:${name}`);
    const error = takeFailure();
    if (error) return { data: null, error };
    const injected = failRpcs.get(name);
    if (injected) {
      failRpcs.delete(name);
      return { data: null, error: { message: injected } };
    }
    const fn = rpcs[name];
    if (!fn) throw new Error(`fake db: unknown rpc ${name}`);
    try {
      return { data: fn(args), error: null };
    } catch (e) {
      return { data: null, error: { message: (e as Error).message } };
    }
  }

  return {
    client: { from, rpc },
    orders,
    exceptions,
    pendingRefunds,
    alerts,
    /** Every query, in order ("rpc:record_refund", "update:orders", …). */
    calls,
    /** The next query returns this error message instead of running. */
    failNextQuery(message: string) {
      failNext = message;
    },
    /** The next update that writes `column` fails with this message. */
    failNextUpdate(column: string, message = "connection reset") {
      failUpdates.set(column, message);
    },
    /** The next call of this rpc fails with this message. */
    failNextRpc(name: string, message = "connection reset") {
      failRpcs.set(name, message);
    },
  };
}
