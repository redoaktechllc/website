// loadFacts(): reads only granted columns, filters to the caller, maps failures to stable codes.
import { afterEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { COLUMNS, cleanDisplayName, loadFacts, parsePlan, saveDisplayName } from "@/lib/portal/facts";
import { portalState } from "@/lib/portal/state";

// Granted to `authenticated` in 20261220120000_portal_foundation.sql. A select outside these fails.
const GRANTED: Record<string, string[]> = {
  profiles: ["id", "email", "display_name", "role", "session_one_held_at", "email_verified_at", "created_at"],
  orders: ["id", "offer", "price_kind", "amount_total", "currency", "status", "livemode", "user_id", "gift_recipient_name", "gift_released_at", "gift_invited_at", "gift_certificate_sent_at", "created_at"],
  subscriptions: ["id", "user_id", "offer", "livemode", "status", "current_period_end", "cancel_at_period_end", "paid_through", "created_at"],
  intake_responses: ["user_id", "answers", "version", "submitted_at", "intake_waived_at", "updated_at"],
  lessons: ["slug", "level", "title", "sort_order", "access", "published", "homework_count", "course"],
  progress: ["user_id", "lesson_slug", "item", "completed_at"],
  level_signoffs: ["user_id", "level", "signed_by", "signed_at"],
  // 20261223160000_learning_plans.sql
  learning_plans: ["user_id", "path", "start", "rationale", "follow_up", "intake_version", "updated_at"],
};

const UID = "u-1";
type Data = Record<string, unknown>;

function fakeClient(opts: { session?: boolean; userError?: unknown; data?: Data; errors?: Record<string, unknown>; updateError?: unknown } = {}) {
  const log: { table: string; select?: string; filters: [string, string, unknown][]; update?: unknown }[] = [];
  const data: Data = {
    portal_config: [{ members_open: true, intake_required_keys: [] }],
    has_member_access: false,
    is_owner: false,
    profiles: { id: UID, email: "ana@example.com", display_name: "Ana", role: "client", session_one_held_at: null, email_verified_at: "2027-01-01", created_at: "2027-01-01" },
    orders: [],
    subscriptions: [],
    intake_responses: null,
    lessons: [{ slug: "how-ai-works", level: "1", title: "How AI works", sort_order: 1, access: "free", homework_count: 3 }],
    progress: [{ lesson_slug: "how-ai-works" }, { lesson_slug: "how-ai-works" }],
    level_signoffs: [],
    learning_plans: null,
    ...opts.data,
  };
  const result = (name: string) => Promise.resolve({ data: opts.errors?.[name] ? null : data[name], error: opts.errors?.[name] ?? null });
  const builder = (table: string) => {
    const entry: (typeof log)[number] = { table, filters: [] };
    log.push(entry);
    const b = {
      select(cols: string) { entry.select = cols; return b; },
      update(v: unknown) { entry.update = v; return b; },
      eq(c: string, v: unknown) { entry.filters.push(["eq", c, v]); return b; },
      order() { return b; },
      limit() { return b; },
      maybeSingle() { return result(table); },
      then(res: (v: unknown) => unknown, rej: (e: unknown) => unknown) {
        if (entry.update !== undefined) return Promise.resolve({ data: null, error: opts.updateError ?? null }).then(res, rej);
        return result(table).then(res, rej);
      },
    };
    return b;
  };
  const client = {
    auth: {
      getSession: async () => ({ data: { session: opts.session === false ? null : { access_token: "t" } }, error: null }),
      getUser: async () => (opts.userError ? { data: { user: null }, error: opts.userError } : { data: { user: { id: UID } }, error: null }),
    },
    rpc: (fn: string) => result(fn),
    from: builder,
  } as unknown as SupabaseClient;
  return { client, log };
}

afterEach(() => vi.restoreAllMocks());
const quiet = () => vi.spyOn(console, "warn").mockImplementation(() => {});

describe("loadFacts", () => {
  it("selects only granted columns and filters every per-user read to the caller", async () => {
    const { client, log } = fakeClient();
    const r = await loadFacts(client, new Date("2027-01-15T00:00:00Z"));
    expect(r.kind).toBe("ok");
    for (const q of log) {
      const cols = q.select!.split(",").map((c) => c.trim());
      expect(cols.every((c) => GRANTED[q.table].includes(c)), `${q.table}: ${q.select}`).toBe(true);
      if (q.table !== "lessons") expect(q.filters).toContainEqual(["eq", q.table === "profiles" ? "id" : "user_id", UID]);
    }
    expect(log.find((q) => q.table === "lessons")!.filters).toContainEqual(["eq", "published", true]);
    expect(Object.keys(COLUMNS).sort()).toEqual(log.map((q) => q.table).sort());
  });

  it("returns facts portalState() can render", async () => {
    const { client } = fakeClient({ data: { has_member_access: true, orders: [{ id: "o1", offer: "jumpstart", status: "paid", amount_total: 100, currency: "usd", price_kind: "full", livemode: false, created_at: "2027-01-02", gift_recipient_name: null, gift_released_at: null, gift_invited_at: null, gift_certificate_sent_at: null }] } });
    const r = await loadFacts(client);
    if (r.kind !== "ok") throw new Error(r.kind);
    expect(r.facts.ticks).toEqual({ "how-ai-works": 2 });
    expect(r.facts.memberAccess).toBe(true);
    expect(r.facts.profile).toEqual({ role: "client", displayName: "Ana", sessionOneHeldAt: null });
    expect(r.account.email).toBe("ana@example.com");
    expect(portalState(r.facts).plan).toBe("lifetime");
  });

  it("reports signed out without a session or with a rejected one", async () => {
    expect((await loadFacts(fakeClient({ session: false }).client)).kind).toBe("signed_out");
    quiet();
    expect((await loadFacts(fakeClient({ userError: { status: 401, code: "bad_jwt", message: "secret detail" } }).client)).kind).toBe("signed_out");
  });

  it("maps failures to codes with an error ref and never leaks the raw message", async () => {
    const warn = quiet();
    const r = await loadFacts(fakeClient({ errors: { orders: { code: "PGRST116", message: "column orders.email does not exist", details: "x" } } }).client);
    expect(r).toMatchObject({ kind: "error", error: { code: "LOOKUP_FAILED", step: "orders", ref: expect.stringMatching(/^[a-z2-9]{6}$/) } });
    const net = await loadFacts(fakeClient({ errors: { portal_config: { message: "TypeError: Failed to fetch", code: "" } } }).client);
    expect(net).toMatchObject({ kind: "error", error: { code: "NETWORK", retryable: true } });
    const denied = await loadFacts(fakeClient({ errors: { lessons: { code: "42501", message: "permission denied for table lessons" } } }).client);
    expect(denied).toMatchObject({ kind: "error", error: { code: "PERMISSION_DENIED" } });
    for (const call of warn.mock.calls) expect(String(call[0])).not.toMatch(/does not exist|permission denied|Failed to fetch|@/);
  });

  it("passes the plan on, and falls back to the default path when it can't be read", async () => {
    const row = { path: ["how-ai-works"], start: "how-ai-works", rationale: "r", follow_up: [], intake_version: 2 };
    const ok = await loadFacts(fakeClient({ data: { learning_plans: row } }).client);
    expect(ok).toMatchObject({ kind: "ok", facts: { plan: { path: ["how-ai-works"], start: "how-ai-works", intakeVersion: 2 } } });
    quiet();
    const missing = await loadFacts(fakeClient({ errors: { learning_plans: { code: "PGRST205", message: "no such table" } } }).client);
    if (missing.kind !== "ok") throw new Error(missing.kind);
    expect(missing.facts.plan).toBeNull();
    expect(portalState(missing.facts).currentLesson).toBe("how-ai-works");
  });

  it("drops malformed plan data instead of throwing", () => {
    for (const bad of [null, "x", {}, { path: "how-ai-works" }]) expect(parsePlan(bad)).toBeNull();
    const plan = parsePlan({ path: ["a", 1], start: 3, rationale: null, intake_version: "2",
      follow_up: [null, { key: "k", question: "q", kind: "single" }, { key: "t", question: "q", kind: "text", extra: 1 }] });
    expect(plan).toEqual({ path: ["a"], start: null, rationale: null, intakeVersion: null, followUp: [{ key: "t", question: "q", kind: "text" }] });
  });

  it("flags a missing profile and a missing client", async () => {
    quiet();
    expect(await loadFacts(fakeClient({ data: { profiles: null } }).client)).toMatchObject({ kind: "error", error: { code: "PROFILE_MISSING" } });
    expect(await loadFacts(null)).toMatchObject({ kind: "error", error: { code: "PORTAL_NOT_CONFIGURED" } });
  });
});

describe("display name", () => {
  it("trims, collapses spaces, clears empty and caps at 80", () => {
    expect(cleanDisplayName("  Ana   Lopez ")).toEqual({ value: "Ana Lopez" });
    expect(cleanDisplayName("   ")).toEqual({ value: null });
    expect(cleanDisplayName("a".repeat(80))).toEqual({ value: "a".repeat(80) });
    expect(cleanDisplayName("a".repeat(81))).toHaveProperty("error");
  });

  it("updates only display_name on the caller's row", async () => {
    const { client, log } = fakeClient();
    expect(await saveDisplayName(client, UID, "Ana")).toBeNull();
    expect(log[0]).toMatchObject({ table: "profiles", update: { display_name: "Ana" }, filters: [["eq", "id", UID]] });
    quiet();
    expect(await saveDisplayName(fakeClient({ updateError: { code: "42501" } }).client, UID, "x")).toMatchObject({ code: "PERMISSION_DENIED" });
  });
});
