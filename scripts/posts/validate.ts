// Publishing check for newsletter posts: `npm run posts:check [file ...]`.
// With no arguments it checks every file in src/content/newsletter/. Exits 1 on any problem.
// CI runs it on every pull request that touches a post (.github/workflows/posts.yml).
//
// Rules (docs/runbooks/newsletter.md explains them for writers):
//  1. Front matter parses and matches the site's schema (src/lib/newsletter/schema.ts); no unknown keys.
//  2. The file name is the slug: kebab-case, .md, and not the address of a /media section.
//  3. `news` posts have at least one source, and every source URL is https.
//  4. No blockquote longer than 50 words (quote briefly, summarize the rest: copyright).
//  5. No banned words or emoji (vault voice note, see banned-words.ts).
//  6. Every number or statistic in the body has a source link in the same paragraph or list item.
//  7. Every link is an absolute https:// URL.
//  8. Published posts (draft: false) contain no "TODO".
//
// Runs on plain Node (type stripping): relative imports with .ts extensions only.
import { readdirSync, readFileSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parse as parseYaml } from "yaml";
import { postFields, postSchema } from "../../src/lib/newsletter/schema.ts";
import { RESERVED_SLUGS } from "../../src/lib/newsletter/sections.ts";
import { BANNED_PHRASES } from "./banned-words.ts";

export const POSTS_DIR = "src/content/newsletter";
export const MAX_QUOTE_WORDS = 50;

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const MONTHS = "jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?";

/** Split a post into its YAML front matter and Markdown body. */
export function splitFrontMatter(source: string): { yaml: string; body: string; bodyLine: number } | undefined {
  const m = /^\uFEFF?---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/.exec(source);
  if (!m) return undefined;
  const bodyLine = m[0].split("\n").length;
  return { yaml: m[1], body: source.slice(m[0].length), bodyLine };
}

/** Body with fenced code blocks blanked (line numbers kept) and inline code removed. */
function stripCode(body: string): string {
  return body
    .replace(/^(```|~~~)[\s\S]*?^\1[ \t]*$/gm, (block) => block.replace(/[^\n]/g, ""))
    .replace(/`[^`\n]*`/g, "");
}

interface Block {
  text: string;
  line: number;
  kind: "paragraph" | "item" | "quote" | "heading";
}

/** Paragraphs, list items, blockquotes and headings, each with its first line number. */
export function blocks(body: string, firstLine = 1): Block[] {
  const out: Block[] = [];
  let cur: Block | undefined;
  const flush = () => {
    if (cur && cur.text.trim()) out.push(cur);
    cur = undefined;
  };
  stripCode(body)
    .split("\n")
    .forEach((raw, i) => {
      const line = firstLine + i;
      if (!raw.trim()) return flush();
      if (/^\s{0,3}#{1,6}\s/.test(raw)) {
        flush();
        out.push({ text: raw.replace(/^\s*#+\s*/, ""), line, kind: "heading" });
        return;
      }
      if (/^\s{0,3}>/.test(raw)) {
        if (cur?.kind !== "quote") flush();
        cur ??= { text: "", line, kind: "quote" };
        cur.text += " " + raw.replace(/^\s*(>\s?)+/, "");
        return;
      }
      if (/^\s*(?:[-*+]|\d+[.)])\s+/.test(raw)) {
        flush();
        cur = { text: raw.replace(/^\s*(?:[-*+]|\d+[.)])\s+/, ""), line, kind: "item" };
        return;
      }
      if (cur?.kind === "quote") flush();
      cur ??= { text: "", line, kind: "paragraph" };
      cur.text += " " + raw;
    });
  flush();
  return out;
}

export const wordCount = (s: string) => s.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;

/** Every link target in the body: Markdown links and images, reference definitions, autolinks, HTML. */
export function linkTargets(body: string): string[] {
  const text = stripCode(body);
  const urls: string[] = [];
  for (const m of text.matchAll(/!?\[[^\]]*\]\(\s*<?([^)\s>]+)>?(?:\s+"[^"]*")?\s*\)/g)) urls.push(m[1]);
  for (const m of text.matchAll(/^\s{0,3}\[[^\]]+\]:\s*<?(\S+?)>?(?:\s|$)/gm)) urls.push(m[1]);
  for (const m of text.matchAll(/<((?:[a-z][a-z0-9+.-]*):[^\s>]+)>/gi)) urls.push(m[1]);
  for (const m of text.matchAll(/\b(?:href|src)\s*=\s*["']([^"']+)["']/gi)) urls.push(m[1]);
  return urls;
}

const hasSourceLink = (text: string) => /\]\(\s*<?https:\/\//.test(text) || /href\s*=\s*["']https:\/\//i.test(text);

/**
 * Numbers that count as a factual claim: percentages, money, multipliers ("3x"), magnitudes
 * ("2 million"), decimals, and any whole number of 10 or more. Not claims: years (1900-2099),
 * the day after a month name ("December 18"), and small counts under 10 ("3 steps").
 */
export function findStatistics(text: string): string[] {
  const t = text
    .replace(/\]\([^)]*\)/g, "]") // link targets
    .replace(/https?:\/\/\S+/g, "") // bare URLs
    .replace(new RegExp(`\\b(?:${MONTHS})\\.?\\s+\\d{1,2}(?:st|nd|rd|th)?\\b`, "gi"), "") // dates
    .replace(/\b(?:19|20)\d{2}s?\b/g, ""); // years
  const found = new Set<string>();
  const patterns = [
    /\d[\d,]*(?:\.\d+)?\s?(?:%|percent\b)/gi,
    /[$€£]\s?\d[\d,]*(?:\.\d+)?(?:\s?(?:[kmb]\b|thousand|million|billion|trillion))?/gi,
    /\b\d[\d,]*(?:\.\d+)?\s?(?:x|times)\b/gi,
    /\b\d[\d,]*(?:\.\d+)?\s?(?:thousand|million|billion|trillion)\b/gi,
    /\b\d+\.\d+\b/g,
    /\b(?:\d{1,3}(?:,\d{3})+|[1-9]\d+)\b/g,
  ];
  for (const re of patterns) for (const m of t.matchAll(re)) found.add(m[0].trim());
  return [...found];
}

function bannedRegex(phrase: string): RegExp {
  const p = phrase.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/'/g, "['’]").replace(/\s+/g, "\\s+");
  if (/\s/.test(phrase) || /^\d/.test(phrase)) return new RegExp(`\\b${p}\\b`, "i");
  // Single words also catch their forms: unlock → unlocking, disrupt → disruption, leverage → leveraging.
  const stem = p.length > 5 && p.endsWith("e") ? p.slice(0, -1) : p;
  return new RegExp(`\\b${stem}\\w*`, "i");
}
const BANNED = BANNED_PHRASES.map((p) => ({ phrase: p, re: bannedRegex(p) }));
const EMOJI = /(?![©®™])\p{Extended_Pictographic}/u;

