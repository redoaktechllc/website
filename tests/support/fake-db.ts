// In-memory stand-in for the Supabase `orders` table. Implements only the query-builder
// calls src/lib/server/fulfill.ts uses: upsert(ignoreDuplicates), select().eq().single(),
// update().eq(). Enforces the unique stripe_session_id the real table has.
import type { OrderRow } from "@/lib/server/db";

type Row = Partial<OrderRow> & { id: string };
type Result<T> = { data: T; error: { message: string } | null };

export function createFakeDb() {
  const orders: Row[] = [];
  let nextId = 1;
  let failNext: string | null = null;

  const takeFailure = () => {
    const f = failNext;
    failNext = null;
    return f ? { message: f } : null;
  };

  function from(table: string) {
    if (table !== "orders") throw new Error(`fake db: unknown table ${table}`);
    return {
      async upsert(row: Partial<OrderRow>, opts: { onConflict: string; ignoreDuplicates: boolean }): Promise<Result<null>> {
        const error = takeFailure();
        if (error) return { data: null, error };
        if (opts.onConflict !== "stripe_session_id" || !opts.ignoreDuplicates) throw new Error("fake db: unsupported upsert");
        if (!orders.some((o) => o.stripe_session_id === row.stripe_session_id)) {
          orders.push({
            status: "paid",
            welcome_email_at: null,
            kit_tagged_at: null,
            owner_alerted_at: null,
            created_at: new Date().toISOString(),
            ...row,
            id: `order_${nextId++}`,
          });
        }
        return { data: null, error: null };
      },
      select(_cols: string) {
        return {
          eq(col: keyof OrderRow, val: unknown) {
            return {
              async single<T>(): Promise<Result<T | null>> {
                const error = takeFailure();
                if (error) return { data: null, error };
                const hit = orders.filter((o) => o[col] === val);
                if (hit.length !== 1) return { data: null, error: { message: `expected 1 row, got ${hit.length}` } };
                return { data: { ...hit[0] } as T, error: null };
              },
            };
          },
        };
      },
      update(patch: Partial<OrderRow>) {
        return {
          async eq(col: keyof OrderRow, val: unknown): Promise<Result<null> & { count: number }> {
            const error = takeFailure();
            if (error) return { data: null, error, count: 0 };
            const hit = orders.filter((o) => o[col] === val);
            for (const o of hit) Object.assign(o, patch);
            return { data: null, error: null, count: hit.length };
          },
        };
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
  };
}
