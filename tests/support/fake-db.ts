// In-memory stand-in for the Supabase `orders` table. Implements the query-builder calls
// src/lib/server/fulfill.ts uses: upsert(ignoreDuplicates); select().eq().single();
// update().eq().is().in().or().select(). Filters run when the query is awaited, like
// PostgREST. Enforces the unique stripe_session_id the real table has.
import type { OrderRow } from "@/lib/server/db";

type Row = Partial<OrderRow> & { id: string };
type Result<T> = { data: T; error: { message: string } | null };
type Filter = (r: Row) => boolean;

const DEFAULTS = {
  status: "paid",
  welcome_email_at: null,
  kit_tagged_at: null,
  owner_alerted_at: null,
  payment_failed_email_at: null,
  welcome_email_started_at: null,
  owner_alert_started_at: null,
  payment_failed_email_started_at: null,
} as const;

/** Parse the subset of PostgREST `or=(…)` fulfill.ts sends: "col.is.null,col.lt.<iso>". */
function orFilter(expr: string): Filter {
  const parts = expr.split(",").map((p) => {
    const [col, op, ...rest] = p.split(".");
    const val = rest.join(".");
    if (op === "is" && val === "null") return (r: Row) => (r as any)[col] == null;
    if (op === "lt") return (r: Row) => (r as any)[col] != null && String((r as any)[col]) < val;
    throw new Error(`fake db: unsupported or() part ${p}`);
  });
  return (r) => parts.some((f) => f(r));
}

export function createFakeDb() {
  const orders: Row[] = [];
  let nextId = 1;
  let failNext: string | null = null;
  const failUpdates = new Map<string, string>();

  const takeFailure = () => {
    const f = failNext;
    failNext = null;
    return f ? { message: f } : null;
  };

  class Query implements PromiseLike<Result<any>> {
    private filters: Filter[] = [];
    private returning = false;
    constructor(
      private kind: "select" | "update",
      private patch?: Partial<OrderRow>,
    ) {}
    eq(col: string, val: unknown) {
      this.filters.push((r) => (r as any)[col] === val);
      return this;
    }
    is(col: string, val: null) {
      this.filters.push((r) => (r as any)[col] == val);
      return this;
    }
    in(col: string, vals: unknown[]) {
      this.filters.push((r) => vals.includes((r as any)[col]));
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
      const hit = orders.filter((o) => this.filters.every((f) => f(o)));
      if (this.kind === "update") for (const o of hit) Object.assign(o, this.patch);
      return { data: this.kind === "select" || this.returning ? hit.map((o) => ({ ...o })) : null, error: null };
    }
    async single<T>(): Promise<Result<T | null>> {
      await Promise.resolve();
      const res = this.run();
      if (res.error) return res;
      if (res.data.length !== 1) return { data: null, error: { message: `expected 1 row, got ${res.data.length}` } };
      return { data: res.data[0] as T, error: null };
    }
    then<A = Result<any>, B = never>(
      ok?: ((v: Result<any>) => A | PromiseLike<A>) | null,
      bad?: ((e: unknown) => B | PromiseLike<B>) | null,
    ): PromiseLike<A | B> {
      // Yield first, like a network call, so concurrent deliveries interleave.
      return Promise.resolve()
        .then(() => this.run())
        .then(ok, bad);
    }
  }

  function from(table: string) {
    if (table !== "orders") throw new Error(`fake db: unknown table ${table}`);
    return {
      async upsert(row: Partial<OrderRow>, opts: { onConflict: string; ignoreDuplicates: boolean }): Promise<Result<null>> {
        await Promise.resolve();
        const error = takeFailure();
        if (error) return { data: null, error };
        if (opts.onConflict !== "stripe_session_id" || !opts.ignoreDuplicates) throw new Error("fake db: unsupported upsert");
        if (!orders.some((o) => o.stripe_session_id === row.stripe_session_id)) {
          orders.push({ ...DEFAULTS, created_at: new Date().toISOString(), ...row, id: `order_${nextId++}` } as Row);
        }
        return { data: null, error: null };
      },
      select(_cols: string) {
        return new Query("select");
      },
      update(patch: Partial<OrderRow>) {
        return new Query("update", patch);
      },
    };
  }

  return {
    client: { from },
    orders,
    /** The next query returns this error message instead of running. */
    failNextQuery(message: string) {
      failNext = message;
    },
    /** The next update that writes `column` fails with this message. */
    failNextUpdate(column: keyof OrderRow, message = "connection reset") {
      failUpdates.set(column, message);
    },
  };
}
