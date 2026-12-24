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

/** `sid` is a session from signIn(); without one, a password session is opened on first use. */
export type Who = "postgres" | "anon" | "service_role" | { uid: string; sid?: string };

export async function freshDb() {
  const pg = new PGlite();
  await pg.exec(read("tests/db/supabase-shim.sql"));
  for (const m of migrations) await pg.exec(read(`supabase/migrations/${m}`));
  for (const s of seeds) await pg.exec(read(`supabase/seed/${s}`));

  const defaultSession = new Map<string, string>();
  const methods = new Map<string, string>(); // a token keeps its claims after its session is deleted

  /** Open a session the way Supabase does: with the password, or from an emailed link. */
  async function signIn(uid: string, method: "password" | "otp") {
    const sid = (await pg.query<{ id: string }>(`insert into auth.sessions (user_id) values ($1) returning id`, [uid])).rows[0].id;
    await pg.query(`insert into auth.mfa_amr_claims values ($1, $2)`, [sid, method]);
    methods.set(sid, method);
    return { uid, sid };
  }

  /** Run one statement as `who` inside a transaction that is always rolled back for roles. */
  async function as<T = Record<string, unknown>>(who: Who, sql: string, params: unknown[] = []): Promise<T[]> {
    if (who === "postgres") return (await pg.query<T>(sql, params)).rows;
    const role = typeof who === "string" ? who : "authenticated";
    const sub = typeof who === "string" ? "" : who.uid;
    let claims = "";
    if (typeof who !== "string") {
      if (!who.sid) who.sid = defaultSession.get(who.uid) ?? (await signIn(who.uid, "password")).sid;
      defaultSession.set(who.uid, defaultSession.get(who.uid) ?? who.sid);
      const amr = (await pg.query<{ method: string }>(`select authentication_method as method from auth.mfa_amr_claims where session_id = $1`, [who.sid])).rows;
      claims = JSON.stringify({ sub, session_id: who.sid, amr: amr.length ? amr : [{ method: methods.get(who.sid) }] });
    }
    return pg.transaction(async (tx) => {
      await tx.query(`select set_config('request.jwt.claim.sub', $1, true)`, [sub]);
      await tx.query(`select set_config('request.jwt.claims', $1, true)`, [claims]);
      await tx.exec(`set local role ${role}`);
      return (await tx.query<T>(sql, params)).rows;
    });
  }

  /**
   * Create an auth user with a password. Supabase stamps email_confirmed_at on everyone;
   * `confirmed` means they also opened the emailed link (confirm_my_email()).
   */
  async function user(email: string, { confirmed = true, owner = false } = {}) {
    const [{ id }] = await as<{ id: string }>(
      "postgres",
      `insert into auth.users (email, email_confirmed_at, encrypted_password) values ($1, now(), 'hash') returning id`,
      [email],
    );
    if (confirmed) await confirm({ uid: id });
    if (owner) await as("postgres", `update public.profiles set role = 'owner' where id = $1`, [id]);
    return { uid: id };
  }

  /** Open the emailed link in a browser already signed in with the password. */
  async function confirm(who: { uid: string }) {
    const pw = await signIn(who.uid, "password");
    const link = await signIn(who.uid, "otp");
    return (await as<{ r: string }>(link, `select public.confirm_my_email($1) as r`, [pw.sid]))[0].r;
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

  return { pg, as, user, signIn, confirm, order, config, fails };
}
