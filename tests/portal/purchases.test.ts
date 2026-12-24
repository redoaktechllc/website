import { afterEach, describe, expect, it, vi } from "vitest";
import { purchases } from "@/lib/portal/view";
import { welcomeContent } from "@/lib/server/welcome-email";

const row = (offer: string, status = "paid", created_at = "2026-12-24T17:21:16Z") => ({ offer, status, created_at });

describe("purchases", () => {
  it("lists each paid offer once, newest first", () => {
    const p = purchases([row("weekly-coaching"), row("coaching-session"), row("coaching-session", "paid", "2026-12-01T00:00:00Z")]);
    expect(p.map((x) => x.slug)).toEqual(["weekly-coaching", "coaching-session"]);
    expect(p[1].boughtAt).toBe("2026-12-24T17:21:16Z");
    expect(p[1].includes.length).toBeGreaterThan(0);
    expect(p[1].booking).toContain("ai-coaching-session");
  });
  it("leaves out refunds and failed payments", () => {
    expect(purchases([row("jumpstart", "refunded"), row("audit", "payment_failed")])).toEqual([]);
  });
  it("still names something sold only by pay link, without a booking", () => {
    const [p] = purchases([row("something-old")]);
    expect(p).toMatchObject({ name: "something-old", includes: [], booking: null });
  });
});

describe("account line in the welcome email", () => {
  afterEach(() => vi.unstubAllEnvs());
  const outro = () => welcomeContent({ offer: "coaching-session", name: "Test", amount_total: 7500, currency: "usd" }).email.outro!.join(" ");
  it("stays out while the portal is closed", () => {
    vi.stubEnv("VERCEL_ENV", "production");
    vi.stubEnv("PUBLIC_PORTAL_OPEN", "");
    expect(outro()).not.toContain("/portal/login");
  });
  it("appears once it opens", () => {
    vi.stubEnv("VERCEL_ENV", "production");
    vi.stubEnv("PUBLIC_PORTAL_OPEN", "true");
    expect(outro()).toContain("https://www.redoakllc.tech/portal/login");
  });
});
