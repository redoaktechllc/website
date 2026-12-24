// safeNext() and URL scrubbing for the sign-in callback (plan §4, §7 "Authentication").
import { describe, expect, it } from "vitest";
import { loginUrl, safeNext, scrubUrl, splitSensitive } from "@/lib/portal/url";

describe("safeNext", () => {
  it.each([
    ["/portal", "/portal"],
    ["/portal/account", "/portal/account"],
    ["/portal/level/1/how-ai-works?x=1#top", "/portal/level/1/how-ai-works?x=1#top"],
    ["/portal/account?email=a@b.co&token_hash=t", "/portal/account"],
  ])("keeps %s", (raw, out) => expect(safeNext(raw)).toBe(out));

  it.each([
    [null], [undefined], [""], [42], ["portal"], ["https://evil.com/portal"], ["//evil.com/portal"],
    ["/\\evil.com/portal"], ["/portal\\..\\x"], ["javascript:alert(1)"], ["/portalx"], ["/about"],
    ["/portal/../about"], ["/portal/%2e%2e/about"], ["/portal/auth/callback?token_hash=x"], ["/portal/login"],
    ["/por\ttal"], ["/portal\n//evil.com"], ["/" + "a".repeat(600)],
  ])("rejects %j", (raw) => expect(safeNext(raw)).toBe("/portal"));
});

describe("scrubbing", () => {
  it("splits callback params off the URL", () => {
    const r = splitSensitive("https://www.redoakllc.tech/portal/auth/callback?token_hash=abc&type=email&email=a%40b.co&next=%2Fportal%2Faccount&keep=1");
    expect(r.params).toEqual({ tokenHash: "abc", type: "email", email: "a@b.co", next: "/portal/account" });
    expect(r.clean).toBe("/portal/auth/callback?keep=1");
  });

  it("drops a token-bearing hash", () => {
    expect(splitSensitive("https://x.test/portal/auth/callback#access_token=a&refresh_token=b").clean).toBe("/portal/auth/callback");
    expect(splitSensitive("https://x.test/portal/auth/callback#error=otp_expired").clean).toBe("/portal/auth/callback");
    expect(splitSensitive("https://x.test/portal#top").clean).toBe("/portal#top");
  });

  it("replaces the address bar once, and not at all when clean", () => {
    const calls: string[] = [];
    const fake = (href: string) => {
      const u = new URL(href);
      return {
        location: { href, pathname: u.pathname, search: u.search, hash: u.hash } as Location,
        history: { state: null, replaceState: (_s: unknown, _t: string, url: string) => calls.push(url) } as unknown as History,
      };
    };
    expect(scrubUrl(fake("https://x.test/portal/auth/callback?token_hash=t&type=email")).tokenHash).toBe("t");
    expect(calls).toEqual(["/portal/auth/callback"]);
    scrubUrl(fake("https://x.test/portal/auth/callback"));
    expect(calls).toHaveLength(1);
  });
});

describe("loginUrl", () => {
  it("remembers safe targets only", () => {
    expect(loginUrl("/portal")).toBe("/portal/login");
    expect(loginUrl("/portal/account")).toBe("/portal/login?next=%2Fportal%2Faccount");
    expect(loginUrl("https://evil.com")).toBe("/portal/login");
  });
});

describe("account pages", () => {
  it("never returns someone to an account page after sign-in", () => {
    for (const p of ["/portal/signup", "/portal/forgot", "/portal/login?next=/portal", "/portal/auth/password"]) expect(safeNext(p)).toBe("/portal");
  });
  it("takes the email from after the # and scrubs it", () => {
    const at = (hash: string) => splitSensitive(`https://x.test/portal/auth/callback?token_hash=t&type=email${hash}`);
    expect(at("#email=a+b@example.com")).toMatchObject({ clean: "/portal/auth/callback", params: { email: "a+b@example.com" } });
    expect(at("#email=a%2bb%40example.com").params.email).toBe("a+b@example.com");
    expect(at("#email=%").params.email).toBeNull();
  });
});
