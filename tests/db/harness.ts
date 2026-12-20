// Offline Postgres for database and RLS tests: PGlite (Postgres in WASM) + a Supabase shim,
// then every file in supabase/migrations in order, then the seed. Queries run as the real
// roles (anon, authenticated with a JWT subject, service_role), so RLS and grants apply.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";

const root = join(import.meta.dirname, "..", "..");
const read = (p: string) => readFileSync(join(root, p), "utf8");
const migrations = readdirSync(join(root, "supabase/migrations")).filter((f) => f.endsWith(".sql")).sort();
const seeds = readdirSync(join(root, "supabase/seed")).filter((f) => f.endsWith(".sql")).sort();

export type Who = "postgres" | "anon" | "service_role" | { uid: string };

export async function freshDb() {
  const pg = new PGlite();
  await pg.exec(read("tests/db/supabase-shim.sql"));
  for (const m of migrations) await pg.exec(read(`supabase/migrations/${m}`));
  for (const s of seeds) await pg.exec(read(`supabase/seed/${s}`));

  /** Run one statement as `who` inside a transaction that is always rolled back for roles. */
  async function as<T = Record<string, unknown>>(who: Who, sql: string, params: unknown[] = []): Promise<T[]> {
    if (who === "postgres") return (await pg.query<T>(sql, params)).rows;
    const role = typeof who === "string" ? who : "authenticated";
    const sub = typeof who === "string" ? "" : who.uid;
    return pg.transaction(async (tx) => {
      await tx.query(`select set_config('request.jwt.claim.sub', $1, true)`, [sub]);
      await tx.exec(`set local role ${role}`);
      return (await tx.query<T>(sql, params)).rows;
    });
  }

  /** Create an auth user (fires the profile and binding triggers). */
  async function user(email: string, { confirmed = true, owner = false } = {}) {
    const [{ id }] = await as<{ id: string }>(
      "postgres",
      `insert into auth.users (email, email_confirmed_at) values ($1, $2) returning id`,
      [email, confirmed ? new Date().toISOString() : null],
    );
    if (owner) await as("postgres", `update public.profiles set role = 'owner' where id = $1`, [id]);
    return { uid: id };
  }

  let n = 0;
  /** Insert an order the way the webhook does (service role). */
  async function order(o: { offer: string; email: string; status?: string; livemode?: boolean; created_at?: string; gift_recipient_email?: string; gift_released_at?: string }) {
    const [{ id }] = await as<{ id: string }>(
      "service_role",
      `insert into public.orders (stripe_session_id, livemode, offer, price_kind, amount_total, email, status, created_at, gift_recipient_email, gift_released_at)
       values ($1, $2, $3, 'full', 100, $4, $5, coalesce($6::timestamptz, now()), $7, $8) returning id`,
      [`cs_test_${++n}`, o.livemode ?? false, o.offer, o.email, o.status ?? "paid", o.created_at ?? null, o.gift_recipient_email ?? null, o.gift_released_at ?? null],
    );
    return id;
  }

  async function config(c: { members_open?: boolean; require_livemode?: boolean; intake_required_keys?: string[] }) {
    await as(
      "service_role",
      `update public.app_config set members_open = coalesce($1, members_open), require_livemode = coalesce($2, require_livemode),
        intake_required_keys = coalesce($3, intake_required_keys) where id`,
      [c.members_open ?? null, c.require_livemode ?? null, c.intake_required_keys ?? null],
    );
  }

  /** Expect a statement to fail; returns the error message. */
  async function fails(who: Who, sql: string, params: unknown[] = []) {
    try {
      await as(who, sql, params);
    } catch (e) {
      return (e as Error).message;
    }
    throw new Error(`expected failure: ${sql}`);
  }

  return { pg, as, user, order, config, fails };
}
