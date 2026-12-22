// /newsletter/rss.xml: the 50 newest published posts. Drafts never appear (getPublishedPosts).
import type { APIRoute } from "astro";
import { getPublishedPosts, postPath } from "@/lib/newsletter/posts";
import { site } from "@/lib/site";

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");

export const GET: APIRoute = async () => {
  const posts = (await getPublishedPosts()).slice(0, 50);
  const feed = new URL("/newsletter/rss.xml", site.canonicalUrl).href;
  const home = new URL("/newsletter", site.canonicalUrl).href;
  const items = posts.map((p) => {
    const url = new URL(postPath(p), site.canonicalUrl).href;
    return [
      "    <item>",
      `      <title>${esc(p.data.title)}</title>`,
      `      <link>${url}</link>`,
      `      <guid isPermaLink="true">${url}</guid>`,
      `      <pubDate>${p.data.pubDate.toUTCString()}</pubDate>`,
      `      <description>${esc(p.data.description)}</description>`,
      ...p.data.tags.map((t) => `      <category>${esc(t)}</category>`),
      "    </item>",
    ].join("\n");
  });
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>Red Oak AI newsletter</title>
    <link>${home}</link>
    <atom:link href="${feed}" rel="self" type="application/rss+xml" />
    <description>Useful AI news and practical how-tos from ${esc(site.legalName)}, in plain English.</description>
    <language>en-us</language>
${posts[0] ? `    <lastBuildDate>${(posts[0].data.updatedDate ?? posts[0].data.pubDate).toUTCString()}</lastBuildDate>\n` : ""}${items.join("\n")}
  </channel>
</rss>
`;
  return new Response(xml, { headers: { "Content-Type": "application/rss+xml; charset=utf-8" } });
};
