// Portal schema, grants and RLS (plan §12 "Database and RLS tests", acceptance #37–#41, D24).
// Runs offline in PGlite as the real roles. `npm run test:db`.
import { beforeEach, describe, expect, it } from "vitest";
import { freshDb } from "./harness";

let db: Awaited<ReturnType<typeof freshDb>>;
beforeEach(async () => {
  db = await freshDb();
});

const access = async (who: { uid: string }, at?: string) =>
  (await db.as<{ ok: boolean }>(who, at ? `select public.has_member_access($1) as ok` : `select public.has_member_access() as ok`, at ? [at] : []))[0].ok;
const lesson = async (who: { uid: string }, slug: string) => db.as(who, `select slug, body from public.get_lesson($1)`, [slug]);

describe("accounts and profiles", () => {
  it("creates a client profile for every new auth user", async () => {
    const a = await db.user("a@example.com");
    const rows = await db.as<{ role: string; email: string }>(a, `select role, email from public.profiles`);
    expect(rows).toEqual([{ role: "client", email: "a@example.com" }]);
  });

  it("lets a client rename themselves but not change role, email or session-one status", async () => {
    const a = await db.user("a@example.com");
    await db.as(a, `update public.profiles set display_name = 'Ana' where id = auth.uid()`);
    expect((await db.as<{ display_name: string }>(a, `select display_name from public.profiles`))[0].display_name).toBe("Ana");
    for (const col of ["role = 'owner'", "email = 'x@example.com'", "session_one_held_at = now()"]) {
      expect(await db.fails(a, `update public.profiles set ${col} where id = auth.uid()`)).toMatch(/permission denied/);
    }
  });

  it("hides other clients' profiles; the owner sees all", async () => {
    const a = await db.user("a@example.com");
    await db.user("b@example.com");
    const owner = await db.user("owner@example.com", { owner: true });
    expect(await db.as(a, `select id from public.profiles`)).toHaveLength(1);
    expect(await db.as(owner, `select id from public.profiles`)).toHaveLength(3);
  });

  it("keeps booking signups server-only", async () => {
    const a = await db.user("a@example.com");
    expect(await db.fails(a, `select 1 from public.booking_signups`)).toMatch(/permission denied/);
    await db.as("service_role", `insert into public.booking_signups (cal_booking_uid, email) values ('bk_1', 'a@example.com')`);
  });

  it("gives anon nothing", async () => {
    await db.user("a@example.com");
    for (const t of ["profiles", "orders", "subscriptions", "intake_responses", "lessons", "progress", "level_signoffs", "app_config", "booking_signups"]) {
      expect(await db.fails("anon", `select 1 from public.${t}`)).toMatch(/permission denied/);
    }
    expect(await db.fails("anon", `select public.has_member_access()`)).toMatch(/permission denied/);
  });
});

describe("purchase binding by confirmed email", () => {
  it("binds earlier orders when the buyer confirms the same email", async () => {
    await db.order({ offer: "jumpstart", email: "Buyer@Example.com" });
    const b = await db.user("buyer@example.com");
    expect(await db.as(b, `select offer from public.orders`)).toEqual([{ offer: "jumpstart" }]);
  });

  it("binds nothing for an unconfirmed email, then binds on confirmation", async () => {
    await db.order({ offer: "jumpstart", email: "buyer@example.com" });
    const b = await db.user("buyer@example.com", { confirmed: false });
    expect(await db.as(b, `select offer from public.orders`)).toHaveLength(0);
    await db.as("postgres", `update auth.users set email_confirmed_at = now() where id = $1`, [b.uid]);
    expect(await db.as(b, `select offer from public.orders`)).toHaveLength(1);
  });

  it("binds a purchase made after the account was confirmed (free account buys later)", async () => {
    const b = await db.user("buyer@example.com");
    await db.order({ offer: "jumpstart", email: "Buyer@Example.com" });
    expect(await db.as(b, `select offer from public.orders`)).toEqual([{ offer: "jumpstart" }]);
    await db.config({ members_open: true });
    expect((await db.as<{ ok: boolean }>(b, `select public.has_member_access() as ok`))[0].ok).toBe(true);
  });

  it("does not bind a later purchase to an unconfirmed account", async () => {
    const b = await db.user("buyer@example.com", { confirmed: false });
    await db.order({ offer: "jumpstart", email: "buyer@example.com" });
    expect(await db.as("postgres", `select user_id from public.orders`)).toEqual([{ user_id: null }]);
    await db.as("postgres", `update auth.users set email_confirmed_at = now() where id = $1`, [b.uid]);
    expect(await db.as(b, `select offer from public.orders`)).toHaveLength(1);
  });

  it("binds a later weekly subscription by confirmed email", async () => {
    const b = await db.user("sub@example.com");
    await db.as("service_role",
      `insert into public.subscriptions (email, stripe_subscription_id, offer, livemode, status, paid_through)
       values ('SUB@example.com', 'sub_late', 'weekly-coaching', false, 'active', now() + interval '30 days')`);
    expect(await db.as("postgres", `select user_id from public.subscriptions`)).toEqual([{ user_id: b.uid }]);
  });

  it("never shows another buyer's order and never exposes contact or login-link columns", async () => {
    await db.order({ offer: "jumpstart", email: "a@example.com" });
    const b = await db.user("b@example.com");
    expect(await db.as(b, `select id from public.orders`)).toHaveLength(0);
    const a = await db.user("a@example.com");
    for (const col of ["email", "phone", "login_link_payload", "login_link_hash", "gift_recipient_email"]) {
      expect(await db.fails(a, `select ${col} from public.orders`)).toMatch(/permission denied/);
    }
    expect(await db.fails(a, `update public.orders set status = 'paid'`)).toMatch(/permission denied/);
  });
});

