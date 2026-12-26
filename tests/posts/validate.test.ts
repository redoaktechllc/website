import { describe, expect, it } from "vitest";
import { findStatistics, linkTargets, postFiles, run, validatePost } from "../../scripts/posts/validate.ts";

const fm = (fields: Record<string, string> = {}) => {
  const base: Record<string, string> = {
    title: '"How to write a better prompt"',
    description: '"A short guide to giving AI clear instructions."',
    pubDate: "2026-12-20",
    kind: "guide",
    tags: '["Prompts"]',
    ...fields,
  };
  return "---\n" + Object.entries(base).filter(([, v]) => v !== "").map(([k, v]) => `${k}: ${v}`).join("\n") + "\n---\n";
};
const SOURCES = 'sources:\n  - title: "Example report"\n    url: "https://example.com/report"\n    publisher: "Example News"';
const newsFm = (extra = "") => fm({ kind: "news" }).replace("\n---\n", `\n${SOURCES}${extra}\n---\n`);

const check = (body: string, front = fm(), file = "how-to-write-a-better-prompt.md") => validatePost(file, front + body).errors;

describe("posts:check", () => {
  it("passes a clean guide", () => {
    expect(check("Give it the context it needs, the way you would brief a new hire.\n")).toEqual([]);
  });

  it("passes a clean news post with a sourced number", () => {
    const body = "The company said usage grew 40% this year, according to [its report](https://example.com/report).\n";
    expect(check(body, newsFm(), "usage-grew.md")).toEqual([]);
  });

  it("rejects a news post without sources", () => {
    expect(check("Plain text.\n", fm({ kind: "news" })).join()).toMatch(/at least one source/);
  });

  it("rejects an http source", () => {
    const front = newsFm().replace("https://example.com/report", "http://example.com/report");
    expect(check("Text.\n", front).join()).toMatch(/https/);
  });

  it("rejects a description over 160 characters", () => {
    expect(check("Text.\n", fm({ description: `"${"a".repeat(161)}"` })).join()).toMatch(/description/);
  });

  it("rejects missing and unknown fields", () => {
    const errs = check("Text.\n", fm({ kind: "", pubdate: "2026-12-20", slug: "x" })).join("\n");
    expect(errs).toMatch(/kind/);
    expect(errs).toMatch(/unknown front matter field "pubdate"/);
    expect(errs).toMatch(/file name is the slug/);
  });

  it("rejects missing or broken front matter", () => {
    expect(validatePost("a.md", "No front matter").errors.join()).toMatch(/missing front matter/);
    expect(validatePost("a.md", "---\ntitle: [unclosed\n---\n").errors.join()).toMatch(/YAML/);
  });

  it("requires a kebab-case .md file name", () => {
    expect(check("Text.\n", fm(), "My_Post.md").join()).toMatch(/kebab-case/);
    expect(check("Text.\n", fm(), "my-post.mdx").join()).toMatch(/\.md files/);
  });

  it("requires a picture on a Stack Snapshot, kept in the snapshots folder", () => {
    const snapshot = (picture = "") => fm({ kind: "snapshot", picture });
    expect(check("Text.\n", snapshot()).join()).toMatch(/needs its picture/);
    expect(check("Text.\n", snapshot('"https://example.com/a.svg"')).join()).toMatch(/picture/);
    expect(check("Text.\n", snapshot('"/assets/snapshots/core.svg"'))).toEqual([]);
  });

  it("accepts a Build Note", () => {
    expect(check("Text.\n", fm({ kind: "note" }))).toEqual([]);
  });

  it("refuses a post that would take a section's address", () => {
    expect(check("Text.\n", fm(), "ai-news.md").join()).toMatch(/page of the site/);
  });

  it("rejects a blockquote over 50 words and allows a short one", () => {
    const long = "> " + Array.from({ length: 51 }, () => "word").join(" ") + "\n";
    expect(check(long).join()).toMatch(/blockquote is 51 words/);
    expect(check("> A short quote, under the limit.\n")).toEqual([]);
  });

  it("counts a quote across several > lines", () => {
    const quote = Array.from({ length: 3 }, () => "> " + Array.from({ length: 20 }, () => "word").join(" ")).join("\n");
    expect(check(quote + "\n").join()).toMatch(/blockquote is 60 words/);
  });

  it("rejects banned words and their forms, in body and front matter", () => {
    expect(check("This will unlock new value.\n").join()).toMatch(/banned word "unlock"/);
    expect(check("Teams are leveraging it.\n").join()).toMatch(/"leverage"/);
    expect(check("Let's dive in.\n").join()).toMatch(/"dive in"/);
    expect(check("In today’s fast-paced world, things move.\n").join()).toMatch(/fast-paced/);
    expect(check("Text.\n", fm({ title: '"A revolutionary tool"' })).join()).toMatch(/revolutionary/);
  });

  it("does not flag words that only contain a banned word", () => {
    expect(check("The museum's curator spoke.\n")).toEqual([]);
  });

  it("rejects emoji but allows the copyright sign", () => {
    expect(check("Great news \u{1F680}\n").join()).toMatch(/emoji/);
    expect(check("\u00A9 Example Inc.\n")).toEqual([]);
  });

  it("requires a source link next to a number or statistic", () => {
    expect(check("Owners save 5 to 10 hours a week.\n").join()).toMatch(/"10" needs a source/);
    expect(check("It costs $20 a month.\n").join()).toMatch(/needs a source/);
    expect(check("- 3x faster than before\n").join()).toMatch(/needs a source/);
    expect(check("Adoption hit 2 million people.\n").join()).toMatch(/needs a source/);
  });

  it("allows small counts, years and dates without a source", () => {
    expect(check("Here are 3 steps. The tool launched in 2026, on December 18.\n")).toEqual([]);
    expect(check("## 5 prompts to try\n\nStart small.\n")).toEqual([]);
  });

  it("ignores numbers inside code", () => {
    expect(check("Run `npm install 42` first.\n\n```\nlimit = 1000\n```\n")).toEqual([]);
  });

  it("finds the kinds of statistics the rule names", () => {
    expect(findStatistics("40% and 12 percent")).toEqual(expect.arrayContaining(["40%", "12 percent"]));
    expect(findStatistics("in 2025 on Jan 5")).toEqual([]);
  });

  it("requires absolute https links", () => {
    expect(check("See [our page](/book).\n").join()).toMatch(/"\/book" must be an absolute https/);
    expect(check("See [this](http://example.com).\n").join()).toMatch(/must be an absolute https/);
    expect(check('Read <a href="mailto:x@example.com">this</a>.\n').join()).toMatch(/mailto/);
    expect(check("See [this](https://example.com).\n")).toEqual([]);
  });

  it("collects every kind of link", () => {
    const urls = linkTargets('[a](https://a.test) ![i](/img.png) <https://b.test>\n[ref]: http://c.test\n<a href="https://d.test">d</a>');
    expect(urls).toEqual(expect.arrayContaining(["https://a.test", "/img.png", "https://b.test", "http://c.test", "https://d.test"]));
  });

  it("blocks TODO in published posts but allows it in drafts", () => {
    expect(check("TODO(copy): write this.\n").join()).toMatch(/TODO/);
    expect(check("TODO(copy): write this.\n", fm({ draft: "true" }))).toEqual([]);
  });

  it("passes every post in the repo", () => {
    const { results, ok } = run(postFiles());
    expect(results.filter((r) => r.errors.length)).toEqual([]);
    expect(ok).toBe(true);
  });
});
