import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { POST_KINDS } from "../../src/lib/newsletter/schema.ts";
import { RESERVED_SLUGS, SECTIONS, sectionOf } from "../../src/lib/newsletter/sections.ts";

describe("media sections", () => {
  it("puts every kind of post in exactly one section", () => {
    for (const kind of POST_KINDS) expect(SECTIONS.filter((s) => s.kinds.includes(kind))).toHaveLength(1);
    expect(sectionOf("issue").slug).toBe("ai-news");
    expect(sectionOf("snapshot").slug).toBe("stack-snapshots");
    expect(sectionOf("note").slug).toBe("build-notes");
  });

  it("keeps section addresses for the site", () => {
    for (const s of SECTIONS) expect(RESERVED_SLUGS).toContain(s.slug);
  });

  it("sends the old addresses to /media in one step", () => {
    const { redirects } = JSON.parse(readFileSync("vercel.json", "utf8")) as { redirects: { source: string; destination: string }[] };
    const to = (source: string) => redirects.find((r) => r.source === source)?.destination;
    expect(to("/newsletter")).toBe("/media");
    expect(to("/newsletter/:path*")).toBe("/media/:path*");
    expect(to("/insights")).toBe("/media");
    expect(to("/insights/:slug*")).toBe("/media");
  });
});