describe("has_member_access()", () => {
  it("is false while membership is closed, except for the owner", async () => {
    await db.order({ offer: "jumpstart", email: "a@example.com" });
    const a = await db.user("a@example.com");
    const owner = await db.user("owner@example.com", { owner: true });
    expect(await access(a)).toBe(false);
    expect(await access(owner)).toBe(true);
    await db.config({ members_open: true });
    expect(await access(a)).toBe(true);
  });

  it("grants lifetime access for paid jumpstart and build-it only", async () => {
    await db.config({ members_open: true });
    const cases: [string, string, boolean][] = [
      ["jumpstart", "paid", true],
      ["build-it", "paid", true],
      ["jumpstart", "refunded", false],
      ["jumpstart", "payment_failed", false],
      ["coaching-session", "paid", false],
      ["audit", "paid", false],
      ["gift", "paid", false], // the buyer of a gift does not get access
    ];
    for (const [offer, status, want] of cases) {
      const email = `${offer}-${status}@example.com`;
      await db.order({ offer, status, email });
      expect([offer, status, await access(await db.user(email))]).toEqual([offer, status, want]);
    }
  });

  it("keeps lifetime access from another purchase after one is refunded", async () => {
    await db.config({ members_open: true });
    await db.order({ offer: "jumpstart", email: "a@example.com", status: "refunded" });
    await db.order({ offer: "build-it", email: "a@example.com" });
    expect(await access(await db.user("a@example.com"))).toBe(true);
  });

  it("drops sandbox purchases once require_livemode is on", async () => {
    await db.config({ members_open: true, require_livemode: true });
    await db.order({ offer: "jumpstart", email: "test@example.com", livemode: false });
    await db.order({ offer: "jumpstart", email: "live@example.com", livemode: true });
    expect(await access(await db.user("test@example.com"))).toBe(false);
    expect(await access(await db.user("live@example.com"))).toBe(true);
  });

  it("starts lifetime access at the purchase time", async () => {
    await db.config({ members_open: true });
    await db.order({ offer: "jumpstart", email: "a@example.com", created_at: "2027-01-10T12:00:00Z" });
    const a = await db.user("a@example.com");
    expect(await access(a, "2027-01-10T11:59:59Z")).toBe(false);
    expect(await access(a, "2027-01-10T12:00:00Z")).toBe(true);
  });

  it("gives a gift to its recipient only after the owner releases it", async () => {
    await db.config({ members_open: true });
    const gift = await db.order({ offer: "gift", email: "buyer@example.com", gift_recipient_email: "friend@example.com" });
    const friend = await db.user("friend@example.com");
    expect(await access(friend)).toBe(false);
    // Owner release (server, service role) sets the time and the recipient identity.
    await db.as("service_role", `update public.orders set gift_released_at = now(), gift_recipient_user_id = $2 where id = $1`, [gift, friend.uid]);
    expect(await access(friend)).toBe(true);
  });

  it("binds a released gift to a recipient who signs up later", async () => {
    await db.config({ members_open: true });
    await db.order({ offer: "gift", email: "buyer@example.com", gift_recipient_email: "late@example.com", gift_released_at: new Date().toISOString() });
    expect(await access(await db.user("late@example.com"))).toBe(true);
  });

  it("follows weekly paid_through with a 7-day past_due grace", async () => {
    await db.config({ members_open: true });
    const a = await db.user("a@example.com");
    const sub = (status: string) =>
      db.as("service_role",
        `insert into public.subscriptions (user_id, stripe_subscription_id, offer, livemode, status, paid_through)
         values ($1, 'sub_1', 'weekly-coaching', false, $2, '2027-02-01T00:00:00Z')
         on conflict (stripe_subscription_id) do update set status = excluded.status`, [a.uid, status]);
    await sub("active");
    expect(await access(a, "2027-02-01T00:00:00Z")).toBe(true);
    expect(await access(a, "2027-02-01T00:00:01Z")).toBe(false);
    await sub("past_due");
    expect(await access(a, "2027-02-08T00:00:00Z")).toBe(true);
    expect(await access(a, "2027-02-08T00:00:01Z")).toBe(false);
    for (const s of ["canceled", "unpaid", "incomplete", "incomplete_expired", "paused"]) {
      await sub(s);
      expect([s, await access(a, "2027-01-15T00:00:00Z")]).toEqual([s, false]);
    }
  });

  it("checks only the caller: has_member_access takes no user argument", async () => {
    const rows = await db.as<{ n: number }>("postgres",
      `select pronargs as n from pg_proc where proname = 'has_member_access' and pronamespace = 'public'::regnamespace`);
    expect(rows).toEqual([{ n: 1 }]); // just `at`
  });
});