export interface CheckResult {
  file: string;
  errors: string[];
}

/** Check one post. `file` is used for the slug rule and messages; `source` is its full text. */
export function validatePost(file: string, source: string): CheckResult {
  const errors: string[] = [];
  const name = basename(file);
  const err = (msg: string, line?: number) => errors.push(line ? `line ${line}: ${msg}` : msg);

  if (!name.endsWith(".md")) err("posts must be .md files");
  const slug = name.replace(/\.md$/, "");
  if (!SLUG_RE.test(slug)) err(`file name "${name}" must be kebab-case (a-z, 0-9 and single hyphens); it becomes the URL slug`);

  if (RESERVED_SLUGS.includes(slug)) err(`"${slug}" is a page of the site; give the post another file name`);

  const parts = splitFrontMatter(source);
  if (!parts) {
    err("missing front matter (a --- block at the top)");
    return { file, errors };
  }

  let raw: unknown;
  try {
    raw = parseYaml(parts.yaml);
  } catch (e) {
    err(`front matter is not valid YAML: ${(e as Error).message.split("\n")[0]}`);
    return { file, errors };
  }
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    err("front matter must be a set of key: value fields");
    return { file, errors };
  }

  const known = new Set(Object.keys(postFields.shape));
  for (const key of Object.keys(raw)) {
    if (key === "slug") err("remove `slug`: the file name is the slug");
    else if (!known.has(key)) err(`unknown front matter field "${key}"`);
  }

  const parsed = postSchema.safeParse(raw);
  let draft = (raw as { draft?: unknown }).draft === true;
  if (!parsed.success) {
    for (const issue of parsed.error.issues) err(`front matter ${issue.path.join(".") || "(root)"}: ${issue.message}`);
  } else {
    draft = parsed.data.draft;
    for (const s of parsed.data.sources) if (!s.url.startsWith("https://")) err(`source "${s.title}" must use https`);
  }

  const { body, bodyLine } = parts;
  const all = blocks(body, bodyLine);

  for (const b of all) {
    if (b.kind === "quote" && wordCount(b.text) > MAX_QUOTE_WORDS) {
      err(`blockquote is ${wordCount(b.text)} words; keep quotes to ${MAX_QUOTE_WORDS} or fewer and summarize the rest`, b.line);
    }
    if (b.kind !== "heading") {
      const stats = findStatistics(b.text);
      if (stats.length && !hasSourceLink(b.text)) {
        err(`"${stats[0]}" needs a source: add an https link in the same paragraph or list item`, b.line);
      }
    }
  }

  const prose = [parts.yaml, stripCode(body)].join("\n");
  const lines = prose.split("\n");
  for (const { phrase, re } of BANNED) {
    const i = lines.findIndex((l) => re.test(l));
    if (i >= 0) err(`banned word "${phrase}" (Messaging & Brand Voice)`, i + 1);
  }
  const ei = lines.findIndex((l) => EMOJI.test(l));
  if (ei >= 0) err("no emoji in posts", ei + 1);

  for (const url of linkTargets(body)) {
    if (!url.startsWith("https://")) err(`link "${url}" must be an absolute https:// URL`);
  }

  if (!draft && /TODO/.test(source)) err('remove every "TODO" before publishing (or set draft: true)');

  return { file, errors };
}

/** Every post file in a folder (anything that isn't a dotfile, so a stray .mdx is reported too). */
export function postFiles(dir = POSTS_DIR): string[] {
  return readdirSync(dir)
    .filter((f) => !f.startsWith("."))
    .sort()
    .map((f) => join(dir, f));
}

export function run(files: string[]): { results: CheckResult[]; ok: boolean } {
  const results = files.map((f) => validatePost(f, readFileSync(f, "utf8")));
  return { results, ok: results.every((r) => r.errors.length === 0) };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2).filter((a) => a.startsWith(POSTS_DIR) || a.includes("/content/newsletter/"));
  const files = process.argv.length > 2 ? args : postFiles();
  const { results, ok } = run(files);
  for (const r of results) {
    if (r.errors.length) {
      console.error(`\u2717 ${r.file}`);
      for (const e of r.errors) console.error(`    ${e}`);
    } else {
      console.log(`\u2713 ${r.file}`);
    }
  }
  if (!results.length) console.log("No newsletter posts to check.");
  console.log(ok ? "posts:check passed" : "posts:check failed");
  process.exit(ok ? 0 : 1);
}
