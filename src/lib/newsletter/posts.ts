// Published posts for /media, newest first. Drafts are filtered out here and nowhere else,
// so a draft can't reach a page, the RSS feed or the sitemap.
import { getCollection, type CollectionEntry } from "astro:content";
import { tagSlug } from "./schema.ts";
import { SECTIONS, sectionOf, type Section } from "./sections.ts";

export type Post = CollectionEntry<"newsletter">;

export const PAGE_SIZE = 12;

export async function getPublishedPosts(): Promise<Post[]> {
  const posts = await getCollection("newsletter", ({ data }) => !data.draft);
  return posts.sort((a, b) => b.data.pubDate.getTime() - a.data.pubDate.getTime() || a.id.localeCompare(b.id));
}

export function postPath(post: Post): string {
  return `/media/${post.id}`;
}

/** The sections that have at least one post, in menu order. Empty ones stay hidden. */
export function filledSections(posts: Post[]): { section: Section; posts: Post[] }[] {
  return SECTIONS.map((section) => ({ section, posts: posts.filter((p) => section.kinds.includes(p.data.kind)) })).filter(
    ({ posts }) => posts.length > 0,
  );
}

/** Every tag in use, with its slug and the posts that carry it (newest first). */
export function tagIndex(posts: Post[]): Map<string, { label: string; posts: Post[] }> {
  const map = new Map<string, { label: string; posts: Post[] }>();
  for (const post of posts) {
    for (const tag of post.data.tags) {
      const slug = tagSlug(tag);
      if (!slug) continue;
      const entry = map.get(slug) ?? { label: tag, posts: [] };
      entry.posts.push(post);
      map.set(slug, entry);
    }
  }
  return map;
}

/** Up to `limit` other posts with a shared tag or from the same section: most shared tags first, then newest. */
export function relatedPosts(post: Post, posts: Post[], limit = 3): Post[] {
  const mine = new Set(post.data.tags.map(tagSlug));
  const section = sectionOf(post.data.kind);
  return posts
    .filter((p) => p.id !== post.id)
    .map((p) => ({ p, shared: p.data.tags.filter((t) => mine.has(tagSlug(t))).length }))
    .filter(({ p, shared }) => shared > 0 || section.kinds.includes(p.data.kind))
    .sort((a, b) => b.shared - a.shared || b.p.data.pubDate.getTime() - a.p.data.pubDate.getTime())
    .slice(0, limit)
    .map(({ p }) => p);
}

const dateFmt = new Intl.DateTimeFormat("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });
const shortFmt = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });

export const formatDate = (d: Date) => dateFmt.format(d);
export const formatShortDate = (d: Date) => shortFmt.format(d);
/** YYYY-MM-DD, for <time datetime> and the sitemap. */
export const isoDay = (d: Date) => d.toISOString().slice(0, 10);