describe("lessons: free tier, member tier and intake gate", () => {
  it("shows the outline to any account but no body, video or homework columns", async () => {
    const a = await db.user("a@example.com");
    expect(await db.as(a, `select slug from public.lessons order by level, sort_order`)).toHaveLength(4);
    for (const col of ["body", "video_url", "homework", "transcript"]) {
      expect(await db.fails(a, `select ${col} from public.lessons`)).toMatch(/permission denied/);
    }
  });

  it("opens free lessons to a free account and keeps member lessons closed", async () => {
    const free = await db.user("free@example.com");
    expect(await lesson(free, "how-ai-works")).toHaveLength(1);
    expect(await lesson(free, "choosing-ai-tools")).toHaveLength(0);
  });

  it("requires paid access AND a finished or waived intake for member lessons", async () => {
    await db.config({ members_open: true, intake_required_keys: ["goal"] });
    await db.order({ offer: "jumpstart", email: "a@example.com" });
    const a = await db.user("a@example.com");
    expect(await lesson(a, "choosing-ai-tools")).toHaveLength(0); // paid, no intake

    await db.as(a, `insert into public.intake_responses (user_id, answers) values (auth.uid(), '{"goal":"draft"}')`);
    expect(await lesson(a, "choosing-ai-tools")).toHaveLength(0); // draft only

    await db.as(a, `select public.submit_intake('{"goal":"Use AI at work"}')`);
    expect(await lesson(a, "choosing-ai-tools")).toHaveLength(1);
  });

  it("lets the owner waive intake on the server", async () => {
    await db.config({ members_open: true });
    await db.order({ offer: "jumpstart", email: "a@example.com" });
    const a = await db.user("a@example.com");
    await db.as("service_role", `insert into public.intake_responses (user_id, intake_waived_at) values ($1, now())`, [a.uid]);
    expect(await lesson(a, "choosing-ai-tools")).toHaveLength(1);
  });

  it("hides unpublished lessons from clients, not from the owner", async () => {
    await db.as("service_role", `update public.lessons set published = false where slug = 'how-ai-works'`);
    const a = await db.user("a@example.com");
    const owner = await db.user("owner@example.com", { owner: true });
    expect(await lesson(a, "how-ai-works")).toHaveLength(0);
    expect(await db.as(a, `select slug from public.lessons where slug = 'how-ai-works'`)).toHaveLength(0);
    expect(await lesson(owner, "how-ai-works")).toHaveLength(1);
  });
});

