// The Supabase client calls our payment code makes, run against the real migrations in PGlite as
// service_role. Unlike fake-db.ts, the SQL functions, constraints and grants are the real ones.
import { freshDb } from "../db/harness";

type Res<T = any> = { data: T; error: { message: string; code?: string } | null };

export async function createPgDb() {
  const h = await freshDb();
  const run = async (sql: string, params: unknown[]): Promise<Res<any[]>> => {
    try {
      return { data: await h.as("service_role", sql, params), error: null };
    } catch (e) {
      return { data: null as never, error: { message: (e as Error).message, code: (e as { code?: string }).code } };
    }
  };
  const val = (v: unknown) => (v !== null && typeof v === "object" ? JSON.stringify(v) : v);
  // Dates come back as Date objects from PGlite; PostgREST returns ISO strings.
  const plain = (r: any): Record<string, any> => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, v instanceof Date ? v.toISOString() : v]));

  class Query implements PromiseLike<Res> {
    private where: string[] = [];
    private tail = "";
    private returning: string | null = null;
    constructor(private table: string, private kind: "select" | "insert" | "update", private row: Record<string, unknown> = {}, private params: unknown[] = []) {}
    private p(v: unknown) {
      this.params.push(val(v));
      return `$${this.params.length}`;
    }
    select(cols: string) { this.returning = cols; return this; }
    eq(c: string, v: unknown) { this.where.push(`${c} = ${this.p(v)}`); return this; }
    gte(c: string, v: unknown) { this.where.push(`${c} >= ${this.p(v)}`); return this; }
    lt(c: string, v: unknown) { this.where.push(`${c} < ${this.p(v)}`); return this; }
    is(c: string, _v: null) { this.where.push(`${c} is null`); return this; }
    in(c: string, vs: unknown[]) { this.where.push(`${c} in (${vs.map((v) => this.p(v)).join(",")})`); return this; }
    or(expr: string) {
      this.where.push(`(${expr.split(",").map((x) => {
        const [c, op, ...rest] = x.split(".");
        return op === "is" ? `${c} is null` : `${c} < ${this.p(rest.join("."))}`;
      }).join(" or ")})`);
      return this;
    }
    order(c: string, o: { ascending: boolean }) { this.tail += ` order by ${c} ${o.ascending ? "asc" : "desc"}`; return this; }
    limit(n: number) { this.tail += ` limit ${n}`; return this; }
    private async exec(): Promise<Res<any[]>> {
      let sql: string;
      const keys = Object.keys(this.row);
      if (this.kind === "insert") sql = `insert into public.${this.table} (${keys.join(",")}) values (${keys.map((k) => this.p(this.row[k])).join(",")})`;
      else if (this.kind === "update") {
        const set = keys.map((k) => `${k} = ${this.p(this.row[k])}`).join(", ");
        sql = `update public.${this.table} set ${set}${this.where.length ? ` where ${this.where.join(" and ")}` : ""}`;
      } else sql = `select ${this.returning} from public.${this.table}${this.where.length ? ` where ${this.where.join(" and ")}` : ""}${this.tail}`;
      if (this.kind !== "select" && this.returning) sql += ` returning ${this.returning}`;
      const r = await run(sql, this.params);
      return r.error ? r : { data: r.data.map(plain), error: null };
    }
    async single() {
      const r = await this.exec();
      if (r.error) return r;
      return r.data.length === 1 ? { data: r.data[0], error: null } : { data: null, error: { message: `expected 1 row, got ${r.data.length}` } };
    }
    async maybeSingle() {
      const r = await this.exec();
      return r.error ? r : { data: r.data[0] ?? null, error: null };
    }
    then<A, B>(ok?: ((v: Res) => A | PromiseLike<A>) | null, bad?: ((e: unknown) => B | PromiseLike<B>) | null) {
      return this.exec().then(ok, bad);
    }
  }

  const client = {
    from: (table: string) => ({
      select: (cols: string) => new Query(table, "select").select(cols),
      insert: (row: Record<string, unknown>) => new Query(table, "insert", row),
      update: (row: Record<string, unknown>) => new Query(table, "update", row),
      upsert: async (row: Record<string, unknown>, o: { onConflict: string }) => {
        const keys = Object.keys(row).filter((k) => row[k] !== undefined);
        const r = await run(
          `insert into public.${table} (${keys.join(",")}) values (${keys.map((_, i) => `$${i + 1}`).join(",")}) on conflict (${o.onConflict}) do nothing`,
          keys.map((k) => val(row[k])),
        );
        return { data: null, error: r.error };
      },
    }),
    rpc: async (name: string, args: Record<string, unknown>) => {
      const keys = Object.keys(args);
      const r = await run(`select public.${name}(${keys.map((k, i) => `${k} => $${i + 1}`).join(", ")}) as out`, keys.map((k) => val(args[k])));
      return r.error ? r : { data: r.data[0]?.out ?? null, error: null };
    },
  };
  const all = async (sql: string, params: unknown[] = []) => (await h.as<any>("postgres", sql, params)).map(plain);
  return { ...h, client, all };
}
