// Password accounts that work before the email is confirmed (20261224210000_password_accounts.sql).
import { beforeEach, describe, expect, it } from "vitest";
import { freshDb } from "./harness";

let db: Awaited<ReturnType<typeof freshDb>>;
beforeEach(async () => {
  db = await freshDb();
}, 60_000);

const EMAIL = "buyer@example.com";
const offers = (who: { uid: string; sid?: string }) => db.as(who, `select offer from public.orders`);
const confirm = async (who: { uid: string; sid: string }, args = "") => (await db.as<{ r: string }>(who, `select public.confirm_my_email(${args}) as r`))[0].r;

describe("a new account", () => {
  it("keeps the name and the terms it agreed to", async () => {
    await db.as("postgres", `insert into auth.users (email, email_confirmed_at, encrypted_password, raw_user_meta_data) values ($1, now(), 'h', $2)`, [EMAIL, JSON.stringify({ full_name: "  Ana Lopez ", terms_version: "2026-12-24" })]);
    const [p] = await db.as("postgres", `select display_name, terms_version, terms_accepted_at is not null as accepted, email_verified_at from public.profiles`);
    expect(p).toEqual({ display_name: "Ana Lopez", terms_version: "2026-12-24", accepted: true, email_verified_at: null });
  });

  it("shows no purchases for an email it hasn't confirmed, whichever came first", async () => {
    await db.order({ offer: "jumpstart", email: EMAIL });
    const a = await db.user(EMAIL, { confirmed: false });
    await db.order({ offer: "gift", email: EMAIL });
    expect(await offers(a)).toEqual([]);
    expect(await db.fails(a, `select public.confirm_my_email()`)).toMatch(/emailed_link_needed/);
    expect(await db.fails(a, `update public.profiles set email_verified_at = now() where id = $1`, [a.uid])).toMatch(/permission denied/);
  });

  it("can't move to someone else's email", async () => {
    const a = await db.user("me@example.com");
    expect(await db.fails("postgres", `update auth.users set email = $1 where id = $2`, [EMAIL, a.uid])).toMatch(/email_change_not_allowed/);
  });
});

describe("confirm_my_email", () => {
  it("confirms in the browser that signed up, and keeps every sign-in", async () => {
    await db.order({ offer: "jumpstart", email: "Buyer@Example.com" });
    const a = await db.user(EMAIL, { confirmed: false });
    const signup = await db.signIn(a.uid, "password");
    const link = await db.signIn(a.uid, "otp");
    expect(await confirm(link, `'${signup.sid}'`)).toBe("confirmed");
    expect(await offers(signup)).toHaveLength(1);
    expect(await confirm(link)).toBe("confirmed");
  });

  it("asks for the password on another device, and changes nothing until it has it", async () => {
    await db.order({ offer: "jumpstart", email: EMAIL });
    const a = await db.user(EMAIL, { confirmed: false });
    const link = await db.signIn(a.uid, "otp");
    expect(await confirm(link)).toBe("need_password");
    expect(await confirm(link, `'${link.sid}'`)).toBe("need_password");
    expect(await confirm(link, `gen_random_uuid()`)).toBe("need_password");
    const other = await db.user("other@example.com");
    const theirs = await db.signIn(other.uid, "password");
    expect(await confirm(link, `'${theirs.sid}'`)).toBe("need_password");
    expect(await offers(link)).toEqual([]);
  });

  it("puts out whoever signed up with the email first", async () => {
    await db.order({ offer: "jumpstart", email: EMAIL });
    const a = await db.user(EMAIL, { confirmed: false });
    const squatter = await db.signIn(a.uid, "password");
    const link = await db.signIn(a.uid, "otp");
    expect(await confirm(link, `null, true`)).toBe("choose_password");
    expect(await offers(link)).toHaveLength(1);
    // Their access token still works for up to an hour: it must show nothing.
    expect(await offers(squatter)).toEqual([]);
    expect(await db.as("postgres", `select encrypted_password from auth.users where id = $1`, [a.uid])).toEqual([{ encrypted_password: "" }]);
  });

  it("confirms an account a booking made, then asks for a password", async () => {
    const [{ id }] = await db.as<{ id: string }>("postgres", `insert into auth.users (email) values ($1) returning id`, [EMAIL]);
    expect(await confirm(await db.signIn(id, "otp"))).toBe("choose_password");
  });

  it("is closed to visitors", async () => {
    expect(await db.fails("anon", `select public.confirm_my_email()`)).toMatch(/permission denied/);
  });
});
