import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { KIT_FORM_HOSTS, kitFormUrl } from "@/lib/newsletter/kit";

describe("kitFormUrl", () => {
  it("accepts Kit form URLs", () => {
    expect(kitFormUrl(" https://app.kit.com/forms/123/subscriptions ")).toBe("https://app.kit.com/forms/123/subscriptions");
    expect(kitFormUrl("https://app.convertkit.com/forms/123/subscriptions")).toBe("https://app.convertkit.com/forms/123/subscriptions");
  });

  it("refuses unset, non-https and non-Kit URLs (the CSP would block them)", () => {
    for (const v of [undefined, "", 42, "http://app.kit.com/forms/1", "https://evil.example/forms/1", "https://app.kit.com.evil.example/x", "https://app.kit.com/\"><script>"]) {
      expect(kitFormUrl(v)).toBeUndefined();
    }
  });
});

describe("vercel.json CSP", () => {
  const config = JSON.parse(readFileSync(join(import.meta.dirname, "..", "..", "vercel.json"), "utf8")) as {
    headers: { source: string; headers: { key: string; value: string }[] }[];
  };

  it("lets every page that renders the footer signup post to Kit", () => {
    // Every CSP except /portal, whose pages don't use Base.astro and so have no footer form.
    const csps = config.headers
      .filter((h) => !h.source.startsWith("/portal"))
      .flatMap((h) => h.headers.filter((x) => x.key === "Content-Security-Policy").map((x) => [h.source, x.value] as const));
    expect(csps.length).toBeGreaterThan(0);
    for (const [source, value] of csps) {
      const formAction = value.split(";").map((d) => d.trim()).find((d) => d.startsWith("form-action")) ?? "";
      for (const host of KIT_FORM_HOSTS) expect([source, formAction.includes(`https://${host}`)]).toEqual([source, true]);
    }
  });
});