describe("intake", () => {
  it("accepts drafts, then submit makes it read-only", async () => {
    const a = await db.user("a@example.com");
    await db.as(a, `insert into public.intake_responses (user_id, answers) values (auth.uid(), '{"goal":"x"}')`);
    await db.as(a, `update public.intake_responses set answers = '{"goal":"y","tools":["ChatGPT"]}' where user_id = auth.uid()`);
    await db.as(a, `select public.submit_intake('{"goal":"y","tools":["ChatGPT"]}')`);
    // The draft policy no longer matches, so updates touch nothing.
    await db.as(a, `update public.intake_responses set answers = '{"goal":"changed"}' where user_id = auth.uid()`);
    expect((await db.as<{ answers: { goal: string } }>(a, `select answers from public.intake_responses`))[0].answers.goal).toBe("y");
    expect(await db.fails(a, `select public.submit_intake('{"goal":"again"}')`)).toMatch(/intake_already_final/);
  });

  it("refuses forged completion and other users' rows", async () => {
    const a = await db.user("a@example.com");
    const b = await db.user("b@example.com");
    expect(await db.fails(a, `insert into public.intake_responses (user_id, submitted_at) values (auth.uid(), now())`)).toMatch(/permission denied/);
    expect(await db.fails(a, `insert into public.intake_responses (user_id, intake_waived_at) values (auth.uid(), now())`)).toMatch(/permission denied/);
    expect(await db.fails(a, `insert into public.intake_responses (user_id, answers) values ($1, '{}')`, [b.uid])).toMatch(/row-level security/);
  });

  it("validates required keys and the 500-character cap", async () => {
    await db.config({ intake_required_keys: ["goal", "tools"] });
    const a = await db.user("a@example.com");
    expect(await db.fails(a, `select public.submit_intake('{"goal":"x"}')`)).toMatch(/intake_missing:tools/);
    expect(await db.fails(a, `select public.submit_intake('{"goal":"x","tools":[]}')`)).toMatch(/intake_missing:tools/);
    expect(await db.fails(a, `select public.submit_intake('{"goal":"  ","tools":["a"]}')`)).toMatch(/intake_missing:goal/);
    expect(await db.fails(a, `select public.submit_intake($1)`, [JSON.stringify({ goal: "x".repeat(501), tools: ["a"] })])).toMatch(/intake_invalid/);
    await db.as(a, `select public.submit_intake('{"goal":"x","tools":["a"]}')`);
  });
});

describe("progress and sign-offs", () => {
  it("ticks real homework items of open lessons only", async () => {
    const a = await db.user("a@example.com");
    await db.as(a, `insert into public.progress (user_id, lesson_slug, item) values (auth.uid(), 'how-ai-works', 'watch')`);
    expect(await db.as(a, `select item from public.progress`)).toEqual([{ item: "watch" }]);
    // Not a homework item of the lesson.
    expect(await db.fails(a, `insert into public.progress (user_id, lesson_slug, item) values (auth.uid(), 'how-ai-works', 'made-up')`)).toMatch(/row-level security/);
    // Member lesson without access.
    expect(await db.fails(a, `insert into public.progress (user_id, lesson_slug, item) values (auth.uid(), 'choosing-ai-tools', 'watch')`)).toMatch(/row-level security/);
    // Untick.
    await db.as(a, `delete from public.progress where lesson_slug = 'how-ai-works' and item = 'watch'`);
    expect(await db.as(a, `select item from public.progress`)).toHaveLength(0);
  });

  it("refuses progress written for another user or with a forged time", async () => {
    const a = await db.user("a@example.com");
    const b = await db.user("b@example.com");
    expect(await db.fails(a, `insert into public.progress (user_id, lesson_slug, item) values ($1, 'how-ai-works', 'watch')`, [b.uid])).toMatch(/row-level security/);
    expect(await db.fails(a, `insert into public.progress (user_id, lesson_slug, item, completed_at) values (auth.uid(), 'how-ai-works', 'watch', now())`)).toMatch(/permission denied/);
  });

  it("lets clients read sign-offs but only the server write them", async () => {
    const a = await db.user("a@example.com");
    const owner = await db.user("owner@example.com", { owner: true });
    expect(await db.fails(owner, `insert into public.level_signoffs (user_id, level, signed_by) values ($1, '1', auth.uid())`, [a.uid])).toMatch(/permission denied/);
    await db.as("service_role", `insert into public.level_signoffs (user_id, level, signed_by) values ($1, '1', $2)`, [a.uid, owner.uid]);
    expect(await db.as(a, `select level from public.level_signoffs`)).toEqual([{ level: "1" }]);
  });
});

describe("private helpers", () => {
  it("are not callable by clients with someone else's id in a way that leaks entitlement", async () => {
    const a = await db.user("a@example.com");
    expect(await db.fails(a, `select private.member_access_for(auth.uid(), now())`)).toMatch(/permission denied/);
    expect(await db.fails("anon", `select private.is_owner(null)`)).toMatch(/permission denied/);
  });
});
