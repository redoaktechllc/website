// /sitemap.xml, generated at build time so it can't drift from the real pages.
// - Every .astro page is listed, except drafts (`_` folders), dynamic routes, 404, checkout and prototypes.
// - <lastmod> = the last git commit that touched the page file or the shared layout.
//   Google only trusts lastmod when it's accurate, so if git has no date (shallow clone),
//   the tag is left out instead of guessed.
// - No <priority>/<changefreq>: Google ignores both.
// - Newsletter posts come from the content collection (published only, never drafts), with
//   <lastmod> = updatedDate or pubDate. Tag and archive pages 2+ are left out (thin lists).
// - Never listed: /portal (signed-in pages).
import type { APIRoute } from "astro";
import { getPublishedPosts, postPath, isoDay } from "@/lib/newsletter/posts";
import { execFileSync } from "node:child_process";
import { readdirSync } from "node:fs";
import { site } from "@/lib/site";

// Read the page files from disk (no imports, so untracked drafts can't break the build).
const pages = (readdirSync("src/pages", { recursive: true }) as string[])
  .filter((f) => f.endsWith(".astro"))
  .map((f) => "./" + f.split("\\").join("/"));
const SHARED = ["src/layouts/Base.astro"];
const EXCLUDE = [/(^|\/)_/, /\[/, /^404$/, /^checkout\//, /^prototype\//, /^portal(\/|$)/, /^newsletter\/(page|tag)\//];

function route(key: string) {
  const p = key.replace(/^\.\//, "").replace(/\.astro$/, "").replace(/(^|\/)index$/, "");
  return p;
}

function lastmod(file: string): string | undefined {
  try {
    const d = execFileSync("git", ["log", "-1", "--format=%cs", "--", file, ...SHARED], { encoding: "utf8" }).trim();
    return /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : undefined;
  } catch {
    return undefined;
  }
}

export const GET: APIRoute = async () => {
  const posts = (await getPublishedPosts()).map((p) => {
    const mod = isoDay(p.data.updatedDate ?? p.data.pubDate);
    return `  <url><loc>${site.canonicalUrl}${postPath(p)}</loc><lastmod>${mod}</lastmod></url>`;
  });
  const urls = pages
    .map((key) => ({ path: route(key), file: "src/pages/" + key.replace(/^\.\//, "") }))
    .filter(({ path }) => !EXCLUDE.some((re) => re.test(path)))
    .sort((a, b) => a.path.split("/").length - b.path.split("/").length || a.path.localeCompare(b.path))
    .map(({ path, file }) => {
      const loc = path ? `${site.canonicalUrl}/${path}` : `${site.canonicalUrl}/`;
      const mod = lastmod(file);
      return `  <url><loc>${loc}</loc>${mod ? `<lastmod>${mod}</lastmod>` : ""}</url>`;
    });

  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${[...urls, ...posts].join("\n")}\n</urlset>\n`;
  return new Response(xml, { headers: { "Content-Type": "application/xml; charset=utf-8" } });
};
